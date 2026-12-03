namespace SCMS.Business.Services.Scheduling.Classes;

public class ScheduleConflictDto
{
    public short SeqNo { get; init; }
    public DateTime StartsAt { get; init; }
    public DateTime EndsAt { get; init; }
    public string ConflictType { get; init; } = string.Empty;
    public string Detail { get; init; } = string.Empty;
}
