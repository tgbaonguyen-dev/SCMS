namespace SCMS.Business.Services.Catalog.Closures;

public class CreateRoomClosureRequest
{
    public bool StartNow { get; set; }
    public int RoomId { get; set; }
    public string ClosureType { get; set; } = string.Empty;
    public DateTime StartsAt { get; set; }
    public DateTime EndsAt { get; set; }
    public string? Reason { get; set; }
    public List<SessionClosureActionInput> SessionActions { get; set; } = [];
}
