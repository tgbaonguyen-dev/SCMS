namespace SCMS.Business.Services.Scheduling.Enrollments;

public class EnrollmentResultDto
{
    public int EnrollmentId { get; init; }
    public int ClassId { get; init; }
    public string ClassName { get; init; } = string.Empty;
    public int MemberId { get; init; }
    public string Status { get; init; } = string.Empty;
    public int? OrderId { get; init; }
    public string? OrderCode { get; init; }
    public long? Amount { get; init; }
    public DateTime? ExpiresAt { get; init; }
    public long? PriceDiff { get; init; }
    public int? TransferredToEnrollmentId { get; init; }
}
