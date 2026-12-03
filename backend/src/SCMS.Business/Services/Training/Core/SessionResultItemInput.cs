namespace SCMS.Business.Services.Training.Core;

public class SessionResultItemInput
{
    public int MemberId { get; set; }
    public short CompletionLevel { get; set; }
    public string? Notes { get; set; }
    public List<SessionResultMetricDto>? Metrics { get; set; }
}
