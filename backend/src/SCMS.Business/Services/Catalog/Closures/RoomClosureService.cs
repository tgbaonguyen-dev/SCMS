using System.Globalization;
using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Notifications;
using SCMS.Business.Services.Scheduling;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Catalog.Closures;

public class RoomClosureService : IRoomClosureService
{
    private readonly IRoomClosureRepository _closureRepository;
    private readonly IRoomRepository _roomRepository;
    private readonly IHolidayClosureRepository _holidayRepository;
    private readonly IClassRepository _classRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<PreviewRoomClosureConflictsRequest> _previewValidator;
    private readonly IValidator<CreateRoomClosureRequest> _createValidator;
    private readonly IValidator<UpdateRoomClosureRequest> _updateValidator;
    private readonly ILogger<RoomClosureService> _logger;
    private readonly INotificationEmailQueue? _emailQueue;

    public RoomClosureService(
        IRoomClosureRepository closureRepository,
        IRoomRepository roomRepository,
        IHolidayClosureRepository holidayRepository,
        IClassRepository classRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<PreviewRoomClosureConflictsRequest> previewValidator,
        IValidator<CreateRoomClosureRequest> createValidator,
        IValidator<UpdateRoomClosureRequest> updateValidator,
        ILogger<RoomClosureService> logger,
        INotificationEmailQueue? emailQueue = null)
    {
        _closureRepository = closureRepository;
        _roomRepository = roomRepository;
        _holidayRepository = holidayRepository;
        _classRepository = classRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _previewValidator = previewValidator;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _logger = logger;
        _emailQueue = emailQueue;
    }

    public async Task<PagedResult<RoomClosureDto>> GetListAsync(
        int? roomId,
        DateOnly? fromDate,
        DateOnly? toDate,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        DateTime? fromUtc = fromDate.HasValue ? ScheduleTimeHelper.VietnamDayStartUtc(fromDate.Value) : null;
        DateTime? toUtc = toDate.HasValue ? ScheduleTimeHelper.VietnamDayEndExclusiveUtc(toDate.Value) : null;

        var (items, totalCount) = await _closureRepository.GetPagedAsync(
            roomId, fromUtc, toUtc, safePage, safePageSize, ct);

        var dtos = new List<RoomClosureDto>(items.Count);
        foreach (var item in items)
        {
            int pendingCount = 0;
            if (item.Closure.Status == ClosureStatuses.Active)
            {
                List<Session> affected = await _closureRepository.GetAffectedScheduledSessionsAsync(
                    item.Closure.RoomId, item.Closure.StartsAt, item.Closure.EndsAt, ct);
                pendingCount = affected.Count;
            }

            dtos.Add(RoomClosureDto.From(item.Closure, item.RoomName, pendingCount));
        }

        return new PagedResult<RoomClosureDto>(dtos, safePage, safePageSize, totalCount);
    }

    public async Task<ClosureConflictPreviewDto> PreviewConflictsAsync(
        PreviewRoomClosureConflictsRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_previewValidator, request, ct);

        Room? room = await _roomRepository.GetByIdDetailAsync(request.RoomId, ct);
        if (room == null)
        {
            throw new NotFoundException($"Không tìm thấy phòng với mã {request.RoomId}.");
        }

        DateTime startsAt = ScheduleTimeHelper.EnsureUtc(request.StartsAt);
        DateTime endsAt = ScheduleTimeHelper.EnsureUtc(request.EndsAt);

        List<Session> affected = await _closureRepository.GetAffectedScheduledSessionsAsync(
            request.RoomId, startsAt, endsAt, ct);

