using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Catalog;

public class RoomRepository : IRoomRepository
{
    private readonly AppDbContext _db;

    public RoomRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<Room> Items, int TotalCount)> GetPagedAsync(
        string? search,
        int? sportId,
        string? status,
        int? minCapacity,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<Room> query = _db.Rooms.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            string lowerSearch = search.Trim().ToLower();
            query = query.Where(r =>
                r.Name.ToLower().Contains(lowerSearch) ||
                r.RoomType.ToLower().Contains(lowerSearch) ||
                (r.Location != null && r.Location.ToLower().Contains(lowerSearch)));
        }

        if (sportId.HasValue)
        {
            int targetSportId = sportId.Value;
            query = query.Where(r => r.Sports.Any(s => s.Id == targetSportId && s.DeletedAt == null));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            string normalizedStatus = status.Trim().ToUpperInvariant();
            query = query.Where(r => r.Status == normalizedStatus);
        }

        if (minCapacity.HasValue)
        {
            int requiredCapacity = minCapacity.Value;
            query = query.Where(r => r.Capacity >= requiredCapacity);
        }

        int totalCount = await query.CountAsync(ct);

        // Use AsSplitQuery when including two independent collections to avoid Cartesian explosion.
        List<Room> items = await query
            .Include(r => r.Sports.Where(s => s.DeletedAt == null))
            .Include(r => r.RoomEquipments.Where(re => re.Equipment.DeletedAt == null))
                .ThenInclude(re => re.Equipment)
            .AsSplitQuery()
            .OrderBy(r => r.Name)
            .ThenBy(r => r.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<Room?> GetByIdDetailAsync(int id, CancellationToken ct = default)
    {
        return _db.Rooms
            .AsNoTracking()
            .Include(r => r.Sports.Where(s => s.DeletedAt == null))
            .Include(r => r.RoomEquipments.Where(re => re.Equipment.DeletedAt == null))
                .ThenInclude(re => re.Equipment)
            .Include(r => r.RoomClosures.Where(rc => rc.Status == ClosureStatuses.Active))
            .AsSplitQuery()
            .FirstOrDefaultAsync(r => r.Id == id, ct);
    }

    public Task<Room?> GetByIdWithSportsAsync(int id, CancellationToken ct = default)
    {
        return _db.Rooms
            .Include(r => r.Sports.Where(s => s.DeletedAt == null))
            .FirstOrDefaultAsync(r => r.Id == id, ct);
    }

    public Task<Room?> GetByIdWithEquipmentsAsync(int id, CancellationToken ct = default)
    {
        return _db.Rooms
            .Include(r => r.RoomEquipments)
            .FirstOrDefaultAsync(r => r.Id == id, ct);
    }

    public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
    {
        string normalized = name.Trim().ToLower();

        IQueryable<Room> query = _db.Rooms
            .AsNoTracking()
            .Where(r => r.Name.Trim().ToLower() == normalized);

        if (excludeId.HasValue)
        {
            int excluded = excludeId.Value;
            query = query.Where(r => r.Id != excluded);
        }

        return query.AnyAsync(ct);
    }

    public async Task<IReadOnlyList<string>> GetCapacityConflictClassNamesAsync(
        int roomId,
        short newCapacity,
        CancellationToken ct = default)
    {
        DateTime now = DateTime.UtcNow;

        // 1. Active classes using this room whose configured capacity exceeds the proposed new capacity.
        List<string> classCapacityConflicts = await _db.Classes
            .AsNoTracking()
            .Where(c =>
                c.DeletedAt == null &&
                c.RoomId == roomId &&
                (c.Status == ClassStatuses.Draft ||
                 c.Status == ClassStatuses.Open ||
                 c.Status == ClassStatuses.Ongoing) &&
                c.Capacity > newCapacity)
            .Select(c => c.Name)
            .Distinct()
            .ToListAsync(ct);

        // 2. Upcoming scheduled sessions in this room (including rescheduled sessions from other rooms)
        //    whose class capacity or active seat reservations exceed the proposed new capacity.
        List<string> upcomingSessionConflicts = await _db.Sessions
            .AsNoTracking()
            .Where(s =>
                s.RoomId == roomId &&
                s.Status == SessionStatuses.Scheduled &&
                s.StartsAt >= now &&
                s.Class.DeletedAt == null &&
                (s.Class.Capacity > newCapacity ||
                 s.Class.Enrollments.Count(e =>
                     e.Status == EnrollmentStatuses.Enrolled ||
                     e.Status == EnrollmentStatuses.PendingPayment) > newCapacity))
            .Select(s => s.Class.Name)
            .Distinct()
            .ToListAsync(ct);

        return classCapacityConflicts
            .Concat(upcomingSessionConflicts)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(n => n)
            .ToList();
    }

    public async Task<IReadOnlyList<string>> GetRemovedSportConflictClassNamesAsync(
        int roomId,
        IReadOnlyCollection<int> removedSportIds,
        CancellationToken ct = default)
    {
        if (removedSportIds.Count == 0)
        {
            return [];
        }

        DateTime now = DateTime.UtcNow;

        List<string> classConflicts = await _db.Classes
            .AsNoTracking()
            .Where(c =>
                c.DeletedAt == null &&
                c.RoomId == roomId &&
                (c.Status == ClassStatuses.Open || c.Status == ClassStatuses.Ongoing) &&
                removedSportIds.Contains(c.Course.SportId))
            .Select(c => c.Name)
            .Distinct()
            .ToListAsync(ct);

        List<string> sessionConflicts = await _db.Sessions
            .AsNoTracking()
            .Where(s =>
                s.RoomId == roomId &&
                s.Status == SessionStatuses.Scheduled &&
                s.StartsAt >= now &&
                s.Class.DeletedAt == null &&
                (s.Class.Status == ClassStatuses.Open || s.Class.Status == ClassStatuses.Ongoing) &&
                removedSportIds.Contains(s.Class.Course.SportId))
            .Select(s => s.Class.Name)
            .Distinct()
            .ToListAsync(ct);

        return classConflicts
            .Concat(sessionConflicts)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(n => n)
            .ToList();
    }

    public void Add(Room room)
    {
        _db.Rooms.Add(room);
    }

    public async Task<IReadOnlyList<string>> GetActiveClassNamesInRoomAsync(int roomId, CancellationToken ct = default)
    {
        DateTime now = DateTime.UtcNow;
        return await _db.Classes
            .AsNoTracking()
            .Where(c =>
                c.DeletedAt == null &&
                (
                    (c.RoomId == roomId && (c.Status == ClassStatuses.Open || c.Status == ClassStatuses.Ongoing)) ||
                    c.Sessions.Any(s => s.RoomId == roomId && s.Status == SessionStatuses.Scheduled && s.EndsAt > now)
                ))
            .OrderBy(c => c.Name)
            .Select(c => c.Name)
            .Distinct()
            .ToListAsync(ct);
    }

    public void AddAuditLog(AuditLog log)
    {
        _db.AuditLogs.Add(log);
    }
}
