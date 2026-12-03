namespace SCMS.Business.Services.Membership.Memberships;

public class AdjustMembershipDaysRequest
{
    public short AddedDays { get; set; }
    public string Reason { get; set; } = string.Empty;
}
