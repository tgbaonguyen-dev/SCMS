using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;
namespace SCMS.Business.Services.Catalog.Courses;

public class CourseService : ICourseService
{
    private readonly ICourseRepository _courseRepository;
    private readonly ISportRepository _sportRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IValidator<CreateCourseRequest> _createValidator;
    private readonly IValidator<UpdateCourseRequest> _updateValidator;
    private readonly ILogger<CourseService> _logger;

    public CourseService(
        ICourseRepository courseRepository,
        ISportRepository sportRepository,
        IUnitOfWork unitOfWork,
        IValidator<CreateCourseRequest> createValidator,
        IValidator<UpdateCourseRequest> updateValidator,
        ILogger<CourseService> logger)
    {
        _courseRepository = courseRepository;
        _sportRepository = sportRepository;
        _unitOfWork = unitOfWork;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _logger = logger;
    }

    public async Task<PagedResult<CourseDto>> GetListAsync(
        string? search,
        int? sportId,
        string? status,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        var (items, totalCount) = await _courseRepository.GetPagedAsync(
            search, sportId, status, safePage, safePageSize, ct);

        var dtos = items.Select(x => CourseDto.From(x.Course, x.SportName, x.ClassCount)).ToList();
        return new PagedResult<CourseDto>(dtos, safePage, safePageSize, totalCount);
    }

    public async Task<CourseDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var found = await _courseRepository.GetByIdDetailAsync(id, ct);
        if (found == null)
        {
            throw new NotFoundException($"Không tìm thấy khóa học với mã {id}.");
        }

        return CourseDto.From(found.Value.Course, found.Value.SportName, found.Value.ClassCount);
    }

    public async Task<CourseDto> CreateAsync(CreateCourseRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        Sport? sport = await _sportRepository.GetByIdAsync(request.SportId, ct);
        if (sport == null)
        {
            throw new NotFoundException($"Không tìm thấy môn học với mã {request.SportId}.");
        }

        if (sport.Status != ActiveStatuses.Active)
        {
            throw new BusinessException("Không thể tạo khóa học cho môn học đã ngừng sử dụng.");
        }

        string trimmedName = request.Name.Trim();
        if (await _courseRepository.ExistsByNameInSportAsync(request.SportId, trimmedName, excludeId: null, ct))
        {
            throw new ConflictException("Tên khóa học đã tồn tại trong môn học này.");
        }

        DateTime now = DateTime.UtcNow;
        var course = new Course
        {
            SportId = request.SportId,
            Name = trimmedName,
            Level = NormalizeLevel(request.Level),
            StandardSessions = request.StandardSessions,
            MinCapacity = request.MinStudents,
            LearningOutcome = request.LearningOutcomes.Trim(),
            Syllabus = request.Syllabus.Trim(),
            SuggestedPrice = request.SuggestedPrice,
            Status = CourseStatuses.Active,
            CreatedAt = now,
            UpdatedAt = now
        };

        _courseRepository.Add(course);
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Created course {CourseId} ({CourseName}) for sport {SportId}", course.Id, course.Name, course.SportId);

        return CourseDto.From(course, sport.Name, classCount: 0);
    }

    public async Task<CourseDto> UpdateAsync(int id, UpdateCourseRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, ct);

        Course? course = await _courseRepository.GetByIdForUpdateAsync(id, ct);
        if (course == null)
        {
            throw new NotFoundException($"Không tìm thấy khóa học với mã {id}.");
        }

        // FR-2.19: editing a course is blocked while any of its classes is OPEN or ONGOING.
        IReadOnlyList<string> blockingClasses = await _courseRepository.GetBlockingEditClassNamesAsync(id, ct);
        if (blockingClasses.Count > 0)
        {
            throw new ConflictException(
                $"Khóa học đang có lớp mở đăng ký hoặc đang diễn ra, không thể sửa: {string.Join(", ", blockingClasses)}.");
        }

        Sport? sport = await _sportRepository.GetByIdAsync(request.SportId, ct);
        if (sport == null)
        {
            throw new NotFoundException($"Không tìm thấy môn học với mã {request.SportId}.");
        }

        // Moving a course to another sport requires the target sport to be ACTIVE.
        if (request.SportId != course.SportId && sport.Status != ActiveStatuses.Active)
        {
            throw new BusinessException("Không thể chuyển khóa học sang môn học đã ngừng sử dụng.");
        }

        string trimmedName = request.Name.Trim();
        if (await _courseRepository.ExistsByNameInSportAsync(request.SportId, trimmedName, excludeId: id, ct))
        {
            throw new ConflictException("Tên khóa học đã tồn tại trong môn học này.");
        }

        course.SportId = request.SportId;
        course.Name = trimmedName;
        course.Level = NormalizeLevel(request.Level);
        course.StandardSessions = request.StandardSessions;
        course.MinCapacity = request.MinStudents;
        course.LearningOutcome = request.LearningOutcomes.Trim();
        course.Syllabus = request.Syllabus.Trim();
        course.SuggestedPrice = request.SuggestedPrice;

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Updated course {CourseId} ({CourseName})", course.Id, course.Name);

        var refreshed = await _courseRepository.GetByIdDetailAsync(id, ct);
        return refreshed != null
            ? CourseDto.From(refreshed.Value.Course, refreshed.Value.SportName, refreshed.Value.ClassCount)
            : CourseDto.From(course, sport.Name, classCount: 0);
    }

    public async Task<CourseDto> DiscontinueAsync(int id, CancellationToken ct = default)
    {
        Course? course = await _courseRepository.GetByIdForUpdateAsync(id, ct);
        if (course == null)
        {
            throw new NotFoundException($"Không tìm thấy khóa học với mã {id}.");
        }

        course.Status = CourseStatuses.Discontinued;
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Discontinued course {CourseId} ({CourseName})", course.Id, course.Name);

        var refreshed = await _courseRepository.GetByIdDetailAsync(id, ct);
        return refreshed != null
            ? CourseDto.From(refreshed.Value.Course, refreshed.Value.SportName, refreshed.Value.ClassCount)
            : CourseDto.From(course, string.Empty, classCount: 0);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        Course? course = await _courseRepository.GetByIdForUpdateAsync(id, ct);
        if (course == null)
        {
            throw new NotFoundException($"Không tìm thấy khóa học với mã {id}.");
        }

        // UC22: courses that have ever had a class cannot be soft-deleted; discontinue instead.
        if (await _courseRepository.HasAnyClassAsync(id, ct))
        {
            throw new ConflictException("Khóa học đã có lớp, không thể xóa. Vui lòng chuyển sang ngừng mở.");
        }

        course.DeletedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Soft-deleted course {CourseId} ({CourseName})", course.Id, course.Name);
    }

    private static string? NormalizeLevel(string? level)
    {
        return string.IsNullOrWhiteSpace(level) ? null : level.Trim().ToUpperInvariant();
    }
}
