namespace SCMS.Business.Services.Membership.Memberships;

public class PurchaseMembershipResultDto
{
    public int MembershipId { get; init; }
    public int OrderId { get; init; }
    public string OrderCode { get; init; } = string.Empty;
    public long Amount { get; init; }
    public DateOnly StartDate { get; init; }
    public DateOnly EndDate { get; init; }
    public DateTime ExpiresAt { get; init; }
    public string Status { get; init; } = string.Empty;
}
