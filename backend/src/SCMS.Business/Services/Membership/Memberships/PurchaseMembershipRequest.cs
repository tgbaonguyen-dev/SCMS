namespace SCMS.Business.Services.Membership.Memberships;

public class PurchaseMembershipRequest
{
    public int? MemberId { get; set; }
    public int PlanId { get; set; }
    public string? PaymentMethod { get; set; }
}
