namespace SCMS.Business.Services.Membership.Memberships;

public class MemberMembershipsResponse
{
    public int MaxRemainingDays { get; init; }
    public MembershipItemDto? ActiveMembership { get; init; }
    public IReadOnlyList<MembershipItemDto> QueuedMemberships { get; init; } = [];
    public IReadOnlyList<MembershipItemDto> History { get; init; } = [];
}
