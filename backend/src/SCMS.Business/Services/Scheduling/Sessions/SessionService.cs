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
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Scheduling.Sessions;

public class SessionService : ISessionService
{
    // UC30: a rescheduled session must last 30-240 minutes.
    public const int MinSessionMinutes = 30;
    public const int MaxSessionMinutes = 240;

    private readonly ISessionRepository _sessionRepository;
    private readonly IClassRepository _classRepository;
    private readonly IRoomRepository _roomRepository;
    private readonly IRoomClosureRepository _roomClosureRepository;
    private readonly IHolidayClosureRepository _holidayRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<RescheduleSessionRequest> _rescheduleValidator;
    private readonly IValidator<CancelSessionRequest> _cancelValidator;
    private readonly IValidator<SubstituteCoachRequest> _substituteValidator;
    private readonly ILogger<SessionService> _logger;
    private readonly IPermissionChecker _permissionChecker;
    private readonly INotificationEmailQueue? _emailQueue;

    public SessionService(
        ISessionRepository sessionRepository,
        IClassRepository classRepository,
        IRoomRepository roomRepository,
        IRoomClosureRepository roomClosureRepository,
        IHolidayClosureRepository holidayRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<RescheduleSessionRequest> rescheduleValidator,
        IValidator<CancelSessionRequest> cancelValidator,
        IValidator<SubstituteCoachRequest> substituteValidator,
        ILogger<SessionService> logger,
        IPermissionChecker? permissionChecker = null,
        INotificationEmailQueue? emailQueue = null)
    {
        _sessionRepository = sessionRepository;
        _classRepository = classRepository;
        _roomRepository = roomRepository;
        _roomClosureRepository = roomClosureRepository;
        _holidayRepository = holidayRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _rescheduleValidator = rescheduleValidator;
        _cancelValidator = cancelValidator;
        _substituteValidator = substituteValidator;
        _logger = logger;
        _permissionChecker = permissionChecker ?? AllowAllPermissionChecker.Instance;
        _emailQueue = emailQueue;
    }

    public async Task<IReadOnlyList<SessionCalendarItemDto>> GetCalendarAsync(
        DateOnly? fromDate,
        DateOnly? toDate,
        int? roomId,
        int? coachId,
        int? classId,
        CancellationToken ct = default)
    {
        DateTime? fromUtc = fromDate.HasValue ? ScheduleTimeHelper.VietnamDayStartUtc(fromDate.Value) : null;
        DateTime? toUtc = toDate.HasValue ? ScheduleTimeHelper.VietnamDayEndExclusiveUtc(toDate.Value) : null;

        // D04: Coaches only ever see their own sessions (never other coaches' classes/rosters).
        // Receptionists require schedule.view_all; Managers always see the full center calendar.
        int? effectiveCoachId = coachId;
        if (_currentUser.RoleCode == RoleCodes.Coach)
        {
            effectiveCoachId = _currentUser.UserId;
        }
        else if (_currentUser.RoleCode == RoleCodes.Receptionist &&
                 !await _permissionChecker.HasPermissionAsync("schedule.view_all", ct))
        {
            throw new ForbiddenException("Bạn không có quyền xem lịch toàn trung tâm.");
        }

        IReadOnlyList<Session> sessions = await _sessionRepository.GetCalendarAsync(
            fromUtc, toUtc, roomId, effectiveCoachId, classId, ct);

        return sessions.Select(SessionCalendarItemDto.From).ToList();
    }

    public async Task<SessionCalendarItemDto> RescheduleAsync(
        int id,
        RescheduleSessionRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_rescheduleValidator, request, ct);

        Session? session = await _sessionRepository.GetByIdForUpdateAsync(id, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {id}.");
        }

        DateTime now = DateTime.UtcNow;
        EnsureSessionNotStarted(session, now, "Chỉ có thể đổi lịch buổi học đã lên lịch và chưa bắt đầu.");

        // UC30: at least 12 hours before the session starts, unless the emergency flag is on.
        int minHours = await _classRepository.GetSettingIntAsync("policy.modify_session_min_hours", 12, ct);
        if (!request.IsEmergency && session.StartsAt < now.AddHours(minHours))
        {
            throw new BusinessException(
                $"Buổi bắt đầu sau chưa đầy {minHours} giờ. Bật Khẩn cấp để tiếp tục.");
        }

        DateTime newStart = ScheduleTimeHelper.EnsureUtc(request.NewStartsAt);
        DateTime newEnd = ScheduleTimeHelper.EnsureUtc(request.NewEndsAt);

