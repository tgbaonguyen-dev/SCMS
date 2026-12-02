using SCMS.Business.Services.Membership.Memberships;

namespace SCMS.Business.Services.Interfaces;

public interface IMembershipService
{
    Task<MemberMembershipsResponse> GetMyMembershipsAsync(CancellationToken ct = default);

    Task<MembershipPreviewDto> PreviewAsync(PreviewMembershipRequest request, CancellationToken ct = default);

    Task<PurchaseMembershipResultDto> PurchaseAsync(PurchaseMembershipRequest request, CancellationToken ct = default);

    Task<MembershipItemDto> AdjustDaysAsync(int id, AdjustMembershipDaysRequest request, CancellationToken ct = default);
}
