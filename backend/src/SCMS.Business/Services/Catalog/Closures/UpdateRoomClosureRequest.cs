namespace SCMS.Business.Services.Catalog.Closures;

public class UpdateRoomClosureRequest
{
    public List<SessionClosureActionInput> SessionActions { get; set; } = [];
    public string ClosureType { get; set; } = string.Empty;
    public DateTime StartsAt { get; set; }
    public DateTime EndsAt { get; set; }
    public string? Reason { get; set; }
}
