using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Courses;

namespace SCMS.Business.Services.Interfaces;

public interface ICourseService
{
    Task<PagedResult<CourseDto>> GetListAsync(
        string? search,
        int? sportId,
        string? status,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<CourseDto> GetByIdAsync(int id, CancellationToken ct = default);

    Task<CourseDto> CreateAsync(CreateCourseRequest request, CancellationToken ct = default);

    Task<CourseDto> UpdateAsync(int id, UpdateCourseRequest request, CancellationToken ct = default);

    Task<CourseDto> DiscontinueAsync(int id, CancellationToken ct = default);

    Task<CourseDto> ReopenAsync(int id, CancellationToken ct = default);

    Task DeleteAsync(int id, CancellationToken ct = default);
}
