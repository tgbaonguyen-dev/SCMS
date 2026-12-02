namespace SCMS.Business.Services.Training.Core;

public class SessionResultItemDto
{
    public int MemberId { get; init; }
    public string MemberName { get; init; } = string.Empty;
    public short? CompletionLevel { get; init; }
    public string? Notes { get; init; }
    public IReadOnlyList<SessionResultMetricDto> Metrics { get; init; } = [];
    public DateTime? RecordedAt { get; init; }
}
