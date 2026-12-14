using System.Globalization;
using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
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

public class HolidayClosureService : IHolidayClosureService
{
    private readonly IHolidayClosureRepository _holidayRepository;
    private readonly IRoomClosureRepository _roomClosureRepository;
    private readonly IRoomRepository _roomRepository;
    private readonly IClassRepository _classRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<PreviewHolidayClosureConflictsRequest> _previewValidator;
    private readonly IValidator<CreateHolidayClosureRequest> _createValidator;
    private readonly IValidator<UpdateHolidayClosureRequest> _updateValidator;
    private readonly IValidator<PushHolidaySessionRequest> _pushValidator;
    private readonly ILogger<HolidayClosureService> _logger;
    private readonly INotificationEmailQueue? _emailQueue;

    public HolidayClosureService(
        IHolidayClosureRepository holidayRepository,
        IRoomClosureRepository roomClosureRepository,
        IRoomRepository roomRepository,
        IClassRepository classRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<PreviewHolidayClosureConflictsRequest> previewValidator,
        IValidator<CreateHolidayClosureRequest> createValidator,
        IValidator<UpdateHolidayClosureRequest> updateValidator,
        IValidator<PushHolidaySessionRequest> pushValidator,
        ILogger<HolidayClosureService> logger,
        INotificationEmailQueue? emailQueue = null)
    {
        _holidayRepository = holidayRepository;
        _roomClosureRepository = roomClosureRepository;
        _roomRepository = roomRepository;
        _classRepository = classRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _previewValidator = previewValidator;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _pushValidator = pushValidator;
        _logger = logger;
        _emailQueue = emailQueue;
    }

    public async Task<IReadOnlyList<HolidayClosureDto>> GetByYearAsync(int? year, CancellationToken ct = default)
    {
        if (year.HasValue && (year.Value < 1 || year.Value > 9999))
        {
            throw new BusinessException("Năm tra cứu phải nằm trong khoảng từ 1 đến 9999.");
        }

        IReadOnlyList<HolidayClosure> holidays = await _holidayRepository.GetByYearAsync(year, ct);
        var dtos = new List<HolidayClosureDto>(holidays.Count);
        foreach (HolidayClosure holiday in holidays)
        {
            DateTime startsAtUtc = ScheduleTimeHelper.VietnamDayStartUtc(holiday.StartDate);
            DateTime endsAtUtc = ScheduleTimeHelper.VietnamDayEndExclusiveUtc(holiday.EndDate);
            List<Session> affected = await _holidayRepository.GetAffectedScheduledSessionsAsync(
                startsAtUtc, endsAtUtc, ct);
            dtos.Add(HolidayClosureDto.From(holiday, affected.Count));
        }

        return dtos;
    }

    public async Task<ClosureConflictPreviewDto> PreviewConflictsAsync(
        PreviewHolidayClosureConflictsRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_previewValidator, request, ct);

        DateTime startsAtUtc = ScheduleTimeHelper.VietnamDayStartUtc(request.StartDate);
        DateTime endsAtUtc = ScheduleTimeHelper.VietnamDayEndExclusiveUtc(request.EndDate);

        List<Session> affected = await _holidayRepository.GetAffectedScheduledSessionsAsync(
            startsAtUtc, endsAtUtc, ct);

