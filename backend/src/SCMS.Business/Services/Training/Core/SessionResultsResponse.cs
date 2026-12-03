namespace SCMS.Business.Services.Training.Core;

public class SessionResultsResponse
{
    public int SessionId { get; init; }
    public bool IsEditable { get; init; }
    public IReadOnlyList<SessionResultItemDto> Items { get; init; } = [];
}
