namespace SCMS.Business.Services.Membership.Memberships;

public class MemberMembershipsResponse
{
    public MembershipItemDto? ActiveMembership { get; init; }
    public IReadOnlyList<MembershipItemDto> QueuedMemberships { get; init; } = [];
    public IReadOnlyList<MembershipItemDto> History { get; init; } = [];
}
