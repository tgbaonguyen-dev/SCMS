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
    private readonly IValidator<ChangeClassCoachRequest> _changeCoachValidator;
    private readonly IValidator<CancelClassRequest> _cancelClassValidator;
    private readonly ILogger<ClassService> _logger;
    private readonly IPermissionChecker _permissionChecker;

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
        IValidator<ChangeClassCoachRequest> changeCoachValidator,
        IValidator<CancelClassRequest> cancelClassValidator,
        ILogger<ClassService> logger,
        IPermissionChecker? permissionChecker = null)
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
        _changeCoachValidator = changeCoachValidator;
        _cancelClassValidator = cancelClassValidator;
        _logger = logger;
        _permissionChecker = permissionChecker ?? AllowAllPermissionChecker.Instance;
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

        // UC34: coaches only see classes they own or substitute in (ignore any other coachId filter).
        int? effectiveCoachId = _currentUser.RoleCode == RoleCodes.Coach
            ? _currentUser.UserId
            : coachId;

        var (items, totalCount) = await _classRepository.GetPagedAsync(
            sportId, courseId, effectiveCoachId, status, search, safePage, safePageSize, ct);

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

        bool isManager = _currentUser.RoleCode == RoleCodes.Manager;
        bool isClassCoach = _currentUser.RoleCode == RoleCodes.Coach && cls.CoachId == _currentUser.UserId;

        if (_currentUser.RoleCode == RoleCodes.Receptionist &&
            !await _permissionChecker.HasPermissionAsync("class.roster_all", ct))
        {
            throw new ForbiddenException("Bạn không có quyền xem danh sách học viên mọi lớp.");
        }

        // UC34: a coach may only open classes they own or where they substitute at least one session.
        // Managers and receptionists (class.roster_all) keep access to every class.
        if (_currentUser.RoleCode == RoleCodes.Coach && !isClassCoach)
        {
            bool isSubstituteCoach = cls.Sessions.Any(s =>
                s.CoachId == _currentUser.UserId && s.Status != SessionStatuses.Cancelled);
            if (!isSubstituteCoach)
            {
                throw new ForbiddenException("Bạn không có quyền xem lớp này");
            }
        }

        // Managers and the assigned Coach see member health flags/injury notes (UC10/UC24).
        // A substitute coach sees them too on the Vietnam day they teach a non-cancelled session,
        // matching the member card rule in TrainingCoreService.GetClassMemberProfileAsync.
        bool isSubstituteToday = false;
        if (_currentUser.RoleCode == RoleCodes.Coach && !isClassCoach)
        {
            DateOnly todayVn = ScheduleTimeHelper.TodayVietnam();
            isSubstituteToday = cls.Sessions.Any(s =>
                s.CoachId == _currentUser.UserId
                && s.Status != SessionStatuses.Cancelled
                && ScheduleTimeHelper.ToVietnamDate(s.StartsAt) == todayVn);
        }

        bool includeMemberSensitive = isManager || isClassCoach || isSubstituteToday;
        bool includeHealthFlag = isManager || (includeMemberSensitive && await _permissionChecker.HasPermissionAsync("health.view", ct));
        bool includeInjuryNote = isManager || (includeMemberSensitive && await _permissionChecker.HasPermissionAsync("injury.view", ct));
        return ClassDetailDto.From(cls, includeMemberSensitive, includeHealthFlag, includeInjuryNote);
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

        Room? room = await _roomRepository.GetByIdDetailAsync(request.RoomId, ct);
        if (room == null)
        {
            throw new NotFoundException($"Không tìm thấy phòng với mã {request.RoomId}.");
        }

        if (room.Status != ActiveStatuses.Active)
        {
            throw new BusinessException("Không thể xếp lớp vào phòng đã ngừng sử dụng.");
        }

        if (!room.Sports.Any(s => s.Id == course.SportId))
        {
            throw new BusinessException($"Phòng '{room.Name}' không phù hợp với môn học của khóa '{course.Name}'.");
        }

        List<short> distinctDays = request.DaysOfWeek.Distinct().OrderBy(d => d).ToList();
        string? openingHoursJson = await _classRepository.GetSettingStringAsync("center.opening_hours", ct);
        string? openingError = OpeningHoursHelper.ValidateDays(openingHoursJson, distinctDays, request.StartTime, request.EndTime);
        if (openingError != null)
        {
            throw new BusinessException(openingError);
        }

        IReadOnlyList<HolidayClosure> holidays = await _holidayRepository.GetFromDateAsync(request.StartDate, ct);

        List<ScheduleSlotDto> slots = GenerateSlots(
            request.StartDate,
            distinctDays,
            request.StartTime,
            request.EndTime,
            course.StandardSessions,
            holidays);

        List<DateOnly> skippedHolidays = FindSkippedHolidays(request.StartDate, slots[^1].Date, distinctDays, holidays);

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
            Conflicts = conflicts,
            SkippedHolidays = skippedHolidays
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
        string? openingHoursJson = await _classRepository.GetSettingStringAsync("center.opening_hours", ct);
        string? openingError = OpeningHoursHelper.ValidateDays(openingHoursJson, distinctDays, request.StartTime, request.EndTime);
        if (openingError != null)
        {
            throw new BusinessException(openingError);
        }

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

        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            IReadOnlyList<Session> occupied = await _classRepository.GetOccupiedSessionsInRangeAsync(
                room.Id, coach.Id, slots[0].StartsAt, slots[^1].EndsAt, excludeClassId: null, innerCt);
            IReadOnlyList<RoomClosure> roomClosures = await _roomClosureRepository.GetActiveOverlappingAsync(
                room.Id, slots[0].StartsAt, slots[^1].EndsAt, innerCt);
            List<ScheduleConflictDto> conflicts = DetectConflicts(slots, room.Id, coach.Id, occupied, roomClosures);
            if (conflicts.Count > 0)
            {
                string summary = string.Join("; ", conflicts.Take(3).Select(c => $"Buổi #{c.SeqNo}: {c.Detail}"));
                throw new ConflictException($"Không thể tạo lớp do xung đột lịch: {summary}.");
            }

            _classRepository.Add(cls);
            await _unitOfWork.SaveChangesAsync(innerCt);

            _classRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "CLASS_CREATED",
                EntityType = "CLASS",
                EntityId = cls.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(cls.Name),
                NewValues = JsonSerializer.Serialize(new
                {
                    name = cls.Name,
                    courseId = cls.CourseId,
                    coachId = cls.CoachId,
                    roomId = cls.RoomId,
                    capacity = cls.Capacity,
                    price = cls.Price,
                    sessionCount = cls.Sessions.Count
                }, ScmsJsonOptions.Default),
                CreatedAt = now
            });

            await _unitOfWork.SaveChangesAsync(innerCt);
        }, ct);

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

        if (cls.Status != ClassStatuses.Draft && cls.Status != ClassStatuses.Open)
        {
            throw new BusinessException("Không thể chỉnh sửa lớp đang diễn ra, đã kết thúc hoặc đã hủy.");
        }

        bool hasScheduleChange = request.RoomId.HasValue ||
            request.CoachId.HasValue ||
            request.StartDate.HasValue ||
            request.DaysOfWeek != null ||
            request.StartTime.HasValue ||
            request.EndTime.HasValue;

        if (cls.Status == ClassStatuses.Open)
        {
            if (request.Name != null && !string.Equals(request.Name.Trim(), cls.Name, StringComparison.Ordinal))
            {
                throw new BusinessException("Chỉ được đổi tên lớp khi lớp đang ở trạng thái Nháp (DRAFT).");
            }

            if (hasScheduleChange)
            {
                throw new BusinessException("Chỉ được đổi phòng, HLV hoặc lịch học khi lớp đang ở trạng thái Nháp (DRAFT).");
            }
        }

        var oldValues = new { name = cls.Name, price = cls.Price, capacity = cls.Capacity, roomId = cls.RoomId, coachId = cls.CoachId };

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

        short targetCapacity = request.MaxStudents ?? cls.Capacity;
        int targetRoomId = request.RoomId ?? cls.RoomId;
        int targetCoachId = request.CoachId ?? cls.CoachId;

        if (cls.Status == ClassStatuses.Draft && hasScheduleChange)
        {
            Room? targetRoom = await _roomRepository.GetByIdDetailAsync(targetRoomId, ct);
            if (targetRoom == null)
            {
                throw new NotFoundException($"Không tìm thấy phòng với mã {targetRoomId}.");
            }

            if (targetRoom.Status != ActiveStatuses.Active)
            {
                throw new BusinessException("Không thể xếp lớp vào phòng đã ngừng sử dụng.");
            }

            if (cls.Course != null && !targetRoom.Sports.Any(s => s.Id == cls.Course.SportId))
            {
                throw new BusinessException($"Phòng '{targetRoom.Name}' không phù hợp với môn học của khóa '{cls.Course.Name}'.");
            }

            if (targetCapacity > targetRoom.Capacity)
            {
                throw new BusinessException(
                    $"Sĩ số tối đa ({targetCapacity}) không được vượt sức chứa của phòng '{targetRoom.Name}' ({targetRoom.Capacity}).");
            }

            User? targetCoach = await _classRepository.GetActiveCoachAsync(targetCoachId, ct);
            if (targetCoach == null)
            {
                throw new NotFoundException($"Không tìm thấy huấn luyện viên đang hoạt động với mã {targetCoachId}.");
            }

            DateOnly newStartDate = request.StartDate ?? cls.StartDate;
            if (newStartDate <= ScheduleTimeHelper.TodayVietnam())
            {
                throw new BusinessException("Ngày khai giảng phải sau ngày hôm nay.");
            }

            List<short> newDays = (request.DaysOfWeek ?? cls.DaysOfWeek).Distinct().OrderBy(d => d).ToList();
            TimeOnly newStartTime = request.StartTime ?? cls.StartTime;
            TimeOnly newEndTime = request.EndTime ?? cls.EndTime;
            double durationMinutes = (newEndTime - newStartTime).TotalMinutes;
            if (durationMinutes < 30 || durationMinutes > 240)
            {
                throw new BusinessException("Thời lượng buổi học phải từ 30 đến 240 phút.");
            }

            string? openingHoursJson = await _classRepository.GetSettingStringAsync("center.opening_hours", ct);
            string? openingError = OpeningHoursHelper.ValidateDays(openingHoursJson, newDays, newStartTime, newEndTime);
            if (openingError != null)
            {
                throw new BusinessException(openingError);
            }

            short standardSessions = cls.Course?.StandardSessions ?? (short)cls.Sessions.Count;
            IReadOnlyList<HolidayClosure> holidays = await _holidayRepository.GetFromDateAsync(newStartDate, ct);
            List<ScheduleSlotDto> newSlots = GenerateSlots(
                newStartDate, newDays, newStartTime, newEndTime, standardSessions, holidays);

            IReadOnlyList<Session> occupied = await _classRepository.GetOccupiedSessionsInRangeAsync(
                targetRoom.Id, targetCoach.Id, newSlots[0].StartsAt, newSlots[^1].EndsAt, excludeClassId: cls.Id, ct);
            IReadOnlyList<RoomClosure> roomClosures = await _roomClosureRepository.GetActiveOverlappingAsync(
                targetRoom.Id, newSlots[0].StartsAt, newSlots[^1].EndsAt, ct);
            List<ScheduleConflictDto> conflicts = DetectConflicts(newSlots, targetRoom.Id, targetCoach.Id, occupied, roomClosures);
            if (conflicts.Count > 0)
            {
                string summary = string.Join("; ", conflicts.Take(3).Select(c => $"Buổi #{c.SeqNo}: {c.Detail}"));
                throw new ConflictException($"Không thể cập nhật lịch lớp do xung đột: {summary}.");
            }

            cls.RoomId = targetRoom.Id;
            cls.CoachId = targetCoach.Id;
            cls.StartDate = newSlots[0].Date;
            cls.EndDate = newSlots[^1].Date;
            cls.DaysOfWeek = newDays;
            cls.StartTime = newStartTime;
            cls.EndTime = newEndTime;
            cls.Capacity = targetCapacity;

            cls.Sessions.Clear();
            foreach (ScheduleSlotDto slot in newSlots)
            {
                cls.Sessions.Add(new Session
                {
                    SeqNo = slot.SeqNo,
                    StartsAt = slot.StartsAt,
                    EndsAt = slot.EndsAt,
                    RoomId = targetRoom.Id,
                    CoachId = targetCoach.Id,
                    IsSubstitute = false,
                    Status = SessionStatuses.Draft
                });
            }
        }
        else if (request.MaxStudents.HasValue)
        {
            short newMax = request.MaxStudents.Value;
            if (newMax > cls.Room.Capacity)
            {
                throw new BusinessException(
                    $"Sĩ số tối đa ({newMax}) không được vượt sức chứa của phòng ({cls.Room.Capacity}).");
            }

            // BR-14: also verify rooms of any rescheduled non-cancelled sessions can hold newMax students.
            Session? tightSession = cls.Sessions
                .Where(s => s.Status != SessionStatuses.Cancelled && s.Room != null && newMax > s.Room.Capacity)
                .OrderBy(s => s.SeqNo)
                .FirstOrDefault();
            if (tightSession != null)
            {
                throw new BusinessException(
                    $"Sĩ số tối đa ({newMax}) vượt sức chứa phòng '{tightSession.Room.Name}' ({tightSession.Room.Capacity}) của buổi #{tightSession.SeqNo}.");
            }

            if (cls.Status != ClassStatuses.Draft && newMax < cls.Capacity)
            {
                throw new BusinessException(
                    $"Sau khi mở đăng ký, chỉ được tăng sĩ số tối đa (hiện tại: {cls.Capacity}).");
            }

            cls.Capacity = newMax;
        }

        _classRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "CLASS_UPDATED",
            EntityType = "CLASS",
            EntityId = cls.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(cls.Name),
            OldValues = JsonSerializer.Serialize(oldValues, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { name = cls.Name, price = cls.Price, capacity = cls.Capacity }, ScmsJsonOptions.Default),
            CreatedAt = DateTime.UtcNow
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Updated class {ClassId} ({ClassName})", cls.Id, cls.Name);

        Class? detail = await _classRepository.GetByIdDetailAsync(cls.Id, ct);
        return ClassDetailDto.From(detail ?? cls, includeHealthInfo: _currentUser.RoleCode != RoleCodes.Receptionist);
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

        if (cls.Course != null && (cls.Course.DeletedAt != null || cls.Course.Status != CourseStatuses.Active))
        {
            throw new BusinessException("Khóa học của lớp này không còn ở trạng thái hoạt động.");
        }

        Room? currentRoom = await _roomRepository.GetByIdDetailAsync(cls.RoomId, ct);
        if (currentRoom == null || currentRoom.Status != ActiveStatuses.Active)
        {
            throw new BusinessException("Phòng học của lớp này không còn ở trạng thái hoạt động.");
        }

        // BR-15: re-verify room still supports the course's sport before opening.
        if (cls.Course != null && !currentRoom.Sports.Any(s => s.Id == cls.Course.SportId))
        {
            throw new BusinessException($"Phòng '{currentRoom.Name}' không còn phù hợp với môn học của khóa '{cls.Course.Name}'.");
        }

        // BR-14: re-verify class capacity still fits room capacity.
        if (cls.Capacity > currentRoom.Capacity)
        {
            throw new BusinessException($"Sĩ số lớp ({cls.Capacity}) vượt quá sức chứa hiện tại của phòng '{currentRoom.Name}' ({currentRoom.Capacity}).");
        }

        if (cls.Coach != null && cls.Coach.Status != ActiveStatuses.Active)
        {
            throw new BusinessException("Huấn luyện viên của lớp này không còn ở trạng thái hoạt động.");
        }

        string? openingHoursJson = await _classRepository.GetSettingStringAsync("center.opening_hours", ct);
        string? openingError = OpeningHoursHelper.ValidateDays(openingHoursJson, cls.DaysOfWeek, cls.StartTime, cls.EndTime);
        if (openingError != null)
        {
            throw new BusinessException(openingError);
        }

        DateTime now = DateTime.UtcNow;
        if (draftSessions[0].StartsAt <= now)
        {
            throw new BusinessException("Buổi học đầu tiên của lớp đã qua thời điểm hiện tại. Vui lòng cập nhật lại lịch trước khi mở lớp.");
        }

        DateTime windowStart = draftSessions[0].StartsAt;
        DateTime windowEnd = draftSessions[^1].EndsAt;
        DateOnly firstDateVn = ScheduleTimeHelper.ToVietnamDate(windowStart);

        IReadOnlyList<HolidayClosure> holidays = await _holidayRepository.GetFromDateAsync(firstDateVn, ct);
        foreach (Session draft in draftSessions)
        {
            DateOnly sessionDateVn = ScheduleTimeHelper.ToVietnamDate(draft.StartsAt);
            HolidayClosure? overlappingHoliday = holidays.FirstOrDefault(h =>
                sessionDateVn >= h.StartDate && sessionDateVn <= h.EndDate);
            if (overlappingHoliday != null)
            {
                throw new ConflictException(
                    $"Không thể mở lớp vì buổi #{draft.SeqNo} ({sessionDateVn:dd/MM/yyyy}) trùng ngày nghỉ lễ '{overlappingHoliday.Name}'.");
            }
        }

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

        _classRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "CLASS_OPENED",
            EntityType = "CLASS",
            EntityId = cls.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(cls.Name),
            OldValues = JsonSerializer.Serialize(new { status = ClassStatuses.Draft }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { status = ClassStatuses.Open, sessionCount = draftSessions.Count }, ScmsJsonOptions.Default),
            CreatedAt = DateTime.UtcNow
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Opened class {ClassId} ({ClassName}), activated {Count} sessions", cls.Id, cls.Name, draftSessions.Count);

        Class? detail = await _classRepository.GetByIdDetailAsync(cls.Id, ct);
        return ClassDetailDto.From(detail ?? cls, includeHealthInfo: true);
    }

    public async Task<ClassDetailDto> ChangeCoachAsync(
        int id,
        ChangeClassCoachRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_changeCoachValidator, request, ct);

        Class? cls = await _classRepository.GetByIdForUpdateAsync(id, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {id}.");
        }

        if (cls.Status == ClassStatuses.Finished || cls.Status == ClassStatuses.Cancelled)
        {
            throw new BusinessException("Không thể đổi huấn luyện viên cho lớp đã kết thúc hoặc đã hủy.");
        }

        if (request.NewCoachId == cls.CoachId)
        {
            throw new BusinessException("HLV mới trùng với HLV đang phụ trách lớp này.");
        }

        User? newCoach = await _classRepository.GetActiveCoachAsync(request.NewCoachId, ct);
        if (newCoach == null)
        {
            throw new NotFoundException($"Không tìm thấy huấn luyện viên đang hoạt động với mã {request.NewCoachId}.");
        }

        DateTime now = DateTime.UtcNow;
        List<Session> futureSessions = cls.Sessions
            .Where(s =>
                (s.Status == SessionStatuses.Scheduled || s.Status == SessionStatuses.Draft) &&
                s.StartsAt > now &&
                !s.IsSubstitute)
            .OrderBy(s => s.StartsAt)
            .ToList();

        if (futureSessions.Count > 0)
        {
            IReadOnlyList<Session> busy = await _classRepository.GetOccupiedSessionsInRangeAsync(
                roomId: null,
                coachId: newCoach.Id,
                futureSessions[0].StartsAt,
                futureSessions[^1].EndsAt,
                excludeClassId: cls.Id,
                ct);

            foreach (Session future in futureSessions)
            {
                if (busy.Any(b => future.StartsAt < b.EndsAt && future.EndsAt > b.StartsAt))
                {
                    throw new ConflictException(
                        $"HLV '{newCoach.FullName}' bị trùng lịch ở buổi #{future.SeqNo} ({ScheduleTimeHelper.FormatVietnamDateTime(future.StartsAt)}).");
                }
            }
        }

        int oldCoachId = cls.CoachId;
        cls.CoachId = newCoach.Id;
        foreach (Session future in futureSessions)
        {
            future.CoachId = newCoach.Id;
        }

        HashSet<int> enrolledMemberIds = cls.Enrollments
            .Where(e => e.Status == EnrollmentStatuses.Enrolled)
            .Select(e => e.MemberId)
            .ToHashSet();

        var recipients = enrolledMemberIds
            .Append(oldCoachId)
            .Append(newCoach.Id)
            .Distinct();

        _classRepository.AddNotifications(recipients.Select(uid => new Notification
        {
            UserId = uid,
            EventType = "CLASS_COACH_CHANGED",
            Title = $"Lớp {cls.Name} thay đổi huấn luyện viên",
            Content = $"HLV mới: {newCoach.FullName}. Lý do: {request.Reason.Trim()}",
            Link = enrolledMemberIds.Contains(uid) ? $"/member/my-classes/{cls.Id}" : "/coach/sessions",
            CreatedAt = now
        }));

        _classRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "CLASS_COACH_CHANGED",
            EntityType = "CLASS",
            EntityId = cls.Id.ToString(CultureInfo.InvariantCulture),
            OldValues = JsonSerializer.Serialize(new { coachId = oldCoachId }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { coachId = newCoach.Id, updatedSessions = futureSessions.Count }, ScmsJsonOptions.Default),
            Reason = request.Reason.Trim(),
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Changed coach of class {ClassId} from {OldCoachId} to {NewCoachId}", id, oldCoachId, newCoach.Id);

        Class? detail = await _classRepository.GetByIdDetailAsync(cls.Id, ct);
        return ClassDetailDto.From(detail ?? cls, includeHealthInfo: true);
    }

    public async Task<ClassDetailDto> CancelAsync(
        int id,
        CancelClassRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_cancelClassValidator, request, ct);

        Class? cls = await _classRepository.GetByIdForUpdateAsync(id, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {id}.");
        }

        // UC32 / BR-6: once a class has started (ONGOING or first session started), it cannot be cancelled as a whole.
        if (cls.Status != ClassStatuses.Open)
        {
            throw new BusinessException("Chỉ có thể hủy lớp đang ở trạng thái Mở đăng ký (chưa khai giảng).");
        }

        DateTime now = DateTime.UtcNow;
        int minHours = await _classRepository.GetSettingIntAsync("policy.cancel_class_min_hours", 48, ct);
        DateTime? firstSessionStart = cls.Sessions
            .Where(s => s.Status != SessionStatuses.Cancelled)
            .OrderBy(s => s.StartsAt)
            .Select(s => (DateTime?)s.StartsAt)
            .FirstOrDefault();

        if (firstSessionStart.HasValue && firstSessionStart.Value <= now)
        {
            throw new BusinessException("Lớp học đã bắt đầu buổi đầu tiên, không thể hủy cả lớp.");
        }

        if (!request.IsEmergency && firstSessionStart.HasValue && firstSessionStart.Value < now.AddHours(minHours))
        {
            throw new BusinessException(
                $"Chỉ được hủy lớp trước buổi đầu ít nhất {minHours} giờ (hoặc bật chế độ khẩn cấp).");
        }

        int choiceDays = await _classRepository.GetSettingIntAsync("class.cancel_choice_deadline_days", 7, ct);
        string previousStatus = cls.Status;

        cls.Status = ClassStatuses.Cancelled;
        cls.CancelReason = request.Reason.Trim();
        cls.IsEmergency = request.IsEmergency;
        cls.CancelledAt = now;

        var affectedCoachIds = new HashSet<int> { cls.CoachId };
        foreach (Session session in cls.Sessions)
        {
            if (session.Status == SessionStatuses.Scheduled || session.Status == SessionStatuses.Draft)
            {
                affectedCoachIds.Add(session.CoachId);
                session.Status = SessionStatuses.Cancelled;
                session.CancelReason = cls.CancelReason;
                session.IsEmergency = request.IsEmergency;
            }
        }

        var notifications = new List<Notification>();
        var awaitingChoiceByMember = new Dictionary<int, int>();
        var cancelledFreeMemberIds = new HashSet<int>();
        var cancelledPendingMemberIds = new HashSet<int>();
        int cancelledOrdersCount = 0;

        // BR-6: paid enrollments move to AWAITING_CHOICE with a 7-day window to pick REFUND or TRANSFER.
        // Free classes (Price == 0) cancel directly without refund/transfer choice.
        foreach (Enrollment enrollment in cls.Enrollments)
        {
            if (enrollment.Status == EnrollmentStatuses.Enrolled)
            {
                if (cls.Price == 0)
                {
                    enrollment.Status = EnrollmentStatuses.Cancelled;
                    enrollment.CancelledAt = now;
                    cancelledFreeMemberIds.Add(enrollment.MemberId);
                }
                else
                {
                    enrollment.Status = EnrollmentStatuses.AwaitingChoice;
                    enrollment.ChoiceDeadline = now.AddDays(choiceDays);
                    awaitingChoiceByMember[enrollment.MemberId] = enrollment.Id;
                }
            }
            else if (enrollment.Status == EnrollmentStatuses.PendingPayment)
            {
                enrollment.Status = EnrollmentStatuses.Cancelled;
                enrollment.CancelledAt = now;
                cancelledPendingMemberIds.Add(enrollment.MemberId);

                foreach (Order order in enrollment.OrderEnrollments.Where(o => o.Status == OrderStatuses.Pending))
                {
                    order.Status = OrderStatuses.Cancelled;
                    cancelledOrdersCount++;
                }
            }
        }

        foreach (int coachUserId in affectedCoachIds)
        {
            notifications.Add(new Notification
            {
                UserId = coachUserId,
                EventType = "CLASS_CANCELLED",
                Title = $"Lớp {cls.Name} đã bị hủy",
                Content = $"Lý do: {cls.CancelReason}.",
                Link = "/coach/sessions",
                CreatedAt = now
            });
        }

        foreach ((int memberId, int enrollmentId) in awaitingChoiceByMember)
        {
            if (affectedCoachIds.Contains(memberId))
            {
                continue;
            }

            notifications.Add(new Notification
            {
                UserId = memberId,
                EventType = "CLASS_CANCELLED",
                Title = $"Lớp {cls.Name} đã bị hủy",
                Content = $"Lý do: {cls.CancelReason}. Vui lòng chọn chuyển lớp hoặc hoàn tiền trong {choiceDays} ngày.",
                Link = $"/member/enrollments/{enrollmentId}/resolve",
                CreatedAt = now
            });
        }

        foreach (int memberId in cancelledFreeMemberIds)
        {
            if (affectedCoachIds.Contains(memberId) || awaitingChoiceByMember.ContainsKey(memberId))
            {
                continue;
            }

            notifications.Add(new Notification
            {
                UserId = memberId,
                EventType = "CLASS_CANCELLED",
                Title = $"Lớp {cls.Name} đã bị hủy",
                Content = $"Lý do: {cls.CancelReason}. Đăng ký lớp miễn phí của bạn đã được hủy.",
                Link = "/member/schedule",
                CreatedAt = now
            });
        }

        foreach (int memberId in cancelledPendingMemberIds)
        {
            if (affectedCoachIds.Contains(memberId) || awaitingChoiceByMember.ContainsKey(memberId) || cancelledFreeMemberIds.Contains(memberId))
            {
                continue;
            }

            notifications.Add(new Notification
            {
                UserId = memberId,
                EventType = "CLASS_CANCELLED",
                Title = $"Lớp {cls.Name} đã bị hủy",
                Content = $"Lý do: {cls.CancelReason}. Đơn đăng ký chờ thanh toán của bạn đã tự động hủy.",
                Link = "/member/schedule",
                CreatedAt = now
            });
        }

        _classRepository.AddNotifications(notifications);
        _classRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "CLASS_CANCELLED",
            EntityType = "CLASS",
            EntityId = cls.Id.ToString(CultureInfo.InvariantCulture),
            OldValues = JsonSerializer.Serialize(new { status = previousStatus }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new
            {
                status = cls.Status,
                isEmergency = cls.IsEmergency,
                awaitingChoiceCount = awaitingChoiceByMember.Count,
                cancelledPendingOrders = cancelledOrdersCount
            }, ScmsJsonOptions.Default),
            Reason = cls.CancelReason,
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Cancelled class {ClassId} ({ClassName})", cls.Id, cls.Name);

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

        DateTime now = DateTime.UtcNow;
        cls.DeletedAt = now;
        _classRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "CLASS_DELETED",
            EntityType = "CLASS",
            EntityId = cls.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(cls.Name),
            OldValues = JsonSerializer.Serialize(new { name = cls.Name, status = cls.Status }, ScmsJsonOptions.Default),
            CreatedAt = now
        });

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

    private static List<DateOnly> FindSkippedHolidays(
        DateOnly startDate,
        DateOnly endDate,
        IReadOnlyCollection<short> daysOfWeek,
        IReadOnlyList<HolidayClosure> holidays)
    {
        HashSet<short> allowedDays = daysOfWeek.ToHashSet();
        var skipped = new List<DateOnly>();
        for (DateOnly d = startDate; d <= endDate; d = d.AddDays(1))
        {
            short isoDay = ScheduleTimeHelper.ToIsoDayOfWeek(d);
            if (allowedDays.Contains(isoDay) && holidays.Any(h => d >= h.StartDate && d <= h.EndDate))
            {
                skipped.Add(d);
            }
        }

        return skipped;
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
                    string closureLabel = closure.ClosureType switch
                    {
                        "MAINTENANCE" => "Bảo trì",
                        "EVENT" => "Sự kiện",
                        _ => "Đóng phòng"
                    };

                    conflicts.Add(new ScheduleConflictDto
                    {
                        SeqNo = slot.SeqNo,
                        StartsAt = slot.StartsAt,
                        EndsAt = slot.EndsAt,
                        ConflictType = "ROOM_CLOSURE",
                        Detail = $"Trùng lịch chặn phòng ({closureLabel})."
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
