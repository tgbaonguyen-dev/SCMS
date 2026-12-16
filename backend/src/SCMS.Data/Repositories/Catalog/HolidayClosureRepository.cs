using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Catalog;

public class HolidayClosureRepository : IHolidayClosureRepository
{
    private readonly AppDbContext _db;

    public HolidayClosureRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<HolidayClosure>> GetByYearAsync(int? year, CancellationToken ct = default)
    {
        // HolidayClosure has a Global Query Filter (DeletedAt == null).
        IQueryable<HolidayClosure> query = _db.HolidayClosures.AsNoTracking();

        if (year.HasValue)
        {
            var yearStart = new DateOnly(year.Value, 1, 1);
            var yearEnd = new DateOnly(year.Value, 12, 31);
            query = query.Where(h => h.StartDate <= yearEnd && h.EndDate >= yearStart);
        }

        return await query
            .OrderBy(h => h.StartDate)
            .ThenBy(h => h.Id)
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<HolidayClosure>> GetFromDateAsync(DateOnly fromDate, CancellationToken ct = default)
    {
        return await _db.HolidayClosures
            .AsNoTracking()
            .Where(h => h.EndDate >= fromDate)
            .OrderBy(h => h.StartDate)
            .ToListAsync(ct);
    }

    public Task<HolidayClosure?> GetByIdAsync(int id, CancellationToken ct = default)
    {
        return _db.HolidayClosures.FirstOrDefaultAsync(h => h.Id == id, ct);
    }

    public Task<bool> HasOverlapAsync(
        DateOnly startDate,
        DateOnly endDate,
        int? excludeId = null,
        CancellationToken ct = default)
    {
        IQueryable<HolidayClosure> query = _db.HolidayClosures
            .AsNoTracking()
            .Where(h => h.StartDate <= endDate && h.EndDate >= startDate);

        if (excludeId.HasValue)
        {
            int excluded = excludeId.Value;
            query = query.Where(h => h.Id != excluded);
        }

        return query.AnyAsync(ct);
    }

    public Task<bool> HasStartedSessionAsync(DateTime dayStart, DateTime now, CancellationToken ct)
    {
        return _db.Sessions.AnyAsync(s => s.Class.DeletedAt == null &&
            (s.Status == SessionStatuses.Scheduled || s.Status == SessionStatuses.Completed) &&
            s.EndsAt > dayStart && s.StartsAt <= now, ct);
    }

    public Task<List<Session>> GetAffectedScheduledSessionsAsync(
        DateTime startsAtUtc,
        DateTime endsAtUtc,
        CancellationToken ct = default)
    {
        return _db.Sessions
            .Include(s => s.Class)
                .ThenInclude(c => c.Course)
            .Include(s => s.Class)
                .ThenInclude(c => c.Sessions)
            .Include(s => s.Class)
                .ThenInclude(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
            .Include(s => s.Room)
            .Include(s => s.Coach)
            .AsSplitQuery()
            .Where(s =>
                s.Status == SessionStatuses.Scheduled &&
                s.StartsAt < endsAtUtc &&
                s.EndsAt > startsAtUtc &&
                s.Class.DeletedAt == null)
            .OrderBy(s => s.StartsAt)
            .ToListAsync(ct);
    }

    public Task<Session?> GetSessionForPushAsync(int sessionId, CancellationToken ct = default)
    {
        return _db.Sessions
            .Include(s => s.Class)
                .ThenInclude(c => c.Course)
            .Include(s => s.Class)
                .ThenInclude(c => c.Sessions)
            .Include(s => s.Class)
                .ThenInclude(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
            .Include(s => s.Room)
            .Include(s => s.Coach)
            .AsSplitQuery()
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.Class.DeletedAt == null, ct);
    }

    public void Add(HolidayClosure closure)
    {
        _db.HolidayClosures.Add(closure);
    }

    public void AddNotifications(IEnumerable<Notification> notifications)
    {
        _db.Notifications.AddRange(notifications);
    }

    public void AddAuditLog(AuditLog log)
    {
        _db.AuditLogs.Add(log);
    }
}
