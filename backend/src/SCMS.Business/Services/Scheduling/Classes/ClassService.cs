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
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Scheduling.Classes;

public class ClassService : IClassService
{
    private readonly IClassRepository _classRepository;
    private readonly ICourseRepository _courseRepository;
    private readonly IRoomRepository _roomRepository;
    private readonly IRoomClosureRepository _roomClosureRepository;
    private readonly IHolidayClosureRepository _holidayRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<PreviewScheduleRequest> _previewValidator;
    private readonly IValidator<CreateClassRequest> _createValidator;
    private readonly IValidator<UpdateClassRequest> _updateValidator;
    private readonly ILogger<ClassService> _logger;

    public ClassService(
        IClassRepository classRepository,
        ICourseRepository courseRepository,
        IRoomRepository roomRepository,
        IRoomClosureRepository roomClosureRepository,
        IHolidayClosureRepository holidayRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<PreviewScheduleRequest> previewValidator,
        IValidator<CreateClassRequest> createValidator,
        IValidator<UpdateClassRequest> updateValidator,
        ILogger<ClassService> logger)
    {
        _classRepository = classRepository;
        _courseRepository = courseRepository;
        _roomRepository = roomRepository;
        _roomClosureRepository = roomClosureRepository;
        _holidayRepository = holidayRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _previewValidator = previewValidator;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _logger = logger;
    }

    public async Task<PagedResult<ClassListItemDto>> GetListAsync(
        int? sportId,
        int? courseId,
        int? coachId,
        string? status,
        string? search,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        var (items, totalCount) = await _classRepository.GetPagedAsync(
            sportId, courseId, coachId, status, search, safePage, safePageSize, ct);

        var dtos = items.Select(ClassListItemDto.From).ToList();
        return new PagedResult<ClassListItemDto>(dtos, safePage, safePageSize, totalCount);
    }

    public async Task<ClassDetailDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        Class? cls = await _classRepository.GetByIdDetailAsync(id, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {id}.");
        }

