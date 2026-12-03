namespace SCMS.Business.Services.Membership.CheckIns;

public class CheckInResultDto
{
    public long CheckInId { get; init; }
    public int MemberId { get; init; }
    public string MemberName { get; init; } = string.Empty;
    public DateTime CheckedInAt { get; init; }
    public string MembershipStatus { get; init; } = string.Empty;
    public DateOnly? ExpiresOn { get; init; }
}
