namespace SCMS.Business.Services.Membership.Memberships;

public class MembershipPreviewDto
{
    public DateOnly StartDate { get; init; }
    public DateOnly EndDate { get; init; }
    public long Price { get; init; }
    public int TotalRemainingDays { get; init; }
    public bool Exceeds180DayCap { get; init; }
}
