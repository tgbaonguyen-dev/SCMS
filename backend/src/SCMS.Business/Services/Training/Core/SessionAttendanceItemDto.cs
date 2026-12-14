namespace SCMS.Business.Services.Training.Core;

public class SessionAttendanceItemDto
{
    public int MemberId { get; init; }
    public string MemberName { get; init; } = string.Empty;
    public string? MemberCode { get; init; }
    public string? AvatarUrl { get; init; }
    public string? Status { get; init; }
    public DateTime? RecordedAt { get; init; }
}
