namespace SCMS.Business.Services.Scheduling.Classes;

public class ScheduleSlotDto
{
    public short SeqNo { get; init; }
    public DateOnly Date { get; init; }
    public DateTime StartsAt { get; init; }
    public DateTime EndsAt { get; init; }
}
