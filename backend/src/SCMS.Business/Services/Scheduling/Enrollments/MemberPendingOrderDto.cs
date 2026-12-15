namespace SCMS.Business.Services.Scheduling.Enrollments;

public class MemberPendingOrderDto
{
    public int OrderId { get; init; }
    public int? EnrollmentId { get; init; }
    public string OrderCode { get; init; } = string.Empty;
    public string OrderType { get; init; } = string.Empty;
    public long Amount { get; init; }
    public DateTime ExpiresAt { get; init; }
    public string TargetName { get; init; } = string.Empty;
}
