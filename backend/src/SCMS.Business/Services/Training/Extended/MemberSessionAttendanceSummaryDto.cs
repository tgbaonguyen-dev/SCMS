namespace SCMS.Business.Services.Training.Extended;

public class MemberSessionAttendanceSummaryDto
{
    public int SessionId { get; init; }
    public short SeqNo { get; init; }
    public DateTime StartsAt { get; init; }
    public string Status { get; init; } = string.Empty;
}
