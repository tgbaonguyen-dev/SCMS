namespace SCMS.Business.Services.Scheduling.Sessions;

public class CreateSessionRequest
{
    public int ClassId { get; set; }
    public int RoomId { get; set; }
    public int CoachId { get; set; }
    public DateTime StartsAt { get; set; }
    public DateTime EndsAt { get; set; }
    public string SessionType { get; set; } = string.Empty;
    public int? MakeupForSessionId { get; set; }
    public bool CancelOriginal { get; set; }
    public bool IsEmergency { get; set; }
    public string? Reason { get; set; }
}
