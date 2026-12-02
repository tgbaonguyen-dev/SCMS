using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Scheduling.Sessions;

public class SessionService : ISessionService
{
    private readonly ISessionRepository _sessionRepository;
    private readonly IClassRepository _classRepository;
    private readonly IRoomRepository _roomRepository;
    private readonly IRoomClosureRepository _roomClosureRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IValidator<RescheduleSessionRequest> _rescheduleValidator;
    private readonly IValidator<CancelSessionRequest> _cancelValidator;
    private readonly IValidator<SubstituteCoachRequest> _substituteValidator;
    private readonly ILogger<SessionService> _logger;

    public SessionService(
        ISessionRepository sessionRepository,
        IClassRepository classRepository,
        IRoomRepository roomRepository,
        IRoomClosureRepository roomClosureRepository,
        IUnitOfWork unitOfWork,
        IValidator<RescheduleSessionRequest> rescheduleValidator,
        IValidator<CancelSessionRequest> cancelValidator,
        IValidator<SubstituteCoachRequest> substituteValidator,
        ILogger<SessionService> logger)
    {
        _sessionRepository = sessionRepository;
        _classRepository = classRepository;
        _roomRepository = roomRepository;
        _roomClosureRepository = roomClosureRepository;
        _unitOfWork = unitOfWork;
        _rescheduleValidator = rescheduleValidator;
        _cancelValidator = cancelValidator;
        _substituteValidator = substituteValidator;
        _logger = logger;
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

        IReadOnlyList<Session> sessions = await _sessionRepository.GetCalendarAsync(
            fromUtc, toUtc, roomId, coachId, classId, ct);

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

        if (session.Status != SessionStatuses.Scheduled && session.Status != SessionStatuses.Draft)
        {
            throw new BusinessException("Chỉ có thể đổi lịch buổi học chưa diễn ra.");
        }

        DateTime now = DateTime.UtcNow;
        int minHours = await _classRepository.GetSettingIntAsync("policy.modify_session_min_hours", 12, ct);
        if (!request.IsEmergency && session.StartsAt < now.AddHours(minHours))
        {
            throw new BusinessException(
                $"Chỉ được đổi lịch trước giờ bắt đầu ít nhất {minHours} giờ (hoặc bật chế độ khẩn cấp).");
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

        if (!newRoom.Sports.Any(s => s.Id == session.Class.Course.SportId))
        {
            throw new BusinessException($"Phòng '{newRoom.Name}' không phù hợp với môn học của lớp.");
        }

        if (newRoom.Capacity < session.Class.Capacity)
        {
            throw new BusinessException(
                $"Sức chứa phòng '{newRoom.Name}' ({newRoom.Capacity}) nhỏ hơn sĩ số lớp ({session.Class.Capacity}).");
        }

        DateTime newStart = ScheduleTimeHelper.EnsureUtc(request.NewStartsAt);
        DateTime newEnd = ScheduleTimeHelper.EnsureUtc(request.NewEndsAt);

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

        session.RoomId = request.NewRoomId;
        session.StartsAt = newStart;
        session.EndsAt = newEnd;
        session.IsEmergency = request.IsEmergency;

        NotifyParticipants(
            session,
            "SESSION_RESCHEDULED",
            $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã đổi lịch/phòng",
            $"Buổi học chuyển sang phòng {newRoom.Name}. Lý do: {request.Reason.Trim()}",
            now);

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Rescheduled session {SessionId} to room {RoomId}", id, request.NewRoomId);

        Session? refreshed = await _sessionRepository.GetByIdDetailAsync(id, ct);
        return SessionCalendarItemDto.From(refreshed ?? session);
    }

    public async Task<SessionCalendarItemDto> CancelAsync(
        int id,
        CancelSessionRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_cancelValidator, request, ct);

        Session? session = await _sessionRepository.GetByIdForUpdateAsync(id, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {id}.");
        }

        if (session.Status != SessionStatuses.Scheduled && session.Status != SessionStatuses.Draft)
        {
            throw new BusinessException("Chỉ có thể hủy buổi học chưa diễn ra.");
        }

        DateTime now = DateTime.UtcNow;
        int minHours = await _classRepository.GetSettingIntAsync("policy.modify_session_min_hours", 12, ct);
        if (!request.IsEmergency && session.StartsAt < now.AddHours(minHours))
        {
            throw new BusinessException(
                $"Chỉ được hủy buổi trước giờ bắt đầu ít nhất {minHours} giờ (hoặc bật chế độ khẩn cấp).");
        }

        session.Status = SessionStatuses.Cancelled;
        session.CancelReason = request.Reason.Trim();
        session.IsEmergency = request.IsEmergency;

        NotifyParticipants(
            session,
            "SESSION_CANCELLED",
            $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã bị hủy",
            $"Lý do: {session.CancelReason}",
            now);

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Cancelled session {SessionId}", id);

        Session? refreshed = await _sessionRepository.GetByIdDetailAsync(id, ct);
        return SessionCalendarItemDto.From(refreshed ?? session);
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

        if (session.Status != SessionStatuses.Scheduled && session.Status != SessionStatuses.Draft)
        {
            throw new BusinessException("Chỉ có thể gán dạy thay cho buổi học chưa diễn ra.");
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

        session.CoachId = subCoach.Id;
        session.IsSubstitute = true;

        NotifyParticipants(
            session,
            "SESSION_SUBSTITUTE_COACH",
            $"Buổi #{session.SeqNo} lớp {session.Class.Name} đổi HLV dạy thay",
            $"HLV dạy thay: {subCoach.FullName}. Lý do: {request.Reason.Trim()}",
            DateTime.UtcNow,
            extraRecipientId: subCoach.Id);

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Assigned substitute coach {CoachId} to session {SessionId}", subCoach.Id, id);

        Session? refreshed = await _sessionRepository.GetByIdDetailAsync(id, ct);
        return SessionCalendarItemDto.From(refreshed ?? session);
    }

    private void NotifyParticipants(
        Session session,
        string eventType,
        string title,
        string content,
        DateTime now,
        int? extraRecipientId = null)
    {
        var recipients = session.Class.Enrollments
            .Select(e => e.MemberId)
            .Append(session.CoachId)
            .ToList();

        if (extraRecipientId.HasValue)
        {
            recipients.Add(extraRecipientId.Value);
        }

        var notifications = recipients.Distinct().Select(uid => new Notification
        {
            UserId = uid,
            EventType = eventType,
            Title = title,
            Content = content,
            Link = $"/classes/{session.ClassId}",
            CreatedAt = now
        });

        _sessionRepository.AddNotifications(notifications);
    }
}
