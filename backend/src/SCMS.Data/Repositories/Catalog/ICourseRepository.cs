using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Catalog;

public interface ICourseRepository
{
    Task<(IReadOnlyList<(Course Course, string SportName, int ClassCount)> Items, int TotalCount)> GetPagedAsync(
        string? search,
        int? sportId,
        string? status,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<(Course Course, string SportName, int ClassCount)?> GetByIdDetailAsync(int id, CancellationToken ct = default);

    /// <summary>Read-only (AsNoTracking) lookup of an active course.</summary>
    Task<Course?> GetByIdAsync(int id, CancellationToken ct = default);

    /// <summary>Tracked lookup used when the course is going to be modified.</summary>
    Task<Course?> GetByIdForUpdateAsync(int id, CancellationToken ct = default);

    Task<bool> ExistsByNameInSportAsync(
        int sportId,
        string name,
        int? excludeId = null,
        CancellationToken ct = default);

    /// <summary>
    /// FR-2.19: returns names of OPEN or ONGOING classes belonging to this course that block editing.
    /// </summary>
    Task<IReadOnlyList<string>> GetBlockingEditClassNamesAsync(int courseId, CancellationToken ct = default);

    /// <summary>
    /// UC22: checks whether any class has ever been created from this course (disallows soft-delete).
    /// </summary>
    Task<bool> HasAnyClassAsync(int courseId, CancellationToken ct = default);

    void Add(Course course);

    void AddAuditLog(AuditLog log);
}