        // Receptionists are hidden from member health flags/injury notes (UC10/UC24).
        bool includeHealth = _currentUser.RoleCode != "RECEPTIONIST";
        return ClassDetailDto.From(cls, includeHealth);
    }

    public async Task<IReadOnlyList<EligibleRoomDto>> GetEligibleRoomsAsync(
        int courseId,
        short maxStudents,
        CancellationToken ct = default)
    {
        if (maxStudents < 1)
        {
            throw new BusinessException("Sĩ số tối đa phải lớn hơn hoặc bằng 1.");
        }

        Course? course = await _courseRepository.GetByIdAsync(courseId, ct);
        if (course == null)
        {
            throw new NotFoundException($"Không tìm thấy khóa học với mã {courseId}.");
        }

        IReadOnlyList<Room> rooms = await _classRepository.GetEligibleRoomsAsync(
            course.SportId, maxStudents, ct);

        return rooms.Select(EligibleRoomDto.From).ToList();
    }

    public async Task<PreviewScheduleResponse> PreviewScheduleAsync(
        PreviewScheduleRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_previewValidator, request, ct);

        Course? course = await _courseRepository.GetByIdAsync(request.CourseId, ct);
        if (course == null)
        {
            throw new NotFoundException($"Không tìm thấy khóa học với mã {request.CourseId}.");
        }

        List<short> distinctDays = request.DaysOfWeek.Distinct().OrderBy(d => d).ToList();
        IReadOnlyList<HolidayClosure> holidays = await _holidayRepository.GetFromDateAsync(request.StartDate, ct);

        List<ScheduleSlotDto> slots = GenerateSlots(
            request.StartDate,
            distinctDays,
            request.StartTime,
            request.EndTime,
            course.StandardSessions,
            holidays);

        DateTime windowStart = slots[0].StartsAt;
        DateTime windowEnd = slots[^1].EndsAt;

        IReadOnlyList<Session> occupied = await _classRepository.GetOccupiedSessionsInRangeAsync(
            request.RoomId, request.CoachId, windowStart, windowEnd, excludeClassId: null, ct);

        IReadOnlyList<RoomClosure> roomClosures = await _roomClosureRepository.GetActiveOverlappingAsync(
            request.RoomId, windowStart, windowEnd, ct);

        List<ScheduleConflictDto> conflicts = DetectConflicts(
            slots, request.RoomId, request.CoachId, occupied, roomClosures);

        return new PreviewScheduleResponse
        {
            EndDate = slots[^1].Date,
            Sessions = slots,
            Conflicts = conflicts
        };
    }

    public async Task<ClassDetailDto> CreateAsync(CreateClassRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        Course? course = await _courseRepository.GetByIdAsync(request.CourseId, ct);
        if (course == null)
        {
            throw new NotFoundException($"Không tìm thấy khóa học với mã {request.CourseId}.");
        }

        if (course.Status != CourseStatuses.Active)
        {
            throw new BusinessException("Không thể tạo lớp từ khóa học đã ngừng mở.");
        }

        User? coach = await _classRepository.GetActiveCoachAsync(request.CoachId, ct);
        if (coach == null)
        {
            throw new NotFoundException($"Không tìm thấy huấn luyện viên đang hoạt động với mã {request.CoachId}.");
        }

        Room? room = await _roomRepository.GetByIdDetailAsync(request.RoomId, ct);
        if (room == null)
        {
            throw new NotFoundException($"Không tìm thấy phòng với mã {request.RoomId}.");
        }

        if (room.Status != ActiveStatuses.Active)
        {
            throw new BusinessException("Không thể xếp lớp vào phòng đã ngừng sử dụng.");
        }

        // BR-15: room must support the course's sport.
        if (!room.Sports.Any(s => s.Id == course.SportId))
        {
            throw new BusinessException($"Phòng '{room.Name}' không phù hợp với môn học của khóa '{course.Name}'.");
        }

        // BR-14: class capacity cannot exceed room capacity.
        if (request.MaxStudents > room.Capacity)
        {
            throw new BusinessException(
                $"Sĩ số tối đa ({request.MaxStudents}) vượt quá sức chứa của phòng '{room.Name}' ({room.Capacity}).");
        }

        List<short> distinctDays = request.DaysOfWeek.Distinct().OrderBy(d => d).ToList();
        IReadOnlyList<HolidayClosure> holidays = await _holidayRepository.GetFromDateAsync(request.StartDate, ct);

        List<ScheduleSlotDto> slots = GenerateSlots(
            request.StartDate,
            distinctDays,
            request.StartTime,
            request.EndTime,
            course.StandardSessions,
            holidays);

        DateTime now = DateTime.UtcNow;
        var cls = new Class
        {
            CourseId = course.Id,
            Name = request.Name.Trim(),
            CoachId = coach.Id,
            RoomId = room.Id,
            Capacity = request.MaxStudents,
            Price = request.Price,
            StartDate = slots[0].Date,
            EndDate = slots[^1].Date,
            DaysOfWeek = distinctDays,
            StartTime = request.StartTime,
            EndTime = request.EndTime,
            Status = ClassStatuses.Draft,
            CreatedBy = _currentUser.UserId,
            CreatedAt = now,
            UpdatedAt = now
        };

        foreach (ScheduleSlotDto slot in slots)
        {
            cls.Sessions.Add(new Session
            {
                SeqNo = slot.SeqNo,
                StartsAt = slot.StartsAt,
                EndsAt = slot.EndsAt,
                RoomId = room.Id,
                CoachId = coach.Id,
                IsSubstitute = false,
                Status = SessionStatuses.Draft
            });
        }

        _classRepository.Add(cls);
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Created DRAFT class {ClassId} ({ClassName}) with {SessionCount} sessions",
            cls.Id, cls.Name, cls.Sessions.Count);

        Class? detail = await _classRepository.GetByIdDetailAsync(cls.Id, ct);
        return ClassDetailDto.From(detail ?? cls, includeHealthInfo: true);
    }

    public async Task<ClassDetailDto> UpdateAsync(int id, UpdateClassRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, ct);

        Class? cls = await _classRepository.GetByIdForUpdateAsync(id, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {id}.");
        }

        if (cls.Status == ClassStatuses.Finished || cls.Status == ClassStatuses.Cancelled)
        {
            throw new BusinessException("Không thể chỉnh sửa lớp đã kết thúc hoặc đã hủy.");
        }

        if (request.Name != null)
        {
            cls.Name = request.Name.Trim();
        }

        if (request.Price.HasValue && request.Price.Value != cls.Price)
        {
            if (cls.Status != ClassStatuses.Draft)
            {
                throw new BusinessException("Chỉ được thay đổi học phí khi lớp đang ở trạng thái Nháp (DRAFT).");
            }

            cls.Price = request.Price.Value;
        }

        if (request.MaxStudents.HasValue)
        {
            short newMax = request.MaxStudents.Value;
            if (newMax > cls.Room.Capacity)
            {
                throw new BusinessException(
                    $"Sĩ số tối đa ({newMax}) không được vượt sức chứa của phòng ({cls.Room.Capacity}).");
            }

            if (cls.Status != ClassStatuses.Draft && newMax < cls.Capacity)
            {
                throw new BusinessException(
                    $"Sau khi mở đăng ký, chỉ được tăng sĩ số tối đa (hiện tại: {cls.Capacity}).");
            }

            cls.Capacity = newMax;
        }

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Updated class {ClassId} ({ClassName})", cls.Id, cls.Name);

        Class? detail = await _classRepository.GetByIdDetailAsync(cls.Id, ct);
        return ClassDetailDto.From(detail ?? cls, includeHealthInfo: _currentUser.RoleCode != "RECEPTIONIST");
    }

    public async Task<ClassDetailDto> OpenAsync(int id, CancellationToken ct = default)
    {
        Class? cls = await _classRepository.GetByIdForUpdateAsync(id, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {id}.");
        }

        if (cls.Status != ClassStatuses.Draft)
        {
            throw new BusinessException("Chỉ có thể mở đăng ký từ trạng thái Nháp (DRAFT).");
        }

        List<Session> draftSessions = cls.Sessions
            .Where(s => s.Status == SessionStatuses.Draft)
            .OrderBy(s => s.SeqNo)
            .ToList();

        if (draftSessions.Count == 0)
        {
            throw new BusinessException("Lớp không có buổi học nào để mở đăng ký.");
        }

        DateTime windowStart = draftSessions[0].StartsAt;
        DateTime windowEnd = draftSessions[^1].EndsAt;

        IReadOnlyList<Session> occupied = await _classRepository.GetOccupiedSessionsInRangeAsync(
            cls.RoomId, cls.CoachId, windowStart, windowEnd, excludeClassId: cls.Id, ct);

        IReadOnlyList<RoomClosure> closures = await _roomClosureRepository.GetActiveOverlappingAsync(
            cls.RoomId, windowStart, windowEnd, ct);

        List<ScheduleSlotDto> slots = draftSessions
            .Select(s => new ScheduleSlotDto
            {
                SeqNo = s.SeqNo,
                Date = ScheduleTimeHelper.ToVietnamDate(s.StartsAt),
                StartsAt = s.StartsAt,
                EndsAt = s.EndsAt
            })
            .ToList();

        List<ScheduleConflictDto> conflicts = DetectConflicts(
            slots, cls.RoomId, cls.CoachId, occupied, closures);

        if (conflicts.Count > 0)
        {
            string summary = string.Join("; ", conflicts.Take(3).Select(c => $"Buổi #{c.SeqNo}: {c.Detail}"));
            throw new ConflictException($"Không thể mở lớp do xung đột lịch: {summary}.");
        }

        cls.Status = ClassStatuses.Open;
        foreach (Session session in draftSessions)
        {
            session.Status = SessionStatuses.Scheduled;
        }

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Opened class {ClassId} ({ClassName}), activated {Count} sessions", cls.Id, cls.Name, draftSessions.Count);

        Class? detail = await _classRepository.GetByIdDetailAsync(cls.Id, ct);
        return ClassDetailDto.From(detail ?? cls, includeHealthInfo: true);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        Class? cls = await _classRepository.GetByIdForUpdateAsync(id, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {id}.");
        }

        if (cls.Status != ClassStatuses.Draft)
        {
            throw new BusinessException("Chỉ được xóa mềm lớp đang ở trạng thái Nháp (DRAFT).");
        }

        cls.DeletedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Soft-deleted DRAFT class {ClassId}", id);
    }

    public static List<ScheduleSlotDto> GenerateSlots(
        DateOnly startDate,
        IReadOnlyCollection<short> daysOfWeek,
        TimeOnly startTime,
        TimeOnly endTime,
        short standardSessions,
        IReadOnlyList<HolidayClosure> holidays)
    {
        HashSet<short> allowedDays = daysOfWeek.ToHashSet();
        var slots = new List<ScheduleSlotDto>(standardSessions);
        DateOnly current = startDate;
        short seq = 1;

        for (int guard = 0; guard < 1500 && seq <= standardSessions; guard++)
        {
            short isoDay = ScheduleTimeHelper.ToIsoDayOfWeek(current);
            bool isHoliday = holidays.Any(h => current >= h.StartDate && current <= h.EndDate);

            if (allowedDays.Contains(isoDay) && !isHoliday)
            {
                slots.Add(new ScheduleSlotDto
                {
                    SeqNo = seq,
                    Date = current,
                    StartsAt = ScheduleTimeHelper.ToUtcFromVietnamLocal(current, startTime),
                    EndsAt = ScheduleTimeHelper.ToUtcFromVietnamLocal(current, endTime)
                });
                seq++;
            }

            current = current.AddDays(1);
        }

        if (slots.Count < standardSessions)
        {
            throw new BusinessException("Không thể sinh đủ số buổi chuẩn theo quy tắc lặp đã chọn.");
        }

        return slots;
    }

    private static List<ScheduleConflictDto> DetectConflicts(
        IReadOnlyList<ScheduleSlotDto> slots,
        int roomId,
        int coachId,
        IReadOnlyList<Session> occupied,
        IReadOnlyList<RoomClosure> closures)
    {
        var conflicts = new List<ScheduleConflictDto>();

        foreach (ScheduleSlotDto slot in slots)
        {
            foreach (RoomClosure closure in closures)
            {
                if (slot.StartsAt < closure.EndsAt && slot.EndsAt > closure.StartsAt)
                {
                    conflicts.Add(new ScheduleConflictDto
                    {
                        SeqNo = slot.SeqNo,
                        StartsAt = slot.StartsAt,
                        EndsAt = slot.EndsAt,
                        ConflictType = "ROOM_CLOSURE",
                        Detail = $"Trùng lịch chặn phòng ({closure.ClosureType})."
                    });
                }
            }

            foreach (Session existing in occupied)
            {
                if (slot.StartsAt >= existing.EndsAt || slot.EndsAt <= existing.StartsAt)
                {
                    continue;
                }

                if (existing.RoomId == roomId)
                {
                    conflicts.Add(new ScheduleConflictDto
                    {
                        SeqNo = slot.SeqNo,
                        StartsAt = slot.StartsAt,
                        EndsAt = slot.EndsAt,
                        ConflictType = "ROOM_CONFLICT",
                        Detail = $"Trùng phòng với lớp '{existing.Class?.Name}'."
                    });
                }

                if (existing.CoachId == coachId)
                {
                    conflicts.Add(new ScheduleConflictDto
                    {
                        SeqNo = slot.SeqNo,
                        StartsAt = slot.StartsAt,
                        EndsAt = slot.EndsAt,
                        ConflictType = "COACH_CONFLICT",
                        Detail = $"Trùng lịch HLV với lớp '{existing.Class?.Name}'."
                    });
                }
            }
        }

        return conflicts;
    }
}
