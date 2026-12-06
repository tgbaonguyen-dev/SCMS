namespace SCMS.Business.Services.Catalog.Closures;

public class SessionClosureActionInput
{
    public int SessionId { get; set; }
    public string Action { get; set; } = string.Empty;
    public DateTime? NewStartsAt { get; set; }
    public DateTime? NewEndsAt { get; set; }
    public int? NewRoomId { get; set; }
    public bool IsEmergency { get; set; }
    public string? Reason { get; set; }
}