        // UC30 exception: end must be after start, duration 30-240 minutes, new time not in the past.
        if (newEnd <= newStart)
        {
            throw new BusinessException("Giờ kết thúc mới phải sau giờ bắt đầu.");
        }

        double durationMinutes = (newEnd - newStart).TotalMinutes;
        if (durationMinutes < MinSessionMinutes || durationMinutes > MaxSessionMinutes)
        {
            throw new BusinessException(
                $"Thời lượng buổi học phải từ {MinSessionMinutes} đến {MaxSessionMinutes} phút.");
        }

        if (newStart <= now)
        {
            throw new BusinessException("Thời điểm bắt đầu mới không được ở quá khứ.");
        }

        // FR-2.8 & FR-2.9: session must stay within a single Vietnam calendar day and not fall on a holiday.
        DateOnly newStartDate = ScheduleTimeHelper.ToVietnamDate(newStart);
        DateOnly newEndDate = ScheduleTimeHelper.ToVietnamDate(newEnd);
        if (newStartDate != newEndDate)
        {
            throw new BusinessException("Buổi học phải bắt đầu và kết thúc trong cùng một ngày theo giờ Việt Nam.");
        }

        bool fallsOnHoliday = await _holidayRepository.HasOverlapAsync(newStartDate, newEndDate, excludeId: null, ct);
        if (fallsOnHoliday)
        {
            throw new BusinessException("Ngày mới trùng ngày nghỉ lễ của trung tâm, vui lòng chọn ngày khác.");
        }

        // Enforce center opening hours for the new session slot.
        DateTime newStartVn = newStart + ScheduleTimeHelper.VietnamOffset;
        DateTime newEndVn = newEnd + ScheduleTimeHelper.VietnamOffset;
        string? openingHoursJson = await _classRepository.GetSettingStringAsync("center.opening_hours", ct);
        string? openingError = OpeningHoursHelper.ValidateSlot(
            openingHoursJson,
            ScheduleTimeHelper.ToIsoDayOfWeek(newStartDate),
            TimeOnly.FromDateTime(newStartVn),
            TimeOnly.FromDateTime(newEndVn));
        if (openingError != null)
        {
            throw new BusinessException(openingError);
        }

        Room? newRoom = await _roomRepository.GetByIdDetailAsync(request.NewRoomId, ct);
        if (newRoom == null)
        {
            throw new NotFoundException($"Không tìm thấy phòng với mã {request.NewRoomId}.");
        }

        if (newRoom.Status != ActiveStatuses.Active)
        {
            throw new BusinessException("Không thể chuyển buổi học sang phòng đã ngừng sử dụng.");
        }

        // FR-2.14: BR-15 (sport) and BR-14 (capacity) block the change unless the emergency flag is on.
        if (!newRoom.Sports.Any(s => s.Id == session.Class.Course.SportId) && !request.IsEmergency)
        {
            throw new BusinessException($"Phòng '{newRoom.Name}' không phù hợp với môn học của lớp.");
        }

        if (newRoom.Capacity < session.Class.Capacity && !request.IsEmergency)
        {
            throw new BusinessException(
                $"Sức chứa phòng '{newRoom.Name}' ({newRoom.Capacity}) nhỏ hơn sĩ số lớp ({session.Class.Capacity}).");
        }

        // FR-2.5: room/coach overlaps and room closures are never bypassed, even in an emergency.
        IReadOnlyList<RoomClosure> closures = await _roomClosureRepository.GetActiveOverlappingAsync(
            request.NewRoomId, newStart, newEnd, ct);
        if (closures.Count > 0)
        {
            throw new ConflictException($"Phòng '{newRoom.Name}' đang bị chặn trong khung giờ này.");
        }

        bool hasConflict = await _roomClosureRepository.HasSessionConflictAsync(
            request.NewRoomId, session.CoachId, newStart, newEnd, excludeSessionId: session.Id, ct);
        if (hasConflict)
        {
            throw new ConflictException("Khung giờ hoặc phòng mới bị trùng lịch phòng hoặc huấn luyện viên.");
        }

        int oldRoomId = session.RoomId;
        DateTime oldStart = session.StartsAt;
        DateTime oldEnd = session.EndsAt;

        session.RoomId = request.NewRoomId;
        session.StartsAt = newStart;
        session.EndsAt = newEnd;
        session.IsEmergency = request.IsEmergency;
        // M07 / I05: Reset reminder marker when rescheduled to a different time beyond the configured reminder window.
        int reminderHours = await _classRepository.GetSettingIntAsync("class.session_reminder_hours", 2, ct);
        if (oldStart != newStart && newStart > now.AddHours(reminderHours))
        {
            session.ReminderSentAt = null;
        }

