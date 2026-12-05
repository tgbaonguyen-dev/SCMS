using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Membership;

public class MembershipPlanRepository : IMembershipPlanRepository
{
    private readonly AppDbContext _db;

    public MembershipPlanRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<(MembershipPlan Plan, int SoldCount)> Items, int TotalCount)> GetPagedAsync(
        string? search,
        bool includeInactive,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<MembershipPlan> query = _db.MembershipPlans
            .AsNoTracking()
            .Where(p => p.DeletedAt == null);

        if (!includeInactive)
        {
            query = query.Where(p => p.IsOnSale);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            string lowerSearch = search.Trim().ToLower();
            query = query.Where(p => p.Name.ToLower().Contains(lowerSearch));
        }

        int totalCount = await query.CountAsync(ct);

        var rows = await query
            .OrderBy(p => p.Price)
            .ThenBy(p => p.DurationDays)
            .ThenBy(p => p.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new
            {
                Plan = p,
                SoldCount = p.Memberships.Count()
            })
            .ToListAsync(ct);

        var items = rows.Select(r => (r.Plan, r.SoldCount)).ToList();
        return (items, totalCount);
    }

    public async Task<IReadOnlyList<MembershipPlan>> GetPublicActiveAsync(CancellationToken ct = default)
    {
        return await _db.MembershipPlans
            .AsNoTracking()
            .Where(p => p.DeletedAt == null && p.IsOnSale)
            .OrderBy(p => p.Price)
            .ThenBy(p => p.DurationDays)
            .ThenBy(p => p.Id)
            .ToListAsync(ct);
    }

    public async Task<(MembershipPlan Plan, int SoldCount)?> GetByIdWithSoldCountAsync(
        int id,
        CancellationToken ct = default)
    {
        var row = await _db.MembershipPlans
            .AsNoTracking()
            .Where(p => p.Id == id && p.DeletedAt == null)
            .Select(p => new
            {
                Plan = p,
                SoldCount = p.Memberships.Count()
            })
            .FirstOrDefaultAsync(ct);

        if (row == null)
        {
            return null;
        }

        return (row.Plan, row.SoldCount);
    }

    public Task<MembershipPlan?> GetByIdAsync(int id, CancellationToken ct = default)
    {
        // Read-only lookup (e.g. MembershipService loads the plan before selling it).
        return _db.MembershipPlans
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == id && p.DeletedAt == null, ct);
    }

    public Task<MembershipPlan?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
    {
        // Tracked: MembershipPlanService changes this entity and then saves.
        return _db.MembershipPlans.FirstOrDefaultAsync(p => p.Id == id && p.DeletedAt == null, ct);
    }

    public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
    {
        string normalized = name.Trim().ToLower();

        IQueryable<MembershipPlan> query = _db.MembershipPlans
            .AsNoTracking()
            .Where(p => p.DeletedAt == null && p.Name.Trim().ToLower() == normalized);

        if (excludeId.HasValue)
        {
            int excluded = excludeId.Value;
            query = query.Where(p => p.Id != excluded);
        }

        return query.AnyAsync(ct);
    }

    public Task<bool> HasEverBeenSoldAsync(int planId, CancellationToken ct = default)
    {
        return _db.Memberships
            .AsNoTracking()
            .AnyAsync(m => m.PlanId == planId, ct);
    }

    public Task<int> CountSoldAsync(int planId, CancellationToken ct = default)
    {
        return _db.Memberships
            .AsNoTracking()
            .CountAsync(m => m.PlanId == planId, ct);
    }

    public void Add(MembershipPlan plan)
    {
        _db.MembershipPlans.Add(plan);
    }

    public void AddAuditLog(AuditLog log)
    {
        _db.AuditLogs.Add(log);
    }
}
