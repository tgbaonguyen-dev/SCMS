using SCMS.Business.Services.Training.Core;

namespace SCMS.Business.Services.Training.Extended;

public class MemberSessionResultSummaryDto
{
    public int SessionId { get; init; }
    public short SeqNo { get; init; }
    public DateTime StartsAt { get; init; }
    public short CompletionLevel { get; init; }
    public string? Notes { get; init; }
    public IReadOnlyList<SessionResultMetricDto> Metrics { get; init; } = [];
}