        return new ClosureConflictPreviewDto
        {
            AffectedSessions = affected.Select(AffectedSessionDto.From).ToList()
        };
    }

    public async Task<HolidayClosureDto> CreateAsync(CreateHolidayClosureRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        if (await _holidayRepository.HasOverlapAsync(request.StartDate, request.EndDate, excludeId: null, ct))
        {
            throw new ConflictException("Khoảng ngày nghỉ lễ bị trùng với ngày nghỉ lễ đã khai báo.");
        }

        DateTime startsAtUtc = ScheduleTimeHelper.VietnamDayStartUtc(request.StartDate);
        DateTime endsAtUtc = ScheduleTimeHelper.VietnamDayEndExclusiveUtc(request.EndDate);
        DateTime now = DateTime.UtcNow;

        var holiday = new HolidayClosure
        {
            Name = request.Name.Trim(),
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            CreatedBy = _currentUser.UserId,
            CreatedAt = now
        };

        int affectedCount = 0;
        int pendingCount = 0;
        var sessionActions = request.SessionActions ?? [];

        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            List<Session> affectedSessions = await _holidayRepository.GetAffectedScheduledSessionsAsync(
                startsAtUtc, endsAtUtc, innerCt);

            int resolvedCount = 0;
            var notifications = new List<Notification>();

            // UC26 2-step flow: when SessionActions is empty, save the holiday immediately and keep
            // overlapping SCHEDULED sessions in GET /api/holiday-closures/{id}/affected-sessions.
            // Inline SessionActions remain supported for callers that choose to resolve sessions immediately.
            if (sessionActions.Count > 0)
            {
                Dictionary<int, SessionClosureActionInput> actionsBySession = sessionActions
                    .GroupBy(a => a.SessionId)
                    .ToDictionary(g => g.Key, g => g.Last());

                // L01: Lock affected classes in ascending order when cancelling sessions to prevent concurrent races with UC30.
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
                    affectedSessions = await _holidayRepository.GetAffectedScheduledSessionsAsync(
                        startsAtUtc, endsAtUtc, innerCt);
                }

                int minHours = await _classRepository.GetSettingIntAsync("policy.modify_session_min_hours", 12, innerCt);
                IReadOnlyList<HolidayClosure> existingHolidays = await _holidayRepository.GetFromDateAsync(request.StartDate, innerCt);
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
                        request.Name.Trim(),
                        request.StartDate,
                        request.EndDate,
                        minHours,
                        existingHolidays,
                        plannedMoves,
                        notifications,
                        now,
                        innerCt);
                    resolvedCount++;
                }
            }

            affectedCount = affectedSessions.Count;
            pendingCount = Math.Max(0, affectedCount - resolvedCount);

            _holidayRepository.Add(holiday);
            if (notifications.Count > 0)
            {
                _holidayRepository.AddNotifications(notifications);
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

            _holidayRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "HOLIDAY_CLOSURE_CREATED",
                EntityType = "HOLIDAY_CLOSURE",
                EntityId = holiday.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(holiday.Name),
                NewValues = JsonSerializer.Serialize(new
                {
                    name = holiday.Name,
                    startDate = holiday.StartDate,
                    endDate = holiday.EndDate,
                    pendingAffectedSessions = pendingCount
                }, ScmsJsonOptions.Default),
                CreatedAt = now
            });

            await _unitOfWork.SaveChangesAsync(innerCt);
        }, ct);

        _logger.LogInformation(
            "Created holiday closure {HolidayId} ({HolidayName}) (affected={AffectedCount}, pending={PendingCount})",
            holiday.Id, holiday.Name, affectedCount, pendingCount);

        return HolidayClosureDto.From(holiday, pendingCount);
    }

    public async Task<HolidayClosureDto> UpdateAsync(
        int id,
        UpdateHolidayClosureRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, ct);

        HolidayClosure? holiday = await _holidayRepository.GetByIdAsync(id, ct);
        if (holiday == null)
        {
            throw new NotFoundException($"Không tìm thấy ngày nghỉ lễ với mã {id}.");
        }

        if (await _holidayRepository.HasOverlapAsync(request.StartDate, request.EndDate, excludeId: id, ct))
        {
            throw new ConflictException("Khoảng ngày nghỉ lễ bị trùng với ngày nghỉ lễ đã khai báo.");
        }

        string oldName = holiday.Name;
        DateOnly oldStart = holiday.StartDate;
        DateOnly oldEnd = holiday.EndDate;
        DateTime now = DateTime.UtcNow;

        holiday.Name = request.Name.Trim();
        holiday.StartDate = request.StartDate;
        holiday.EndDate = request.EndDate;

        DateTime startsAtUtc = ScheduleTimeHelper.VietnamDayStartUtc(holiday.StartDate);
        DateTime endsAtUtc = ScheduleTimeHelper.VietnamDayEndExclusiveUtc(holiday.EndDate);
        List<Session> affected = await _holidayRepository.GetAffectedScheduledSessionsAsync(
            startsAtUtc, endsAtUtc, ct);

        _holidayRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "HOLIDAY_CLOSURE_UPDATED",
            EntityType = "HOLIDAY_CLOSURE",
            EntityId = holiday.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(holiday.Name),
            OldValues = JsonSerializer.Serialize(new
            {
                name = oldName,
                startDate = oldStart,
                endDate = oldEnd
            }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new
            {
                name = holiday.Name,
                startDate = holiday.StartDate,
                endDate = holiday.EndDate,
                pendingAffectedSessions = affected.Count
            }, ScmsJsonOptions.Default),
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Updated holiday closure {HolidayId} ({HolidayName}) (pendingAffected={PendingCount})",
            holiday.Id, holiday.Name, affected.Count);

        return HolidayClosureDto.From(holiday, affected.Count);
    }

    public async Task<ClosureConflictPreviewDto> GetAffectedSessionsAsync(int id, CancellationToken ct = default)
    {
        HolidayClosure? holiday = await _holidayRepository.GetByIdAsync(id, ct);
        if (holiday == null)
        {
            throw new NotFoundException($"Không tìm thấy ngày nghỉ lễ với mã {id}.");
        }

        DateTime startsAtUtc = ScheduleTimeHelper.VietnamDayStartUtc(holiday.StartDate);
        DateTime endsAtUtc = ScheduleTimeHelper.VietnamDayEndExclusiveUtc(holiday.EndDate);

        List<Session> affected = await _holidayRepository.GetAffectedScheduledSessionsAsync(
            startsAtUtc, endsAtUtc, ct);

        return new ClosureConflictPreviewDto
        {
            AffectedSessions = affected.Select(AffectedSessionDto.From).ToList()
        };
    }

    public async Task<AffectedSessionDto> PushSessionToEndAsync(
        int holidayId,
        int sessionId,
        PushHolidaySessionRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_pushValidator, request, ct);

        HolidayClosure? holiday = await _holidayRepository.GetByIdAsync(holidayId, ct);
        if (holiday == null)
        {
            throw new NotFoundException($"Không tìm thấy ngày nghỉ lễ với mã {holidayId}.");
        }

        Session? session = await _holidayRepository.GetSessionForPushAsync(sessionId, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {sessionId}.");
        }

        DateTime now = DateTime.UtcNow;
        if (session.Status != SessionStatuses.Scheduled || session.StartsAt <= now)
        {
            throw new BusinessException("Chỉ có thể dời buổi học đã lên lịch và chưa bắt đầu.");
        }

        DateTime holidayStartUtc = ScheduleTimeHelper.VietnamDayStartUtc(holiday.StartDate);
        DateTime holidayEndUtc = ScheduleTimeHelper.VietnamDayEndExclusiveUtc(holiday.EndDate);
        if (session.StartsAt >= holidayEndUtc || session.EndsAt <= holidayStartUtc)
        {
            throw new BusinessException("Buổi học không nằm trong khoảng ngày nghỉ lễ này.");
        }

        int minHours = await _classRepository.GetSettingIntAsync("policy.modify_session_min_hours", 12, ct);
        if (!request.IsEmergency && session.StartsAt < now.AddHours(minHours))
        {
            throw new BusinessException(
                $"Buổi bắt đầu sau chưa đầy {minHours} giờ. Bật Khẩn cấp và nhập lý do để tiếp tục.");
        }

        IReadOnlyList<HolidayClosure> existingHolidays = await _holidayRepository.GetFromDateAsync(holiday.StartDate, ct);
        Class cls = session.Class;
        DateOnly maxSessionDate = cls.Sessions
            .Where(s => s.Status != SessionStatuses.Cancelled)
            .Select(s => ScheduleTimeHelper.ToVietnamDate(s.StartsAt))
            .DefaultIfEmpty(cls.EndDate)
            .Max();
        DateOnly lastDate = maxSessionDate > cls.EndDate ? maxSessionDate : cls.EndDate;

        DateOnly nextDate = FindNextClassDate(
            lastDate.AddDays(1),
            cls.DaysOfWeek,
            holiday.StartDate,
            holiday.EndDate,
            existingHolidays);

        DateTime oldStart = session.StartsAt;
        DateTime oldEnd = session.EndsAt;
        DateOnly oldClassEndDate = cls.EndDate;
        DateTime newStart = ScheduleTimeHelper.ToUtcFromVietnamLocal(nextDate, cls.StartTime);
        DateTime newEnd = ScheduleTimeHelper.ToUtcFromVietnamLocal(nextDate, cls.EndTime);

        // N02 (FR-2.9): Enforce center opening hours for the pushed session slot.
        string? openingHoursJson = await _classRepository.GetSettingStringAsync("center.opening_hours", ct);
        string? openingError = OpeningHoursHelper.ValidateSlot(
            openingHoursJson,
            ScheduleTimeHelper.ToIsoDayOfWeek(nextDate),
            cls.StartTime,
            cls.EndTime);
        if (openingError != null)
        {
            throw new BusinessException(openingError);
        }

        IReadOnlyList<RoomClosure> roomClosures = await _roomClosureRepository.GetActiveOverlappingAsync(
            session.RoomId, newStart, newEnd, ct);
        if (roomClosures.Count > 0)
        {
            throw new ConflictException(
                $"Không thể dời buổi #{session.SeqNo} xuống cuối khóa ({nextDate:dd/MM/yyyy}) do phòng đang bị chặn.");
        }

        bool hasConflict = await _roomClosureRepository.HasSessionConflictAsync(
            session.RoomId, session.CoachId, newStart, newEnd, excludeSessionId: session.Id, ct);
        if (hasConflict)
        {
            throw new ConflictException(
                $"Không thể dời buổi #{session.SeqNo} xuống cuối khóa ({nextDate:dd/MM/yyyy}) do trùng lịch phòng hoặc HLV.");
        }

        session.StartsAt = newStart;
        session.EndsAt = newEnd;
        session.IsEmergency = request.IsEmergency;
        // M07 / L05: Reset reminder marker when pushed to a different time beyond the configured reminder window.
        int reminderHours = await _classRepository.GetSettingIntAsync("class.session_reminder_hours", 2, ct);
        if (oldStart != newStart && newStart > now.AddHours(reminderHours))
        {
            session.ReminderSentAt = null;
        }
        // L03: Recompute Class.StartDate and EndDate from non-cancelled sessions.
        SyncClassDateBounds(cls);

        var notifications = new List<Notification>();
        AddNotifications(
            notifications,
            session,
            "SESSION_RESCHEDULED",
            $"Buổi #{session.SeqNo} lớp {cls.Name} được dời xuống cuối khóa",
            $"Do ngày nghỉ lễ {holiday.Name}, buổi học được dời sang ngày {nextDate:dd/MM/yyyy}.",
            now);
        _holidayRepository.AddNotifications(notifications);

        string auditReason = string.IsNullOrWhiteSpace(request.Reason)
            ? $"Dời cuối khóa do nghỉ lễ: {holiday.Name}"
            : request.Reason.Trim();
        _holidayRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "SESSION_PUSHED_TO_END",
            EntityType = "SESSION",
            EntityId = session.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(cls.Name),
            OldValues = JsonSerializer.Serialize(new { startsAt = oldStart, endsAt = oldEnd, classEndDate = oldClassEndDate }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { startsAt = newStart, endsAt = newEnd, classEndDate = cls.EndDate, isEmergency = request.IsEmergency }, ScmsJsonOptions.Default),
            Reason = auditReason,
            CreatedAt = now
        });

        if (_emailQueue == null || notifications.Count == 0)
        {
            await _unitOfWork.SaveChangesAsync(ct);
        }
        else
        {
            await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
            {
                await _unitOfWork.SaveChangesAsync(innerCt);
                foreach (Notification n in notifications)
                {
                    if (n.Id > 0)
                    {
                        await _emailQueue.EnqueueAsync(n.Id, innerCt);
                    }
                }
            }, ct);
        }

        _logger.LogInformation(
            "Pushed session {SessionId} to end of class {ClassId} ({NextDate}) for holiday {HolidayId}",
            session.Id, cls.Id, nextDate, holidayId);

        return AffectedSessionDto.From(session);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        HolidayClosure? holiday = await _holidayRepository.GetByIdAsync(id, ct);
        if (holiday == null)
        {
            throw new NotFoundException($"Không tìm thấy ngày nghỉ lễ với mã {id}.");
        }

        DateTime now = DateTime.UtcNow;
        holiday.DeletedAt = now;
        _holidayRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "HOLIDAY_CLOSURE_DELETED",
            EntityType = "HOLIDAY_CLOSURE",
            EntityId = holiday.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(holiday.Name),
            OldValues = JsonSerializer.Serialize(new
            {
                name = holiday.Name,
                startDate = holiday.StartDate,
                endDate = holiday.EndDate
            }, ScmsJsonOptions.Default),
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Soft-deleted holiday closure {HolidayId}", id);
    }

    private async Task ApplyInlineActionAsync(
        Session session,
        SessionClosureActionInput actionInput,
        string holidayName,
        DateOnly holidayStart,
        DateOnly holidayEnd,
        int minHours,
        IReadOnlyList<HolidayClosure> existingHolidays,
        List<(int RoomId, int CoachId, DateTime StartsAt, DateTime EndsAt)> plannedMoves,
        List<Notification> notifications,
        DateTime now,
        CancellationToken ct)
    {
        if (session.StartsAt <= now)
        {
            throw new BusinessException($"Buổi #{session.SeqNo} đã bắt đầu, không thể hủy hoặc đổi lịch.");
        }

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
            // L01: Prevent cancelling the last remaining active session via UC26; require UC32 class cancellation instead.
            if (session.Class.Sessions.Count > 0 &&
                !session.Class.Sessions.Any(s => s.Id != session.Id && s.Status != SessionStatuses.Cancelled))
            {
                throw new BusinessException(
                    $"Buổi #{session.SeqNo} là buổi học khả dụng cuối cùng của lớp '{session.Class.Name}'. Vui lòng dùng chức năng Hủy cả lớp (UC32).");
            }

            string cancelReason = actionReason ?? $"Nghỉ lễ: {holidayName}";
            session.Status = SessionStatuses.Cancelled;
            session.CancelReason = cancelReason;
            session.IsEmergency = actionInput.IsEmergency;
            // L03: Recompute Class.StartDate and EndDate from remaining active sessions.
            SyncClassDateBounds(session.Class);

            AddNotifications(
                notifications,
                session,
                "SESSION_CANCELLED",
                $"Buổi #{session.SeqNo} lớp {session.Class.Name} nghỉ lễ",
                $"Buổi học bị hủy do ngày nghỉ lễ {holidayName}.",
                now);

            _holidayRepository.AddAuditLog(new AuditLog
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

            // L04 (UC26): Rescheduling a holiday-affected session must preserve its original duration.
            if ((newEnd - newStart) != (oldEnd - oldStart))
            {
                throw new BusinessException(
                    $"Thời lượng mới của buổi #{session.SeqNo} phải giữ nguyên {(int)(oldEnd - oldStart).TotalMinutes} phút như buổi gốc.");
            }

            if (newStart <= now)
            {
                throw new BusinessException($"Thời điểm bắt đầu mới của buổi #{session.SeqNo} không được ở quá khứ.");
            }

            DateOnly newDateVn = ScheduleTimeHelper.ToVietnamDate(newStart);
            DateOnly newEndDateVn = ScheduleTimeHelper.ToVietnamDate(newEnd);
            if (newDateVn != newEndDateVn)
            {
                throw new BusinessException($"Buổi #{session.SeqNo} phải bắt đầu và kết thúc trong cùng một ngày theo giờ Việt Nam.");
            }

            // L02 (FR-2.9): Enforce center opening hours for rescheduled session slot.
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

            bool fallsOnHoliday = (newDateVn >= holidayStart && newDateVn <= holidayEnd) ||
                                  existingHolidays.Any(h => newDateVn >= h.StartDate && newDateVn <= h.EndDate) ||
                                  await _holidayRepository.HasOverlapAsync(newDateVn, newDateVn, excludeId: null, ct);
            if (fallsOnHoliday)
            {
                throw new BusinessException($"Ngày mới của buổi #{session.SeqNo} vẫn trùng ngày nghỉ lễ.");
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
                    // BR-15: target room must support the class's sport.
                    if (session.Class.Course != null &&
                        !targetRoom.Sports.Any(s => s.Id == session.Class.Course.SportId))
                    {
                        throw new BusinessException($"Phòng '{targetRoom.Name}' không phù hợp với môn học của lớp.");
                    }

                    // BR-14: target room capacity must fit the class capacity.
                    if (targetRoom.Capacity < session.Class.Capacity)
                    {
                        throw new BusinessException(
                            $"Sức chứa phòng '{targetRoom.Name}' ({targetRoom.Capacity}) nhỏ hơn sĩ số lớp ({session.Class.Capacity}).");
                    }
                }
            }

            IReadOnlyList<RoomClosure> roomClosures = await _roomClosureRepository.GetActiveOverlappingAsync(
                newRoomId, newStart, newEnd, ct);
            if (roomClosures.Count > 0)
            {
                throw new ConflictException($"Phòng mới của buổi #{session.SeqNo} đang bị chặn trong khung giờ này.");
            }

            bool overlapsPlanned = plannedMoves.Any(m =>
                (m.RoomId == newRoomId || m.CoachId == session.CoachId) &&
                newStart < m.EndsAt &&
                newEnd > m.StartsAt);
            if (overlapsPlanned)
            {
                throw new ConflictException($"Khung giờ/phòng mới của buổi #{session.SeqNo} bị trùng với một buổi khác cùng đợt đổi lịch.");
            }

            bool hasConflict = await _roomClosureRepository.HasSessionConflictAsync(
                newRoomId, session.CoachId, newStart, newEnd, excludeSessionId: session.Id, ct);
            if (hasConflict)
            {
                throw new ConflictException($"Khung giờ/phòng mới của buổi #{session.SeqNo} bị trùng lịch.");
            }

            session.RoomId = newRoomId;
            session.StartsAt = newStart;
            session.EndsAt = newEnd;
            session.IsEmergency = actionInput.IsEmergency;
            // M07 / L05: Reset reminder marker when rescheduled to a different time beyond the configured reminder window.
            int reminderHours = await _classRepository.GetSettingIntAsync("class.session_reminder_hours", 2, ct);
            if (oldStart != newStart && newStart > now.AddHours(reminderHours))
            {
                session.ReminderSentAt = null;
            }
            // L03: Recompute Class.StartDate and EndDate from active sessions.
            SyncClassDateBounds(session.Class);
            plannedMoves.Add((newRoomId, session.CoachId, newStart, newEnd));

            AddNotifications(
                notifications,
                session,
                "SESSION_RESCHEDULED",
                $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã đổi lịch do nghỉ lễ",
                $"Buổi học đã được dời lịch do ngày nghỉ lễ {holidayName}.",
                now);

            _holidayRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "SESSION_RESCHEDULED",
                EntityType = "SESSION",
                EntityId = session.Id.ToString(CultureInfo.InvariantCulture),
                OldValues = JsonSerializer.Serialize(new { roomId = oldRoomId, startsAt = oldStart, endsAt = oldEnd }, ScmsJsonOptions.Default),
                NewValues = JsonSerializer.Serialize(new { roomId = session.RoomId, startsAt = session.StartsAt, endsAt = session.EndsAt, isEmergency = session.IsEmergency }, ScmsJsonOptions.Default),
                Reason = actionReason ?? $"Nghỉ lễ: {holidayName}",
                CreatedAt = now
            });
            return;
        }

        if (action == "PUSH_TO_END")
        {
            DateTime oldStart = session.StartsAt;
            DateTime oldEnd = session.EndsAt;
            Class cls = session.Class;
            DateOnly oldEndDate = cls.EndDate;
            DateOnly maxSessionDate = cls.Sessions
                .Where(s => s.Status != SessionStatuses.Cancelled)
                .Select(s => ScheduleTimeHelper.ToVietnamDate(s.StartsAt))
                .DefaultIfEmpty(cls.EndDate)
                .Max();
            DateOnly lastDate = maxSessionDate > cls.EndDate ? maxSessionDate : cls.EndDate;

            DateOnly nextDate = FindNextClassDate(
                lastDate.AddDays(1),
                cls.DaysOfWeek,
                holidayStart,
                holidayEnd,
                existingHolidays);

            DateTime newStart = ScheduleTimeHelper.ToUtcFromVietnamLocal(nextDate, cls.StartTime);
            DateTime newEnd = ScheduleTimeHelper.ToUtcFromVietnamLocal(nextDate, cls.EndTime);

            // N02 (FR-2.9): Enforce center opening hours for the pushed session slot.
            string? openingHoursJson = await _classRepository.GetSettingStringAsync("center.opening_hours", ct);
            string? openingError = OpeningHoursHelper.ValidateSlot(
                openingHoursJson,
                ScheduleTimeHelper.ToIsoDayOfWeek(nextDate),
                cls.StartTime,
                cls.EndTime);
            if (openingError != null)
            {
                throw new BusinessException(openingError);
            }

            IReadOnlyList<RoomClosure> roomClosures = await _roomClosureRepository.GetActiveOverlappingAsync(
                session.RoomId, newStart, newEnd, ct);
            if (roomClosures.Count > 0)
            {
                throw new ConflictException(
                    $"Không thể dời buổi #{session.SeqNo} xuống cuối khóa ({nextDate:dd/MM/yyyy}) do phòng đang bị chặn.");
            }

            bool overlapsPlanned = plannedMoves.Any(m =>
                (m.RoomId == session.RoomId || m.CoachId == session.CoachId) &&
                newStart < m.EndsAt &&
                newEnd > m.StartsAt);
            if (overlapsPlanned)
            {
                throw new ConflictException(
                    $"Không thể dời buổi #{session.SeqNo} xuống cuối khóa ({nextDate:dd/MM/yyyy}) do trùng lịch với buổi khác cùng đợt.");
            }

            bool hasConflict = await _roomClosureRepository.HasSessionConflictAsync(
                session.RoomId, session.CoachId, newStart, newEnd, excludeSessionId: session.Id, ct);
            if (hasConflict)
            {
                throw new ConflictException(
                    $"Không thể dời buổi #{session.SeqNo} xuống cuối khóa ({nextDate:dd/MM/yyyy}) do trùng lịch phòng hoặc HLV.");
            }

            session.StartsAt = newStart;
            session.EndsAt = newEnd;
            session.IsEmergency = actionInput.IsEmergency;
            // M07 / L05: Reset reminder marker when pushed to a different time beyond the configured reminder window.
            int reminderHours = await _classRepository.GetSettingIntAsync("class.session_reminder_hours", 2, ct);
            if (oldStart != newStart && newStart > now.AddHours(reminderHours))
            {
                session.ReminderSentAt = null;
            }
            plannedMoves.Add((session.RoomId, session.CoachId, newStart, newEnd));
            // L03: Recompute Class.StartDate and EndDate from active sessions.
            SyncClassDateBounds(cls);

            AddNotifications(
                notifications,
                session,
                "SESSION_RESCHEDULED",
                $"Buổi #{session.SeqNo} lớp {cls.Name} được dời xuống cuối khóa",
                $"Do ngày nghỉ lễ {holidayName}, buổi học được dời sang ngày {nextDate:dd/MM/yyyy}.",
                now);

            _holidayRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "SESSION_PUSHED_TO_END",
                EntityType = "SESSION",
                EntityId = session.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(cls.Name),
                OldValues = JsonSerializer.Serialize(new { startsAt = oldStart, endsAt = oldEnd, classEndDate = oldEndDate }, ScmsJsonOptions.Default),
                NewValues = JsonSerializer.Serialize(new { startsAt = newStart, endsAt = newEnd, classEndDate = cls.EndDate, isEmergency = session.IsEmergency }, ScmsJsonOptions.Default),
                Reason = actionReason ?? $"Dời cuối khóa do nghỉ lễ: {holidayName}",
                CreatedAt = now
            });
            return;
        }

        throw new BusinessException("Phương án xử lý chỉ nhận CANCEL, RESCHEDULE hoặc PUSH_TO_END.");
    }

    private static DateOnly FindNextClassDate(
        DateOnly candidate,
        IReadOnlyCollection<short> daysOfWeek,
        DateOnly newHolidayStart,
        DateOnly newHolidayEnd,
        IReadOnlyList<HolidayClosure> existingHolidays)
    {
        HashSet<short> allowedDays = daysOfWeek.ToHashSet();
        for (int i = 0; i < 365; i++)
        {
            DateOnly date = candidate.AddDays(i);
            short isoDay = ScheduleTimeHelper.ToIsoDayOfWeek(date);
            if (!allowedDays.Contains(isoDay))
            {
                continue;
            }

            bool isHoliday = (date >= newHolidayStart && date <= newHolidayEnd) ||
                             existingHolidays.Any(h => date >= h.StartDate && date <= h.EndDate);
            if (!isHoliday)
            {
                return date;
            }
        }

        throw new BusinessException("Không tìm được ngày học bù hợp lệ trong 365 ngày tiếp theo.");
    }

    private static void AddNotifications(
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
