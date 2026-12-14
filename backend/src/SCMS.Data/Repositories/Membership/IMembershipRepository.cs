using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Membership;

public interface IMembershipRepository
{
    Task<IReadOnlyList<SCMS.Domain.Entities.Membership>> GetByMemberAsync(int memberId, CancellationToken ct = default);

    Task<int?> GetMemberIdByIdAsync(int id, CancellationToken ct = default);

    Task<SCMS.Domain.Entities.Membership?> GetByIdForUpdateAsync(int id, CancellationToken ct = default);

    Task<List<SCMS.Domain.Entities.Membership>> GetQueuedAfterAsync(
        int memberId,
        DateOnly afterDate,
        int excludeId,
        CancellationToken ct = default);

    Task<bool> HasPendingMembershipOrderAsync(int memberId, CancellationToken ct = default);

    Task<User?> GetMemberUserAsync(int memberId, CancellationToken ct = default);

    /// <summary>
    /// BR-13: loads a member user regardless of account status (ACTIVE, PENDING_ACTIVATION, LOCKED) for check-in.
    /// </summary>
    Task<User?> GetMemberForCheckInAsync(int memberId, CancellationToken ct = default);

    void Add(SCMS.Domain.Entities.Membership membership);

    void AddOrder(Order order);

    void AddAdjustment(MembershipAdjustment adjustment);

    void AddAuditLog(AuditLog log);

    void AddNotification(Notification notification) { }
}
