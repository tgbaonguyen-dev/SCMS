using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Catalog;

public class SportRepository : ISportRepository
{
    private readonly AppDbContext _db;

    public SportRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<(Sport Sport, int CourseCount)> Items, int TotalCount)> GetPagedAsync(
        string? search,
        string? status,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        // Parent catalog tables do not have a Global Query Filter, so DeletedAt == null is explicit.
        IQueryable<Sport> query = _db.Sports
            .AsNoTracking()
            .Where(s => s.DeletedAt == null);

        if (!string.IsNullOrWhiteSpace(search))
        {
            string lowerSearch = search.Trim().ToLower();
            query = query.Where(s => s.Name.ToLower().Contains(lowerSearch));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            string normalizedStatus = status.Trim().ToUpperInvariant();
            query = query.Where(s => s.Status == normalizedStatus);
        }

        int totalCount = await query.CountAsync(ct);

        var rows = await query
            .OrderBy(s => s.Name)
            .ThenBy(s => s.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new
            {
                Sport = s,
                CourseCount = s.Courses.Count(c => c.DeletedAt == null)
            })
            .ToListAsync(ct);

        var items = rows.Select(r => (r.Sport, r.CourseCount)).ToList();
        return (items, totalCount);
    }

    public Task<Sport?> GetByIdAsync(int id, CancellationToken ct = default)
    {
        // Read-only lookup (existence checks, DTO mapping).
        return _db.Sports
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == id && s.DeletedAt == null, ct);
    }

    public Task<Sport?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
    {
        // Tracked so the service can modify the entity and save it.
        return _db.Sports.FirstOrDefaultAsync(s => s.Id == id && s.DeletedAt == null, ct);
    }

    public async Task<(Sport Sport, int CourseCount)?> GetByIdWithCourseCountAsync(int id, CancellationToken ct = default)
    {
        var row = await _db.Sports
            .AsNoTracking()
            .Where(s => s.Id == id && s.DeletedAt == null)
            .Select(s => new
            {
                Sport = s,
                CourseCount = s.Courses.Count(c => c.DeletedAt == null)
            })
            .FirstOrDefaultAsync(ct);

        if (row == null)
        {
            return null;
        }

        return (row.Sport, row.CourseCount);
    }

    public Task<List<Sport>> GetTrackedByIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default)
    {
        return _db.Sports
            .Where(s => ids.Contains(s.Id) && s.DeletedAt == null)
            .ToListAsync(ct);
    }

    public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
    {
        string normalized = name.Trim().ToLower();

        IQueryable<Sport> query = _db.Sports
            .AsNoTracking()
            .Where(s => s.DeletedAt == null && s.Name.Trim().ToLower() == normalized);

        if (excludeId.HasValue)
        {
            int excluded = excludeId.Value;
            query = query.Where(s => s.Id != excluded);
        }

        return query.AnyAsync(ct);
    }

    public Task<bool> HasActiveCoursesAsync(int sportId, CancellationToken ct = default)
    {
        return _db.Courses
            .AsNoTracking()
            .AnyAsync(c => c.SportId == sportId && c.DeletedAt == null, ct);
    }

    public Task<int> CountActiveCoursesAsync(int sportId, CancellationToken ct = default)
    {
        return _db.Courses
            .AsNoTracking()
            .CountAsync(c => c.SportId == sportId && c.DeletedAt == null, ct);
    }

    public void Add(Sport sport)
    {
        _db.Sports.Add(sport);
    }

    public void AddAuditLog(AuditLog log)
    {
        _db.AuditLogs.Add(log);
    }
}
