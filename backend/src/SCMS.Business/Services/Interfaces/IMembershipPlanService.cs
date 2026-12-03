using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Membership.MembershipPlans;

namespace SCMS.Business.Services.Interfaces;

public interface IMembershipPlanService
{
    Task<PagedResult<MembershipPlanDto>> GetListAsync(
        string? search,
        bool includeInactive,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<IReadOnlyList<PublicMembershipPlanDto>> GetPublicActiveAsync(CancellationToken ct = default);

    Task<MembershipPlanDto> GetByIdAsync(int id, CancellationToken ct = default);

    Task<MembershipPlanDto> CreateAsync(CreateMembershipPlanRequest request, CancellationToken ct = default);

    Task<MembershipPlanDto> UpdateAsync(int id, UpdateMembershipPlanRequest request, CancellationToken ct = default);

    Task DeleteAsync(int id, CancellationToken ct = default);
}
