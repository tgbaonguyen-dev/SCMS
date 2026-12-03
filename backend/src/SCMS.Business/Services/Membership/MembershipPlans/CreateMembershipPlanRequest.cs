namespace SCMS.Business.Services.Membership.MembershipPlans;

public class CreateMembershipPlanRequest
{
    public string Name { get; set; } = string.Empty;
    public long Price { get; set; }
    public short DurationDays { get; set; }
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
}
