using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Catalog.Closures;

public class HolidayClosureService : IHolidayClosureService
{
    private readonly IHolidayClosureRepository _holidayRepository;
    private readonly IRoomClosureRepository _roomClosureRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<PreviewHolidayClosureConflictsRequest> _previewValidator;
    private readonly IValidator<CreateHolidayClosureRequest> _createValidator;
    private readonly ILogger<HolidayClosureService> _logger;

    public HolidayClosureService(
        IHolidayClosureRepository holidayRepository,
        IRoomClosureRepository roomClosureRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<PreviewHolidayClosureConflictsRequest> previewValidator,
        IValidator<CreateHolidayClosureRequest> createValidator,
        ILogger<HolidayClosureService> logger)
    {
        _holidayRepository = holidayRepository;
        _roomClosureRepository = roomClosureRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _previewValidator = previewValidator;
        _createValidator = createValidator;
        _logger = logger;
    }

    public async Task<IReadOnlyList<HolidayClosureDto>> GetByYearAsync(int? year, CancellationToken ct = default)
    {
        if (year.HasValue && (year.Value < 1 || year.Value > 9999))
        {
            throw new BusinessException("Năm tra cứu phải nằm trong khoảng từ 1 đến 9999.");
        }

        IReadOnlyList<HolidayClosure> holidays = await _holidayRepository.GetByYearAsync(year, ct);
        return holidays.Select(HolidayClosureDto.From).ToList();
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

        List<Session> affectedSessions = await _holidayRepository.GetAffectedScheduledSessionsAsync(
            startsAtUtc, endsAtUtc, ct);

        Dictionary<int, SessionClosureActionInput> actionsBySession = request.SessionActions
            .GroupBy(a => a.SessionId)
            .ToDictionary(g => g.Key, g => g.Last());

        IReadOnlyList<HolidayClosure> existingHolidays = await _holidayRepository.GetFromDateAsync(request.StartDate, ct);
        DateTime now = DateTime.UtcNow;
        var notifications = new List<Notification>();
        var plannedMoves = new List<(int RoomId, int CoachId, DateTime StartsAt, DateTime EndsAt)>();

        foreach (Session session in affectedSessions)
        {
            if (!actionsBySession.TryGetValue(session.Id, out SessionClosureActionInput? actionInput))
            {
                throw new BusinessException(
                    $"Buổi #{session.SeqNo} của lớp '{session.Class.Name}' trùng ngày nghỉ lễ và cần chọn phương án xử lý (CANCEL, RESCHEDULE hoặc PUSH_TO_END).");
            }

            string action = actionInput.Action.Trim().ToUpperInvariant();
            if (action == "CANCEL")
            {
                session.Status = SessionStatuses.Cancelled;
                session.CancelReason = $"Nghỉ lễ: {request.Name.Trim()}";
                session.IsEmergency = true;

                AddNotifications(
                    notifications,
                    session,
                    "SESSION_CANCELLED",
                    $"Buổi #{session.SeqNo} lớp {session.Class.Name} nghỉ lễ",
                    $"Buổi học bị hủy do ngày nghỉ lễ {request.Name.Trim()}.",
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

                DateOnly newDateVn = ScheduleTimeHelper.ToVietnamDate(newStart);
                bool fallsOnHoliday = (newDateVn >= request.StartDate && newDateVn <= request.EndDate) ||
                                      existingHolidays.Any(h => newDateVn >= h.StartDate && newDateVn <= h.EndDate);
                if (fallsOnHoliday)
                {
                    throw new BusinessException($"Ngày mới của buổi #{session.SeqNo} vẫn trùng ngày nghỉ lễ.");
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
                plannedMoves.Add((newRoomId, session.CoachId, newStart, newEnd));

                AddNotifications(
                    notifications,
                    session,
                    "SESSION_RESCHEDULED",
                    $"Buổi #{session.SeqNo} lớp {session.Class.Name} đã đổi lịch do nghỉ lễ",
                    $"Buổi học đã được dời lịch do ngày nghỉ lễ {request.Name.Trim()}.",
                    now);
            }
            else if (action == "PUSH_TO_END")
            {
                // Find the next valid class date after the class's current last date, skipping all holidays.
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
                    request.StartDate,
                    request.EndDate,
                    existingHolidays);

                DateTime newStart = ScheduleTimeHelper.ToUtcFromVietnamLocal(nextDate, cls.StartTime);
                DateTime newEnd = ScheduleTimeHelper.ToUtcFromVietnamLocal(nextDate, cls.EndTime);

                IReadOnlyList<RoomClosure> roomClosures = await _roomClosureRepository.GetActiveOverlappingAsync(
                    session.RoomId, newStart, newEnd, ct);
                if (roomClosures.Count > 0)
                {
                    throw new ConflictException(
                        $"Không thể dời buổi #{session.SeqNo} xuống cuối khóa ({nextDate:yyyy-MM-dd}) do phòng đang bị chặn.");
                }

                bool overlapsPlanned = plannedMoves.Any(m =>
                    (m.RoomId == session.RoomId || m.CoachId == session.CoachId) &&
                    newStart < m.EndsAt &&
                    newEnd > m.StartsAt);
                if (overlapsPlanned)
                {
                    throw new ConflictException(
                        $"Không thể dời buổi #{session.SeqNo} xuống cuối khóa ({nextDate:yyyy-MM-dd}) do trùng lịch với buổi khác cùng đợt.");
                }

                bool hasConflict = await _roomClosureRepository.HasSessionConflictAsync(
                    session.RoomId, session.CoachId, newStart, newEnd, excludeSessionId: session.Id, ct);
                if (hasConflict)
                {
                    throw new ConflictException(
                        $"Không thể dời buổi #{session.SeqNo} xuống cuối khóa ({nextDate:yyyy-MM-dd}) do trùng lịch phòng hoặc HLV.");
                }

                session.StartsAt = newStart;
                session.EndsAt = newEnd;
                plannedMoves.Add((session.RoomId, session.CoachId, newStart, newEnd));
                if (nextDate > cls.EndDate)
                {
                    cls.EndDate = nextDate;
                }

                AddNotifications(
                    notifications,
                    session,
                    "SESSION_RESCHEDULED",
                    $"Buổi #{session.SeqNo} lớp {cls.Name} được dời xuống cuối khóa",
                    $"Do ngày nghỉ lễ {request.Name.Trim()}, buổi học được dời sang ngày {nextDate:dd/MM/yyyy}.",
                    now);
            }
            else
            {
                throw new BusinessException("Phương án xử lý chỉ nhận CANCEL, RESCHEDULE hoặc PUSH_TO_END.");
            }
        }

        var holiday = new HolidayClosure
        {
            Name = request.Name.Trim(),
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            CreatedBy = _currentUser.UserId,
            CreatedAt = now
        };

        _holidayRepository.Add(holiday);
        if (notifications.Count > 0)
        {
            _holidayRepository.AddNotifications(notifications);
        }

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Created holiday closure {HolidayId} ({HolidayName}) affecting {Count} sessions",
            holiday.Id, holiday.Name, affectedSessions.Count);

        return HolidayClosureDto.From(holiday);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        HolidayClosure? holiday = await _holidayRepository.GetByIdAsync(id, ct);
        if (holiday == null)
        {
            throw new NotFoundException($"Không tìm thấy ngày nghỉ lễ với mã {id}.");
        }

        holiday.DeletedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Soft-deleted holiday closure {HolidayId}", id);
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

            if (date >= newHolidayStart && date <= newHolidayEnd)
            {
                continue;
            }

            if (existingHolidays.Any(h => date >= h.StartDate && date <= h.EndDate))
            {
                continue;
            }

            return date;
        }

        throw new BusinessException("Không tìm được ngày học bù hợp lệ trong vòng 365 ngày tới.");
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
}
