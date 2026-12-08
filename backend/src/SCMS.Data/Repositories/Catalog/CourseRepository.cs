using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Catalog;

public class CourseRepository : ICourseRepository
{
    private readonly AppDbContext _db;

    public CourseRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<(Course Course, string SportName, int ClassCount)> Items, int TotalCount)> GetPagedAsync(
        string? search,
        int? sportId,
        string? status,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<Course> query = _db.Courses
            .AsNoTracking()
            .Where(c => c.DeletedAt == null);

        if (!string.IsNullOrWhiteSpace(search))
        {
            string lowerSearch = search.Trim().ToLower();
            query = query.Where(c =>
                c.Name.ToLower().Contains(lowerSearch) ||
                c.Sport.Name.ToLower().Contains(lowerSearch));
        }

        if (sportId.HasValue)
        {
            int targetSportId = sportId.Value;
            query = query.Where(c => c.SportId == targetSportId);
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            string normalizedStatus = status.Trim().ToUpperInvariant();
            query = query.Where(c => c.Status == normalizedStatus);
        }

        int totalCount = await query.CountAsync(ct);

        var rows = await query
            .OrderBy(c => c.Name)
            .ThenBy(c => c.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                Course = c,
                SportName = c.Sport.Name,
                ClassCount = c.Classes.Count(cl => cl.DeletedAt == null)
            })
            .ToListAsync(ct);

        var items = rows.Select(r => (r.Course, r.SportName, r.ClassCount)).ToList();
        return (items, totalCount);
    }

    public async Task<(Course Course, string SportName, int ClassCount)?> GetByIdDetailAsync(
        int id,
        CancellationToken ct = default)
    {
        var row = await _db.Courses
            .AsNoTracking()
            .Where(c => c.Id == id && c.DeletedAt == null)
            .Select(c => new
            {
                Course = c,
                SportName = c.Sport.Name,
                ClassCount = c.Classes.Count(cl => cl.DeletedAt == null)
            })
            .FirstOrDefaultAsync(ct);

        if (row == null)
        {
            return null;
        }

        return (row.Course, row.SportName, row.ClassCount);
    }

    public Task<Course?> GetByIdAsync(int id, CancellationToken ct = default)
    {
        // Read-only lookup (e.g. ClassService checks the course before creating a class).
        return _db.Courses
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == id && c.DeletedAt == null, ct);
    }

    public Task<Course?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
    {
        // Tracked: CourseService changes this entity and then saves.
        return _db.Courses.FirstOrDefaultAsync(c => c.Id == id && c.DeletedAt == null, ct);
    }

    public Task<bool> ExistsByNameInSportAsync(
        int sportId,
        string name,
        int? excludeId = null,
        CancellationToken ct = default)
    {
        string normalized = name.Trim().ToLower();

        IQueryable<Course> query = _db.Courses
            .AsNoTracking()
            .Where(c =>
                c.DeletedAt == null &&
                c.SportId == sportId &&
                c.Name.Trim().ToLower() == normalized);

        if (excludeId.HasValue)
        {
            int excluded = excludeId.Value;
            query = query.Where(c => c.Id != excluded);
        }

        return query.AnyAsync(ct);
    }

    public async Task<IReadOnlyList<string>> GetBlockingEditClassNamesAsync(int courseId, CancellationToken ct = default)
    {
        return await _db.Classes
            .AsNoTracking()
            .Where(cl =>
                cl.CourseId == courseId &&
                cl.DeletedAt == null &&
                (cl.Status == ClassStatuses.Open || cl.Status == ClassStatuses.Ongoing))
            .OrderBy(cl => cl.Name)
            .Select(cl => cl.Name)
            .ToListAsync(ct);
    }

    public Task<bool> HasAnyClassAsync(int courseId, CancellationToken ct = default)
    {
        return _db.Classes
            .AsNoTracking()
            .AnyAsync(cl => cl.CourseId == courseId && cl.DeletedAt == null, ct);
    }

    public void Add(Course course)
    {
        _db.Courses.Add(course);
    }

    public void AddAuditLog(AuditLog log)
    {
        _db.AuditLogs.Add(log);
    }
}
