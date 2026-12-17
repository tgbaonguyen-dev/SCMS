using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Public;

public class PublicPortalRepository : IPublicPortalRepository
{
    private readonly AppDbContext _db;

    public PublicPortalRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<Sport>> GetFeaturedSportsAsync(CancellationToken ct = default)
    {
        return await _db.Sports
            .AsNoTracking()
            .Where(s => s.DeletedAt == null && s.Status == ActiveStatuses.Active)
            .OrderBy(s => s.Name)
            .Take(12)
            .ToListAsync(ct);
    }

    private IQueryable<Class> OpenClasses() => _db.Classes
        .AsNoTracking()
        .Where(c => c.DeletedAt == null && c.Status == ClassStatuses.Open);

    public async Task<IReadOnlyDictionary<int, int>> CountOpenClassesBySportAsync(CancellationToken ct)
    {
        return await OpenClasses()
            .GroupBy(c => c.Course.SportId)
            .Select(g => new { SportId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.SportId, g => g.Count, ct);
    }

    public async Task<(IReadOnlyList<Class> Items, int TotalCount)> GetOpenClassesPagedAsync(
        int? sportId,
        int? courseId,
        string? level,
        DateOnly? fromDate,
        DateOnly? toDate,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<Class> query = OpenClasses();

        if (sportId.HasValue)
        {
            int sId = sportId.Value;
            query = query.Where(c => c.Course.SportId == sId);
        }

        if (courseId.HasValue)
        {
            int cId = courseId.Value;
            query = query.Where(c => c.CourseId == cId);
        }

        if (!string.IsNullOrWhiteSpace(level))
        {
            string normLevel = level.Trim().ToUpperInvariant();
            query = query.Where(c => c.Course.Level == normLevel);
        }

        if (fromDate.HasValue)
        {
            DateOnly start = fromDate.Value;
            query = query.Where(c => c.StartDate >= start);
        }

        if (toDate.HasValue)
        {
            DateOnly end = toDate.Value;
            query = query.Where(c => c.StartDate <= end);
        }

        int totalCount = await query.CountAsync(ct);

        List<Class> items = await query
            .Include(c => c.Course).ThenInclude(co => co.Sport)
            .Include(c => c.Coach)
            .Include(c => c.Room)
            .Include(c => c.Enrollments.Where(e =>
                e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment))
            .AsSplitQuery()
            .OrderBy(c => c.StartDate)
            .ThenBy(c => c.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<Class?> GetPublicClassDetailAsync(int id, CancellationToken ct = default)
    {
        // UC19 / P03: DRAFT classes return 404 to public visitors.
        return _db.Classes
            .AsNoTracking()
            .Include(c => c.Course).ThenInclude(co => co.Sport)
            .Include(c => c.Coach)
            .Include(c => c.Room)
            .Include(c => c.Sessions.Where(s => s.Status != SessionStatuses.Draft)).ThenInclude(s => s.Room)
            .Include(c => c.Sessions.Where(s => s.Status != SessionStatuses.Draft)).ThenInclude(s => s.Coach)
            .Include(c => c.Enrollments.Where(e =>
                e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment))
            .AsSplitQuery()
            .FirstOrDefaultAsync(c =>
                c.Id == id &&
                c.DeletedAt == null &&
                c.Status == ClassStatuses.Open, ct);
    }

    public async Task<(IReadOnlyList<(User Coach, int ReviewCount, double? AvgRating)> Items, int TotalCount)> GetPublicCoachesPagedAsync(
        int? sportId,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<User> query = _db.Users
            .AsNoTracking()
            .Where(u => u.Status == ActiveStatuses.Active && u.Role.Code == RoleCodes.Coach);

        if (sportId.HasValue)
        {
            int sId = sportId.Value;
            query = query.Where(u => u.ClassCoaches.Any(c =>
                c.DeletedAt == null &&
                c.Status != ClassStatuses.Draft &&
                c.Status != ClassStatuses.Cancelled &&
                c.Course.SportId == sId));
        }

        int totalCount = await query.CountAsync(ct);

        var rows = await query
            .OrderBy(u => u.FullName)
            .ThenBy(u => u.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new
            {
                Coach = u,
                Profile = u.CoachProfile,
                ReviewCount = u.ClassReviewCoaches.Count(),
                AvgRating = u.ClassReviewCoaches.Average(r => (double?)r.CoachRating)
            })
            .ToListAsync(ct);

        var items = rows.Select(r =>
        {
            r.Coach.CoachProfile = r.Profile;
            return (r.Coach, r.ReviewCount, r.AvgRating);
        }).ToList();
        return (items, totalCount);
    }

    public async Task<(User Coach, int ReviewCount, double? AvgRating, IReadOnlyList<Class> OpenClasses)?> GetPublicCoachDetailAsync(
        int id,
        CancellationToken ct = default)
    {
        var row = await _db.Users
            .AsNoTracking()
            .Where(u => u.Id == id && u.Status == ActiveStatuses.Active && u.Role.Code == RoleCodes.Coach)
            .Select(u => new
            {
                Coach = u,
                Profile = u.CoachProfile,
                ReviewCount = u.ClassReviewCoaches.Count(),
                AvgRating = u.ClassReviewCoaches.Average(r => (double?)r.CoachRating)
            })
            .FirstOrDefaultAsync(ct);

        if (row == null)
        {
            return null;
        }

        row.Coach.CoachProfile = row.Profile;

        List<Class> openClasses = await _db.Classes
            .AsNoTracking()
            .Include(c => c.Course).ThenInclude(co => co.Sport)
            .Include(c => c.Coach)
            .Include(c => c.Room)
            .Include(c => c.Enrollments.Where(e =>
                e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment))
            .AsSplitQuery()
            .Where(c => c.DeletedAt == null && c.CoachId == id && c.Status == ClassStatuses.Open)
            .OrderBy(c => c.StartDate)
            .ToListAsync(ct);

        return (row.Coach, row.ReviewCount, row.AvgRating, openClasses);
    }

    public Task<string?> GetSystemSettingValueAsync(string key, CancellationToken ct = default)
    {
        return _db.SystemSettings
            .AsNoTracking()
            .Where(s => s.Key == key)
            .Select(s => s.Value)
            .FirstOrDefaultAsync(ct);
    }
}
