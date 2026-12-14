using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Membership;

public class MembershipRepository : IMembershipRepository
{
    private readonly AppDbContext _db;

    public MembershipRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<SCMS.Domain.Entities.Membership>> GetByMemberAsync(
        int memberId,
        CancellationToken ct = default)
    {
        return await _db.Memberships
            .AsNoTracking()
            .Include(m => m.Plan)
            .Where(m => m.MemberId == memberId)
            .OrderByDescending(m => m.StartDate)
            .ThenByDescending(m => m.Id)
            .ToListAsync(ct);
    }

    public Task<int?> GetMemberIdByIdAsync(int id, CancellationToken ct = default)
    {
        return _db.Memberships
            .AsNoTracking()
            .Where(m => m.Id == id)
            .Select(m => (int?)m.MemberId)
            .FirstOrDefaultAsync(ct);
    }

    public Task<SCMS.Domain.Entities.Membership?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.Memberships
            .Include(m => m.Plan)
            .FirstOrDefaultAsync(m => m.Id == id, ct);
    }

    public Task<List<SCMS.Domain.Entities.Membership>> GetQueuedAfterAsync(
        int memberId,
        DateOnly afterDate,
        int excludeId,
        CancellationToken ct = default)
    {
        return _db.Memberships
            .Where(m =>
                m.MemberId == memberId &&
                m.Id != excludeId &&
                (m.Status == MembershipStatuses.PendingStart || m.Status == MembershipStatuses.PendingPayment) &&
                m.StartDate >= afterDate)
            .OrderBy(m => m.StartDate)
            .ToListAsync(ct);
    }

    public Task<bool> HasPendingMembershipOrderAsync(int memberId, CancellationToken ct = default)
    {
        return _db.Orders
            .AsNoTracking()
            .AnyAsync(o =>
                o.MemberId == memberId &&
                o.OrderType == OrderTypes.Membership &&
                o.Status == OrderStatuses.Pending, ct);
    }

    public Task<User?> GetMemberUserAsync(int memberId, CancellationToken ct = default)
    {
        // FR-1.2: receptionists may sell memberships to both ACTIVE and PENDING_ACTIVATION members at the counter.
        return _db.Users
            .AsNoTracking()
            .Include(u => u.MemberProfile)
            .Include(u => u.Role)
            .FirstOrDefaultAsync(u =>
                u.Id == memberId &&
                (u.Status == AccountStatusCodes.Active || u.Status == AccountStatusCodes.PendingActivation) &&
                u.Role.Code == RoleCodes.Member, ct);
    }

    public Task<User?> GetMemberForCheckInAsync(int memberId, CancellationToken ct = default)
    {
        // BR-13 / FR-1.15: check-in is never blocked by membership or account lock/activation status.
        return _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .FirstOrDefaultAsync(u =>
                u.Id == memberId &&
                u.Role.Code == RoleCodes.Member, ct);
    }

    public void Add(SCMS.Domain.Entities.Membership membership)
    {
        _db.Memberships.Add(membership);
    }

    public void AddOrder(Order order)
    {
        _db.Orders.Add(order);
    }

    public void AddAdjustment(MembershipAdjustment adjustment)
    {
        _db.MembershipAdjustments.Add(adjustment);
    }

    public void AddAuditLog(AuditLog log)
    {
        _db.AuditLogs.Add(log);
    }

    public void AddNotification(Notification notification)
    {
        _db.Notifications.Add(notification);
    }
}
