using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Scheduling;

public class SessionRepository : ISessionRepository
{
    private readonly AppDbContext _db;

    public SessionRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<Session>> GetCalendarAsync(
        DateTime? fromUtc,
        DateTime? toUtc,
        int? roomId,
        int? coachId,
        int? classId,
        CancellationToken ct = default)
    {
        IQueryable<Session> query = _db.Sessions
            .AsNoTracking()
            .Where(s => s.Class.DeletedAt == null && s.Status != SessionStatuses.Draft);

        if (fromUtc.HasValue)
        {
            DateTime start = fromUtc.Value;
            query = query.Where(s => s.EndsAt > start);
        }

        if (toUtc.HasValue)
        {
            DateTime end = toUtc.Value;
            query = query.Where(s => s.StartsAt < end);
        }

        if (roomId.HasValue)
        {
            int rId = roomId.Value;
            query = query.Where(s => s.RoomId == rId);
        }

        if (coachId.HasValue)
        {
            int cId = coachId.Value;
            query = query.Where(s => s.CoachId == cId);
        }

        if (classId.HasValue)
        {
            int clId = classId.Value;
            query = query.Where(s => s.ClassId == clId);
        }

        return await query
            .Include(s => s.Class).ThenInclude(c => c.Course).ThenInclude(co => co.Sport)
            .Include(s => s.Room)
            .Include(s => s.Coach)
            .AsSplitQuery()
            .OrderBy(s => s.StartsAt)
            .ThenBy(s => s.Id)
            .ToListAsync(ct);
    }

    public Task<Session?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.Sessions
            .Include(s => s.Class).ThenInclude(c => c.Course)
            .Include(s => s.Class).ThenInclude(c => c.Sessions)
            .Include(s => s.Class).ThenInclude(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
            .Include(s => s.Room)
            .Include(s => s.Coach)
            .AsSplitQuery()
            .FirstOrDefaultAsync(s => s.Id == id && s.Class.DeletedAt == null, ct);
    }

    public Task<Session?> GetByIdDetailAsync(int id, CancellationToken ct = default)
    {
        return _db.Sessions
            .AsNoTracking()
            .Include(s => s.Class).ThenInclude(c => c.Course).ThenInclude(co => co.Sport)
            .Include(s => s.Room)
            .Include(s => s.Coach)
            .AsSplitQuery()
            .FirstOrDefaultAsync(s => s.Id == id && s.Class.DeletedAt == null, ct);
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
