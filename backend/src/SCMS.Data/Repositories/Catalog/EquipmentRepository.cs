using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Catalog;

public class EquipmentRepository : IEquipmentRepository
{
    private readonly AppDbContext _db;

    public EquipmentRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<Equipment> Items, int TotalCount)> GetPagedAsync(
        string? search,
        string? category,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<Equipment> query = _db.Equipment
            .AsNoTracking()
            .Where(e => e.DeletedAt == null);

        if (!string.IsNullOrWhiteSpace(search))
        {
            string lowerSearch = search.Trim().ToLower();
            query = query.Where(e =>
                e.Name.ToLower().Contains(lowerSearch) ||
                e.GroupName.ToLower().Contains(lowerSearch));
        }

        if (!string.IsNullOrWhiteSpace(category))
        {
            string lowerCategory = category.Trim().ToLower();
            query = query.Where(e => e.GroupName.Trim().ToLower() == lowerCategory);
        }

        int totalCount = await query.CountAsync(ct);

        List<Equipment> items = await query
            .OrderBy(e => e.GroupName)
            .ThenBy(e => e.Name)
            .ThenBy(e => e.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<Equipment?> GetByIdAsync(int id, CancellationToken ct = default)
    {
        return _db.Equipment.FirstOrDefaultAsync(e => e.Id == id && e.DeletedAt == null, ct);
    }

    public Task<Equipment?> GetByIdReadOnlyAsync(int id, CancellationToken ct = default)
    {
        return _db.Equipment
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == id && e.DeletedAt == null, ct);
    }

    public async Task<HashSet<int>> GetExistingIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default)
    {
        List<int> found = await _db.Equipment
            .AsNoTracking()
            .Where(e => e.DeletedAt == null && ids.Contains(e.Id))
            .Select(e => e.Id)
            .ToListAsync(ct);

        return found.ToHashSet();
    }

    public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
    {
        string normalized = name.Trim().ToLower();

        IQueryable<Equipment> query = _db.Equipment
            .AsNoTracking()
            .Where(e => e.DeletedAt == null && e.Name.Trim().ToLower() == normalized);

        if (excludeId.HasValue)
        {
            int excluded = excludeId.Value;
            query = query.Where(e => e.Id != excluded);
        }

        return query.AnyAsync(ct);
    }

    public Task<bool> IsAssignedToAnyRoomAsync(int id, CancellationToken ct = default)
    {
        return _db.RoomEquipments
            .AsNoTracking()
            .AnyAsync(re => re.EquipmentId == id, ct);
    }

    public Task<bool> HasSupportTicketsAsync(int id, CancellationToken ct = default)
    {
        return _db.SupportTickets
            .AsNoTracking()
            .AnyAsync(st => st.EquipmentId == id, ct);
    }

    public void Add(Equipment equipment)
    {
        _db.Equipment.Add(equipment);
    }

    public void AddAuditLog(AuditLog log)
    {
        _db.AuditLogs.Add(log);
    }
}
