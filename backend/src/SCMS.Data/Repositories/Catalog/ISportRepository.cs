using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Catalog;

public interface ISportRepository
{
    Task<(IReadOnlyList<(Sport Sport, int CourseCount)> Items, int TotalCount)> GetPagedAsync(
        string? search,
        string? status,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<Sport?> GetByIdAsync(int id, CancellationToken ct = default);

    Task<Sport?> GetByIdForUpdateAsync(int id, CancellationToken ct = default);

    Task<(Sport Sport, int CourseCount)?> GetByIdWithCourseCountAsync(int id, CancellationToken ct = default);

    Task<List<Sport>> GetTrackedByIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default);

    Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default);

    Task<bool> HasActiveCoursesAsync(int sportId, CancellationToken ct = default);

    Task<int> CountActiveCoursesAsync(int sportId, CancellationToken ct = default);

    void Add(Sport sport);

    void AddAuditLog(AuditLog log);
}
