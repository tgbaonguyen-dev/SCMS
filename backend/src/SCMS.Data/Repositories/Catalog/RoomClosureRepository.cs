using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Catalog;

public class RoomClosureRepository : IRoomClosureRepository
{
    private readonly AppDbContext _db;

    public RoomClosureRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<(RoomClosure Closure, string RoomName)> Items, int TotalCount)> GetPagedAsync(
        int? roomId,
        DateTime? fromUtc,
        DateTime? toUtc,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<RoomClosure> query = _db.RoomClosures.AsNoTracking();

        if (roomId.HasValue)
        {
            int targetRoomId = roomId.Value;
            query = query.Where(rc => rc.RoomId == targetRoomId);
        }

        if (fromUtc.HasValue)
        {
            DateTime start = fromUtc.Value;
            query = query.Where(rc => rc.EndsAt > start);
        }

        if (toUtc.HasValue)
        {
            DateTime end = toUtc.Value;
            query = query.Where(rc => rc.StartsAt < end);
        }

        int totalCount = await query.CountAsync(ct);

        var rows = await query
            .OrderByDescending(rc => rc.StartsAt)
            .ThenByDescending(rc => rc.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(rc => new
            {
                Closure = rc,
                RoomName = rc.Room.Name
            })
            .ToListAsync(ct);

        var items = rows.Select(r => (r.Closure, r.RoomName)).ToList();
        return (items, totalCount);
    }

    public Task<RoomClosure?> GetByIdAsync(int id, CancellationToken ct = default)
    {
        return _db.RoomClosures
            .Include(rc => rc.Room)
            .FirstOrDefaultAsync(rc => rc.Id == id, ct);
    }

    public async Task<IReadOnlyList<RoomClosure>> GetActiveOverlappingAsync(
        int roomId,
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken ct = default)
    {
        return await _db.RoomClosures
            .AsNoTracking()
            .Where(rc =>
                rc.RoomId == roomId &&
                rc.Status == ClosureStatuses.Active &&
                rc.StartsAt < toUtc &&
                rc.EndsAt > fromUtc)
            .OrderBy(rc => rc.StartsAt)
            .ToListAsync(ct);
    }

    public Task<List<Session>> GetAffectedScheduledSessionsAsync(
        int roomId,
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
                s.RoomId == roomId &&
                s.Status == SessionStatuses.Scheduled &&
                s.StartsAt < endsAtUtc &&
                s.EndsAt > startsAtUtc &&
                s.Class.DeletedAt == null)
            .OrderBy(s => s.StartsAt)
            .ToListAsync(ct);
    }

    public Task<bool> HasSessionConflictAsync(
        int roomId,
        int coachId,
        DateTime startsAtUtc,
        DateTime endsAtUtc,
        int? excludeSessionId = null,
        CancellationToken ct = default)
    {
        IQueryable<Session> query = _db.Sessions
            .AsNoTracking()
            .Where(s =>
                (s.Status == SessionStatuses.Scheduled || s.Status == SessionStatuses.Completed) &&
                (s.RoomId == roomId || s.CoachId == coachId) &&
                s.StartsAt < endsAtUtc &&
                s.EndsAt > startsAtUtc &&
                s.Class.DeletedAt == null);

        if (excludeSessionId.HasValue)
        {
            int excluded = excludeSessionId.Value;
            query = query.Where(s => s.Id != excluded);
        }

        return query.AnyAsync(ct);
    }

    public void Add(RoomClosure closure)
    {
        _db.RoomClosures.Add(closure);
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