        return new ClosureConflictPreviewDto
        {
            AffectedSessions = affected.Select(AffectedSessionDto.From).ToList()
        };
    }

    public async Task<RoomClosureDto> CreateAsync(CreateRoomClosureRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        Room? room = await _roomRepository.GetByIdDetailAsync(request.RoomId, ct);
        if (room == null)
        {
            throw new NotFoundException($"Không tìm thấy phòng với mã {request.RoomId}.");
        }

        DateTime startsAt = ScheduleTimeHelper.EnsureUtc(request.StartsAt);
        DateTime endsAt = ScheduleTimeHelper.EnsureUtc(request.EndsAt);
        DateTime now = DateTime.UtcNow;

        var closure = new RoomClosure
        {
            RoomId = request.RoomId,
            ClosureType = request.ClosureType.Trim().ToUpperInvariant(),
            StartsAt = startsAt,
            EndsAt = endsAt,
            Note = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
            Status = ClosureStatuses.Active,
            CreatedBy = _currentUser.UserId,
            CreatedAt = now
        };

        int affectedCount = 0;
        int resolvedCount = 0;
        var sessionActions = request.SessionActions ?? [];

        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            List<Session> affectedSessions = await _closureRepository.GetAffectedScheduledSessionsAsync(
                request.RoomId, startsAt, endsAt, innerCt);

            var notifications = new List<Notification>();

            // UC25 2-step flow: when SessionActions is empty, save the closure immediately and keep
            // overlapping SCHEDULED sessions in GET /api/room-closures/{id}/affected-sessions for UC30 handling.
            // Inline SessionActions remain supported for callers that choose to resolve sessions immediately.
            if (sessionActions.Count > 0)
            {
                Dictionary<int, SessionClosureActionInput> actionsBySession = sessionActions
                    .GroupBy(a => a.SessionId)
                    .ToDictionary(g => g.Key, g => g.Last());

                // M01: Lock affected classes in ascending order when cancelling sessions to prevent concurrent races.
                List<int> cancelClassIds = affectedSessions
                    .Where(s => actionsBySession.TryGetValue(s.Id, out SessionClosureActionInput? input) &&
                                string.Equals(input.Action.Trim(), "CANCEL", StringComparison.OrdinalIgnoreCase))
                    .Select(s => s.ClassId)
                    .Distinct()
                    .OrderBy(id => id)
                    .ToList();
                if (cancelClassIds.Count > 0)
                {
                    foreach (int classId in cancelClassIds)
                    {
                        await _unitOfWork.AcquireAdvisoryLockAsync($"class-sessions:{classId}", innerCt);
                    }

                    // N01: Clear EF change tracker so the reload materializes fresh committed rows after locking.
                    _unitOfWork.ClearTracking();
                    affectedSessions = await _closureRepository.GetAffectedScheduledSessionsAsync(
                        request.RoomId, startsAt, endsAt, innerCt);
                }

                int minHours = await _classRepository.GetSettingIntAsync("policy.modify_session_min_hours", 12, innerCt);
                int reminderHours = await _classRepository.GetSettingIntAsync("class.session_reminder_hours", 2, innerCt);
                IReadOnlyList<HolidayClosure> holidays = await _holidayRepository.GetFromDateAsync(
                    ScheduleTimeHelper.TodayVietnam(), innerCt);
                var plannedMoves = new List<(int RoomId, int CoachId, DateTime StartsAt, DateTime EndsAt)>();

                foreach (Session session in affectedSessions)
                {
                    if (!actionsBySession.TryGetValue(session.Id, out SessionClosureActionInput? actionInput))
                    {
                        continue;
                    }

                    await ApplyInlineActionAsync(
                        session,
                        actionInput,
                        room,
                        request.RoomId,
                        startsAt,
                        endsAt,
                        request.Reason,
                        minHours,
                        reminderHours,
                        holidays,
                        plannedMoves,
                        notifications,
                        now,
                        innerCt);
                    resolvedCount++;
                }
            }

            affectedCount = affectedSessions.Count;

            _closureRepository.Add(closure);
            if (notifications.Count > 0)
            {
                _closureRepository.AddNotifications(notifications);
            }

            await _unitOfWork.SaveChangesAsync(innerCt);

            if (_emailQueue != null)
            {
                foreach (Notification n in notifications)
                {
                    if (n.Id > 0)
                    {
                        await _emailQueue.EnqueueAsync(n.Id, innerCt);
                    }
                }
            }

            _closureRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "ROOM_CLOSURE_CREATED",
                EntityType = "ROOM_CLOSURE",
                EntityId = closure.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(room.Name),
                NewValues = JsonSerializer.Serialize(new
                {
                    roomId = closure.RoomId,
                    closureType = closure.ClosureType,
                    startsAt = closure.StartsAt,
                    endsAt = closure.EndsAt,
                    pendingAffectedSessions = affectedCount - resolvedCount
                }, ScmsJsonOptions.Default),
                Reason = closure.Note,
                CreatedAt = now
            });

            await _unitOfWork.SaveChangesAsync(innerCt);
        }, ct);

        int pendingCount = Math.Max(0, affectedCount - resolvedCount);
        _logger.LogInformation(
            "Created room closure {ClosureId} for room {RoomId} (affected={AffectedCount}, pending={PendingCount})",
            closure.Id, closure.RoomId, affectedCount, pendingCount);

        return RoomClosureDto.From(closure, room.Name, pendingCount);
    }

    public async Task<RoomClosureDto> UpdateAsync(
        int id,
        UpdateRoomClosureRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, ct);

        RoomClosure? closure = await _closureRepository.GetByIdAsync(id, ct);
        if (closure == null)
        {
            throw new NotFoundException($"Không tìm thấy lịch chặn phòng với mã {id}.");
        }

        if (closure.Status != ClosureStatuses.Active)
        {
            throw new BusinessException("Chỉ có thể sửa lần chặn phòng đang có hiệu lực.");
        }

        string oldType = closure.ClosureType;
        DateTime oldStartsAt = closure.StartsAt;
        DateTime oldEndsAt = closure.EndsAt;
        string? oldNote = closure.Note;

        DateTime newStartsAt = ScheduleTimeHelper.EnsureUtc(request.StartsAt);
        DateTime newEndsAt = ScheduleTimeHelper.EnsureUtc(request.EndsAt);
        DateTime now = DateTime.UtcNow;

        closure.ClosureType = request.ClosureType.Trim().ToUpperInvariant();
        closure.StartsAt = newStartsAt;
        closure.EndsAt = newEndsAt;
        closure.Note = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim();

        List<Session> affected = await _closureRepository.GetAffectedScheduledSessionsAsync(
            closure.RoomId, newStartsAt, newEndsAt, ct);

        _closureRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "ROOM_CLOSURE_UPDATED",
            EntityType = "ROOM_CLOSURE",
            EntityId = closure.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(closure.Room?.Name),
            OldValues = JsonSerializer.Serialize(new
            {
                closureType = oldType,
                startsAt = oldStartsAt,
                endsAt = oldEndsAt,
                reason = oldNote
            }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new
            {
                closureType = closure.ClosureType,
                startsAt = closure.StartsAt,
                endsAt = closure.EndsAt,
                reason = closure.Note,
                pendingAffectedSessions = affected.Count
            }, ScmsJsonOptions.Default),
            Reason = closure.Note,
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);

        string roomName = closure.Room?.Name ?? string.Empty;
        _logger.LogInformation(
            "Updated room closure {ClosureId} for room {RoomId} (pendingAffected={PendingCount})",
            closure.Id, closure.RoomId, affected.Count);

        return RoomClosureDto.From(closure, roomName, affected.Count);
    }

    public async Task<ClosureConflictPreviewDto> GetAffectedSessionsAsync(int id, CancellationToken ct = default)
    {
        RoomClosure? closure = await _closureRepository.GetByIdAsync(id, ct);
        if (closure == null)
        {
            throw new NotFoundException($"Không tìm thấy lịch chặn phòng với mã {id}.");
        }

        if (closure.Status != ClosureStatuses.Active)
        {
            return new ClosureConflictPreviewDto { AffectedSessions = [] };
        }

        List<Session> affected = await _closureRepository.GetAffectedScheduledSessionsAsync(
            closure.RoomId, closure.StartsAt, closure.EndsAt, ct);

        return new ClosureConflictPreviewDto
        {
            AffectedSessions = affected.Select(AffectedSessionDto.From).ToList()
        };
    }

    public async Task CancelAsync(int id, CancellationToken ct = default)
    {
        RoomClosure? closure = await _closureRepository.GetByIdAsync(id, ct);
        if (closure == null)
        {
            throw new NotFoundException($"Không tìm thấy lịch chặn phòng với mã {id}.");
        }

        if (closure.Status != ClosureStatuses.Active)
        {
            throw new BusinessException("Lần chặn phòng này đã bị hủy trước đó.");
        }

        DateTime now = DateTime.UtcNow;

        // UC25: cancelling a room closure does NOT restore previously cancelled sessions.
        closure.Status = ClosureStatuses.Cancelled;
        _closureRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "ROOM_CLOSURE_CANCELLED",
            EntityType = "ROOM_CLOSURE",
            EntityId = closure.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(closure.Room?.Name),
            OldValues = JsonSerializer.Serialize(new { status = ClosureStatuses.Active }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { status = ClosureStatuses.Cancelled }, ScmsJsonOptions.Default),
            Reason = closure.Note,
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Cancelled room closure {ClosureId}", id);
    }

    private async Task ApplyInlineActionAsync(
        Session session,
        SessionClosureActionInput actionInput,
        Room closedRoom,
        int closedRoomId,
        DateTime closureStartsAt,
        DateTime closureEndsAt,
        string? closureReason,
        int minHours,
        int reminderHours,
        IReadOnlyList<HolidayClosure> holidays,
        List<(int RoomId, int CoachId, DateTime StartsAt, DateTime EndsAt)> plannedMoves,
        List<Notification> notifications,
        DateTime now,
        CancellationToken ct)
    {
        if (session.StartsAt <= now)
        {
            throw new BusinessException($"Buổi #{session.SeqNo} đã bắt đầu, không thể hủy hoặc đổi lịch.");
        }

        // Enforce UC30 12-hour policy and emergency reason when modifying a session within minHours.
        bool withinCutoff = session.StartsAt < now.AddHours(minHours);
        if (withinCutoff && !actionInput.IsEmergency)
        {
            throw new BusinessException(
                $"Buổi #{session.SeqNo} bắt đầu sau chưa đầy {minHours} giờ. Bật Khẩn cấp và nhập lý do để tiếp tục.");
        }

        string? actionReason = string.IsNullOrWhiteSpace(actionInput.Reason) ? null : actionInput.Reason.Trim();
        if (actionInput.IsEmergency && (actionReason == null || actionReason.Length < 5 || actionReason.Length > 500))
        {
            throw new BusinessException("Khi bật Khẩn cấp, vui lòng nhập lý do từ 5 đến 500 ký tự.");
        }

        string action = actionInput.Action.Trim().ToUpperInvariant();
        if (action == "CANCEL")
        {
            // M01: Prevent cancelling the last remaining active session via UC25; require UC32 class cancellation instead.
            if (session.Class.Sessions.Count > 0 &&
                !session.Class.Sessions.Any(s => s.Id != session.Id && s.Status != SessionStatuses.Cancelled))
            {
                throw new BusinessException(
                    $"Buổi #{session.SeqNo} là buổi học khả dụng cuối cùng của lớp '{session.Class.Name}'. Vui lòng dùng chức năng Hủy cả lớp (UC32).");
            }

            string cancelReason = actionReason
                ?? (string.IsNullOrWhiteSpace(closureReason) ? "Hủy do chặn phòng." : closureReason.Trim());
            session.Status = SessionStatuses.Cancelled;
            session.CancelReason = cancelReason;
            session.IsEmergency = actionInput.IsEmergency;
            // M03: Recompute Class.StartDate and EndDate from remaining active sessions.
            SyncClassDateBounds(session.Class);

            AddSessionNotifications(
                notifications,
                session,
                "SESSION_CANCELLED",
                $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã bị hủy",
                $"Buổi học bị hủy do chặn phòng {closedRoom.Name}. Lý do: {session.CancelReason}",
                now);

            _closureRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "SESSION_CANCELLED",
                EntityType = "SESSION",
                EntityId = session.Id.ToString(CultureInfo.InvariantCulture),
                OldValues = JsonSerializer.Serialize(new { status = SessionStatuses.Scheduled }, ScmsJsonOptions.Default),
                NewValues = JsonSerializer.Serialize(new { status = SessionStatuses.Cancelled, isEmergency = session.IsEmergency }, ScmsJsonOptions.Default),
                Reason = cancelReason,
                CreatedAt = now
            });
            return;
        }

        if (action == "RESCHEDULE")
        {
            DateTime oldStart = session.StartsAt;
            DateTime oldEnd = session.EndsAt;
            int oldRoomId = session.RoomId;

            DateTime newStart = ScheduleTimeHelper.EnsureUtc(actionInput.NewStartsAt ?? session.StartsAt);
            DateTime newEnd = ScheduleTimeHelper.EnsureUtc(actionInput.NewEndsAt ?? session.EndsAt);
            int newRoomId = actionInput.NewRoomId ?? session.RoomId;

            if (newEnd <= newStart)
            {
                throw new BusinessException($"Thời điểm kết thúc mới của buổi #{session.SeqNo} phải sau thời điểm bắt đầu.");
            }

            double durationMinutes = (newEnd - newStart).TotalMinutes;
            if (durationMinutes < 30 || durationMinutes > 240)
            {
                throw new BusinessException($"Thời lượng mới của buổi #{session.SeqNo} phải từ 30 đến 240 phút.");
            }

            if (newStart <= now)
            {
                throw new BusinessException($"Thời điểm bắt đầu mới của buổi #{session.SeqNo} không được ở quá khứ.");
            }

            if (newRoomId == closedRoomId && newStart < closureEndsAt && newEnd > closureStartsAt)
            {
                throw new ConflictException($"Buổi #{session.SeqNo} đổi lịch vẫn nằm trong khung giờ chặn phòng.");
            }

            DateOnly newDateVn = ScheduleTimeHelper.ToVietnamDate(newStart);
            DateOnly newEndDateVn = ScheduleTimeHelper.ToVietnamDate(newEnd);
            if (newDateVn != newEndDateVn)
            {
                throw new BusinessException($"Buổi #{session.SeqNo} phải bắt đầu và kết thúc trong cùng một ngày theo giờ Việt Nam.");
            }

            // M02 (FR-2.9): Enforce center opening hours for rescheduled session slot.
            DateTime newStartVn = newStart + ScheduleTimeHelper.VietnamOffset;
            DateTime newEndVn = newEnd + ScheduleTimeHelper.VietnamOffset;
            string? openingHoursJson = await _classRepository.GetSettingStringAsync("center.opening_hours", ct);
            string? openingError = OpeningHoursHelper.ValidateSlot(
                openingHoursJson,
                ScheduleTimeHelper.ToIsoDayOfWeek(newDateVn),
                TimeOnly.FromDateTime(newStartVn),
                TimeOnly.FromDateTime(newEndVn));
            if (openingError != null)
            {
                throw new BusinessException(openingError);
            }

            if (holidays.Any(h => newDateVn >= h.StartDate && newDateVn <= h.EndDate))
            {
                throw new BusinessException($"Ngày mới của buổi #{session.SeqNo} rơi vào ngày nghỉ lễ.");
            }

            if (newRoomId != session.RoomId)
            {
                Room? targetRoom = await _roomRepository.GetByIdDetailAsync(newRoomId, ct);
                if (targetRoom == null)
                {
                    throw new NotFoundException($"Không tìm thấy phòng với mã {newRoomId}.");
                }

                if (targetRoom.Status != ActiveStatuses.Active)
                {
                    throw new BusinessException($"Phòng '{targetRoom.Name}' không còn hoạt động.");
                }

                // N03 (UC30 / FR-2.14): Emergency flag allows overriding sport (BR-15) and capacity (BR-14) checks.
                if (!actionInput.IsEmergency)
                {
                    // BR-15: target room must explicitly support the class's sport.
                    if (session.Class.Course != null &&
                        !targetRoom.Sports.Any(s => s.Id == session.Class.Course.SportId))
                    {
                        throw new BusinessException($"Phòng '{targetRoom.Name}' không phù hợp với môn học của lớp.");
                    }

                    if (targetRoom.Capacity < session.Class.Capacity)
                    {
                        throw new BusinessException(
                            $"Sức chứa phòng '{targetRoom.Name}' ({targetRoom.Capacity}) nhỏ hơn sĩ số lớp ({session.Class.Capacity}).");
                    }
                }
            }

            IReadOnlyList<RoomClosure> targetClosures = await _closureRepository.GetActiveOverlappingAsync(
                newRoomId, newStart, newEnd, ct);
            if (targetClosures.Count > 0)
            {
                throw new ConflictException($"Phòng mới của buổi #{session.SeqNo} đang có lịch chặn phòng trong khung giờ này.");
            }

            bool overlapsPlanned = plannedMoves.Any(m =>
                (m.RoomId == newRoomId || m.CoachId == session.CoachId) &&
                newStart < m.EndsAt &&
                newEnd > m.StartsAt);
            if (overlapsPlanned)
            {
                throw new ConflictException($"Khung giờ/phòng mới của buổi #{session.SeqNo} bị trùng với một buổi khác cùng đợt đổi lịch.");
            }

            bool hasConflict = await _closureRepository.HasSessionConflictAsync(
                newRoomId, session.CoachId, newStart, newEnd, excludeSessionId: session.Id, ct);
            if (hasConflict)
            {
                throw new ConflictException($"Khung giờ/phòng mới của buổi #{session.SeqNo} bị trùng lịch phòng hoặc HLV.");
            }

            session.RoomId = newRoomId;
            session.StartsAt = newStart;
            session.EndsAt = newEnd;
            session.IsEmergency = actionInput.IsEmergency;
            // M07: Reset reminder marker when rescheduled to a different time beyond the configured reminder window.
            if (oldStart != newStart && newStart > now.AddHours(reminderHours))
            {
                session.ReminderSentAt = null;
            }
            // M03: Recompute Class.StartDate and EndDate from active sessions.
            SyncClassDateBounds(session.Class);
            plannedMoves.Add((newRoomId, session.CoachId, newStart, newEnd));

            AddSessionNotifications(
                notifications,
                session,
                "SESSION_RESCHEDULED",
                $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã đổi lịch/phòng",
                $"Buổi học đã được chuyển lịch do chặn phòng {closedRoom.Name}.",
                now);

            _closureRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "SESSION_RESCHEDULED",
                EntityType = "SESSION",
                EntityId = session.Id.ToString(CultureInfo.InvariantCulture),
                OldValues = JsonSerializer.Serialize(new { roomId = oldRoomId, startsAt = oldStart, endsAt = oldEnd }, ScmsJsonOptions.Default),
                NewValues = JsonSerializer.Serialize(new { roomId = session.RoomId, startsAt = session.StartsAt, endsAt = session.EndsAt, isEmergency = session.IsEmergency }, ScmsJsonOptions.Default),
                Reason = actionReason ?? closureReason,
                CreatedAt = now
            });
            return;
        }

        throw new BusinessException("Phương án xử lý buổi ảnh hưởng chỉ nhận CANCEL hoặc RESCHEDULE.");
    }

    private static void AddSessionNotifications(
        List<Notification> notifications,
        Session session,
        string eventType,
        string title,
        string content,
        DateTime now)
    {
        HashSet<int> memberIds = session.Class.Enrollments
            .Select(e => e.MemberId)
            .ToHashSet();

        var recipientIds = memberIds
            .Append(session.CoachId)
            .Distinct();

        foreach (int userId in recipientIds)
        {
            notifications.Add(new Notification
            {
                UserId = userId,
                EventType = eventType,
                Title = title,
                Content = content,
                Link = memberIds.Contains(userId) ? $"/member/my-classes/{session.ClassId}" : "/coach/sessions",
                CreatedAt = now
            });
        }
    }

    private static void SyncClassDateBounds(Class cls)
    {
        if (cls.Sessions.Count == 0)
        {
            return;
        }

        List<Session> activeSessions = cls.Sessions
            .Where(s => s.Status != SessionStatuses.Cancelled)
            .ToList();
        if (activeSessions.Count > 0)
        {
            cls.StartDate = activeSessions.Min(s => ScheduleTimeHelper.ToVietnamDate(s.StartsAt));
            cls.EndDate = activeSessions.Max(s => ScheduleTimeHelper.ToVietnamDate(s.StartsAt));
        }
    }
}
