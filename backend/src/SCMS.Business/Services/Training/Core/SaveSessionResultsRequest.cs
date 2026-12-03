namespace SCMS.Business.Services.Training.Core;

public class SaveSessionResultsRequest
{
    public List<SessionResultItemInput> Items { get; set; } = [];
    public string? OverrideReason { get; set; }
}
