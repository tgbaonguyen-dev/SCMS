namespace SCMS.Business.Services.Training.Core;

public class SessionAttendanceResponse
{
    public int SessionId { get; init; }
    public bool IsEditable { get; init; }
    public IReadOnlyList<SessionAttendanceItemDto> Items { get; init; } = [];
}
