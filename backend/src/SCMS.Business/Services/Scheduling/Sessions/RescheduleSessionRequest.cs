namespace SCMS.Business.Services.Scheduling.Sessions;

public class RescheduleSessionRequest
{
    public DateTime NewStartsAt { get; set; }
    public DateTime NewEndsAt { get; set; }
    public int NewRoomId { get; set; }
    public bool IsEmergency { get; set; }
    public string Reason { get; set; } = string.Empty;
}