        // K01: Keep Class.StartDate / EndDate in sync with its non-cancelled sessions.
        SyncClassDateBounds(session.Class);

        DateTime newStartLocal = newStart + ScheduleTimeHelper.VietnamOffset;
        string content = $"Buổi học chuyển sang {newStartLocal:HH:mm dd/MM/yyyy} tại phòng {newRoom.Name}.";
        if (!string.IsNullOrWhiteSpace(request.Reason))
        {
            content = content + $" Lý do: {request.Reason.Trim()}";
        }

        List<Notification> notifications = NotifyParticipants(
            session,
            "SESSION_RESCHEDULED",
            $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã đổi lịch/phòng",
            content,
            now);

        _sessionRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "SESSION_RESCHEDULED",
            EntityType = "SESSION",
            EntityId = session.Id.ToString(CultureInfo.InvariantCulture),
            OldValues = JsonSerializer.Serialize(new { roomId = oldRoomId, startsAt = oldStart, endsAt = oldEnd }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { roomId = session.RoomId, startsAt = session.StartsAt, endsAt = session.EndsAt, isEmergency = request.IsEmergency }, ScmsJsonOptions.Default),
            Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
            CreatedAt = now
        });

        await SaveAndEnqueueEmailsAsync(notifications, ct);

        _logger.LogInformation(
            "Rescheduled session {SessionId} to room {RoomId} at {StartsAt} (emergency={IsEmergency})",
            id, request.NewRoomId, newStart, request.IsEmergency);

        Session? refreshed = await _sessionRepository.GetByIdDetailAsync(id, ct);
        return SessionCalendarItemDto.From(refreshed ?? session);
    }

    public async Task<SessionCalendarItemDto> CancelAsync(
        int id,
        CancelSessionRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_cancelValidator, request, ct);

        Session? cancelled = null;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            Session? preview = await _sessionRepository.GetByIdDetailAsync(id, innerCt);
            if (preview == null)
            {
                throw new NotFoundException($"Không tìm thấy buổi học với mã {id}.");
            }

            // I03: Serialize session cancellations per class so concurrent requests cannot cancel the final active session.
            await _unitOfWork.AcquireAdvisoryLockAsync($"class-sessions:{preview.ClassId}", innerCt);

            Session? session = await _sessionRepository.GetByIdForUpdateAsync(id, innerCt);
            if (session == null)
            {
                throw new NotFoundException($"Không tìm thấy buổi học với mã {id}.");
            }

            DateTime now = DateTime.UtcNow;
            EnsureSessionNotStarted(session, now, "Chỉ có thể hủy buổi học đã lên lịch và chưa bắt đầu.");

            int minHours = await _classRepository.GetSettingIntAsync("policy.modify_session_min_hours", 12, innerCt);
            if (!request.IsEmergency && session.StartsAt < now.AddHours(minHours))
            {
                throw new BusinessException(
                    $"Buổi bắt đầu sau chưa đầy {minHours} giờ. Bật Khẩn cấp để tiếp tục.");
            }

            // I03: Prevent cancelling the last remaining active session via UC30; require UC32 class cancellation instead.
            if (session.Class.Sessions.Count > 0 &&
                !session.Class.Sessions.Any(s => s.Id != session.Id && s.Status != SessionStatuses.Cancelled))
            {
                throw new BusinessException(
                    "Đây là buổi học khả dụng cuối cùng của lớp. Vui lòng dùng chức năng Hủy cả lớp (UC32).");
            }

            // BR-5: cancelling one session creates no make-up session and no refund.
            session.Status = SessionStatuses.Cancelled;
            session.CancelReason = request.Reason.Trim();
            session.IsEmergency = request.IsEmergency;
            // K01: Recompute Class.StartDate / EndDate from remaining non-cancelled sessions.
            SyncClassDateBounds(session.Class);

            List<Notification> notifications = NotifyParticipants(
                session,
                "SESSION_CANCELLED",
                $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã bị hủy",
                $"Lý do: {session.CancelReason}",
                now);

            _sessionRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "SESSION_CANCELLED",
                EntityType = "SESSION",
                EntityId = session.Id.ToString(CultureInfo.InvariantCulture),
                OldValues = JsonSerializer.Serialize(new { status = SessionStatuses.Scheduled }, ScmsJsonOptions.Default),
                NewValues = JsonSerializer.Serialize(new { status = session.Status, isEmergency = session.IsEmergency }, ScmsJsonOptions.Default),
                Reason = session.CancelReason,
                CreatedAt = now
            });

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

            cancelled = session;
        }, ct);

        _logger.LogInformation("Cancelled session {SessionId} (emergency={IsEmergency})", id, request.IsEmergency);

        Session? refreshed = await _sessionRepository.GetByIdDetailAsync(id, ct);
        return SessionCalendarItemDto.From(refreshed ?? cancelled!);
    }

    public async Task<SessionCalendarItemDto> SubstituteCoachAsync(
        int id,
        SubstituteCoachRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_substituteValidator, request, ct);

        Session? session = await _sessionRepository.GetByIdForUpdateAsync(id, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {id}.");
        }

        DateTime now = DateTime.UtcNow;
        if ((session.Status != SessionStatuses.Scheduled && session.Status != SessionStatuses.Draft) || session.StartsAt <= now)
        {
            throw new BusinessException("Chỉ có thể gán dạy thay cho buổi học chưa diễn ra.");
        }

        if (request.SubstituteCoachId == session.CoachId)
        {
            throw new BusinessException("Huấn luyện viên được chọn đang phụ trách buổi học này.");
        }

        User? subCoach = await _classRepository.GetActiveCoachAsync(request.SubstituteCoachId, ct);
        if (subCoach == null)
        {
            throw new NotFoundException($"Không tìm thấy huấn luyện viên đang hoạt động với mã {request.SubstituteCoachId}.");
        }

        IReadOnlyList<Session> coachBusy = await _classRepository.GetOccupiedSessionsInRangeAsync(
            roomId: null, coachId: subCoach.Id, session.StartsAt, session.EndsAt, excludeClassId: null, ct);
        if (coachBusy.Any(s => s.Id != session.Id))
        {
            throw new ConflictException($"Huấn luyện viên '{subCoach.FullName}' bị trùng lịch dạy trong khung giờ này.");
        }

        int previousCoachId = session.CoachId;
        bool isReturningMainCoach = subCoach.Id == session.Class.CoachId;
        session.CoachId = subCoach.Id;
        session.IsSubstitute = !isReturningMainCoach;

        List<Notification> notifications = NotifyParticipants(
            session,
            "SESSION_SUBSTITUTE_COACH",
            $"Buổi #{session.SeqNo} lớp {session.Class.Name} đổi HLV dạy thay",
            $"HLV dạy thay: {subCoach.FullName}. Lý do: {request.Reason.Trim()}",
            now,
            extraRecipientId: previousCoachId);

        _sessionRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "SESSION_SUBSTITUTE_COACH",
            EntityType = "SESSION",
            EntityId = session.Id.ToString(CultureInfo.InvariantCulture),
            OldValues = JsonSerializer.Serialize(new { coachId = previousCoachId }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { coachId = subCoach.Id, isSubstitute = !isReturningMainCoach }, ScmsJsonOptions.Default),
            Reason = request.Reason.Trim(),
            CreatedAt = now
        });

        await SaveAndEnqueueEmailsAsync(notifications, ct);

        _logger.LogInformation("Assigned substitute coach {CoachId} to session {SessionId}", subCoach.Id, id);

        Session? refreshed = await _sessionRepository.GetByIdDetailAsync(id, ct);
        return SessionCalendarItemDto.From(refreshed ?? session);
    }

    /// <summary>
    /// UC30 precondition: only a SCHEDULED session that has not started yet can be changed or cancelled.
    /// </summary>
    private static void EnsureSessionNotStarted(Session session, DateTime now, string message)
    {
        if (session.Status != SessionStatuses.Scheduled || session.StartsAt <= now)
        {
            throw new BusinessException(message);
        }
    }

    private List<Notification> NotifyParticipants(
        Session session,
        string eventType,
        string title,
        string content,
        DateTime now,
        int? extraRecipientId = null)
    {
        HashSet<int> memberIds = session.Class.Enrollments
            .Select(e => e.MemberId)
            .ToHashSet();

        var recipients = memberIds
            .Append(session.CoachId)
            .ToList();

        if (extraRecipientId.HasValue)
        {
            recipients.Add(extraRecipientId.Value);
        }

        List<Notification> notifications = recipients.Distinct().Select(uid => new Notification
        {
            UserId = uid,
            EventType = eventType,
            Title = title,
            Content = content,
            Link = memberIds.Contains(uid) ? $"/member/my-classes/{session.ClassId}" : "/coach/sessions",
            CreatedAt = now
        }).ToList();

        _sessionRepository.AddNotifications(notifications);
        return notifications;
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

    private async Task SaveAndEnqueueEmailsAsync(IReadOnlyList<Notification> notifications, CancellationToken ct)
    {
        if (_emailQueue == null || notifications.Count == 0)
        {
            await _unitOfWork.SaveChangesAsync(ct);
            return;
        }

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
}
