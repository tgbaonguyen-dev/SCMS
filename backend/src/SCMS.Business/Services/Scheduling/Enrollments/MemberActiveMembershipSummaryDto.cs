namespace SCMS.Business.Services.Scheduling.Enrollments;

public class MemberActiveMembershipSummaryDto
{
    public int MembershipId { get; init; }
    public string PlanName { get; init; } = string.Empty;
    public DateOnly StartDate { get; init; }
    public DateOnly EndDate { get; init; }
    public string Status { get; init; } = string.Empty;
}
