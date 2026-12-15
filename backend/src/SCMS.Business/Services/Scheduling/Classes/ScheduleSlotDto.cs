namespace SCMS.Business.Services.Scheduling.Classes;

public class ScheduleSlotDto
{
    public short SeqNo { get; init; }
    public DateOnly Date { get; init; }
    public DateTime StartsAt { get; set; }
    public DateTime EndsAt { get; set; }
    public int RoomId { get; set; }
    public string? RoomName { get; set; }
}
