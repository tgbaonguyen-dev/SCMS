using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Catalog.Closures;

public class RoomClosureService : IRoomClosureService
{
    private readonly IRoomClosureRepository _closureRepository;
    private readonly IRoomRepository _roomRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<PreviewRoomClosureConflictsRequest> _previewValidator;
    private readonly IValidator<CreateRoomClosureRequest> _createValidator;
    private readonly ILogger<RoomClosureService> _logger;

    public RoomClosureService(
        IRoomClosureRepository closureRepository,
        IRoomRepository roomRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<PreviewRoomClosureConflictsRequest> previewValidator,
        IValidator<CreateRoomClosureRequest> createValidator,
        ILogger<RoomClosureService> logger)
    {
        _closureRepository = closureRepository;
        _roomRepository = roomRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _previewValidator = previewValidator;
        _createValidator = createValidator;
        _logger = logger;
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

        var dtos = items.Select(x => RoomClosureDto.From(x.Closure, x.RoomName)).ToList();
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

        List<Session> affectedSessions = await _closureRepository.GetAffectedScheduledSessionsAsync(
            request.RoomId, startsAt, endsAt, ct);

        Dictionary<int, SessionClosureActionInput> actionsBySession = request.SessionActions
            .GroupBy(a => a.SessionId)
            .ToDictionary(g => g.Key, g => g.Last());

        DateTime now = DateTime.UtcNow;
        var notifications = new List<Notification>();
        var plannedMoves = new List<(int RoomId, int CoachId, DateTime StartsAt, DateTime EndsAt)>();

        foreach (Session session in affectedSessions)
        {
            if (!actionsBySession.TryGetValue(session.Id, out SessionClosureActionInput? actionInput))
            {
                throw new BusinessException(
                    $"Buổi #{session.SeqNo} của lớp '{session.Class.Name}' bị trùng lịch chặn phòng và cần chọn phương án xử lý (CANCEL hoặc RESCHEDULE).");
            }

            string action = actionInput.Action.Trim().ToUpperInvariant();
            if (action == "CANCEL")
            {
                session.Status = SessionStatuses.Cancelled;
                session.CancelReason = string.IsNullOrWhiteSpace(request.Reason)
                    ? "Hủy do chặn phòng."
                    : request.Reason.Trim();
                session.IsEmergency = true;

                AddSessionNotifications(
                    notifications,
                    session,
                    "SESSION_CANCELLED",
                    $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã bị hủy",
                    $"Buổi học bị hủy do chặn phòng {room.Name}. Lý do: {session.CancelReason}",
                    now);
            }
            else if (action == "RESCHEDULE")
            {
                DateTime newStart = ScheduleTimeHelper.EnsureUtc(actionInput.NewStartsAt ?? session.StartsAt);
                DateTime newEnd = ScheduleTimeHelper.EnsureUtc(actionInput.NewEndsAt ?? session.EndsAt);
                int newRoomId = actionInput.NewRoomId ?? session.RoomId;

                if (newEnd <= newStart)
                {
                    throw new BusinessException($"Thời điểm kết thúc mới của buổi #{session.SeqNo} phải sau thời điểm bắt đầu.");
                }

                if (newStart <= now)
                {
                    throw new BusinessException($"Thời điểm bắt đầu mới của buổi #{session.SeqNo} không được ở quá khứ.");
                }

                if (newRoomId == request.RoomId && newStart < endsAt && newEnd > startsAt)
                {
                    throw new ConflictException($"Buổi #{session.SeqNo} đổi lịch vẫn nằm trong khung giờ chặn phòng.");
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

                    if (session.Class.Course != null &&
                        targetRoom.Sports.Count > 0 &&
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
                plannedMoves.Add((newRoomId, session.CoachId, newStart, newEnd));

                AddSessionNotifications(
                    notifications,
                    session,
                    "SESSION_RESCHEDULED",
                    $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã đổi lịch/phòng",
                    $"Buổi học đã được chuyển lịch do chặn phòng {room.Name}.",
                    now);
            }
            else
            {
                throw new BusinessException("Phương án xử lý buổi ảnh hưởng chỉ nhận CANCEL hoặc RESCHEDULE.");
            }
        }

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

        _closureRepository.Add(closure);
        if (notifications.Count > 0)
        {
            _closureRepository.AddNotifications(notifications);
        }

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Created room closure {ClosureId} for room {RoomId} affecting {Count} sessions",
            closure.Id, closure.RoomId, affectedSessions.Count);

        return RoomClosureDto.From(closure, room.Name);
    }

    public async Task CancelAsync(int id, CancellationToken ct = default)
    {
        RoomClosure? closure = await _closureRepository.GetByIdAsync(id, ct);
        if (closure == null)
        {
            throw new NotFoundException($"Không tìm thấy lịch chặn phòng với mã {id}.");
        }

        // UC25: cancelling a room closure does NOT restore previously cancelled sessions.
        closure.Status = ClosureStatuses.Cancelled;
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Cancelled room closure {ClosureId}", id);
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
}
