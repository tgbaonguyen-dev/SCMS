using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Membership;

public interface IMembershipPlanRepository
{
    Task<(IReadOnlyList<(MembershipPlan Plan, int SoldCount)> Items, int TotalCount)> GetPagedAsync(
        string? search,
        bool includeInactive,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<IReadOnlyList<MembershipPlan>> GetPublicActiveAsync(CancellationToken ct = default);

    Task<(MembershipPlan Plan, int SoldCount)?> GetByIdWithSoldCountAsync(int id, CancellationToken ct = default);

    /// <summary>Read-only (AsNoTracking) lookup of a plan that is not deleted.</summary>
    Task<MembershipPlan?> GetByIdAsync(int id, CancellationToken ct = default);

    /// <summary>Tracked lookup used when the plan is going to be modified.</summary>
    Task<MembershipPlan?> GetByIdForUpdateAsync(int id, CancellationToken ct = default);

    Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default);

    Task<bool> HasEverBeenSoldAsync(int planId, CancellationToken ct = default);

    Task<int> CountSoldAsync(int planId, CancellationToken ct = default);

    void Add(MembershipPlan plan);

    void AddAuditLog(AuditLog log);
}
