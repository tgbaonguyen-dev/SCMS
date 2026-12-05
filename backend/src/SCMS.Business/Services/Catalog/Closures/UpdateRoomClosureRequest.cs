namespace SCMS.Business.Services.Catalog.Closures;

public class UpdateRoomClosureRequest
{
    public string ClosureType { get; set; } = string.Empty;
    public DateTime StartsAt { get; set; }
    public DateTime EndsAt { get; set; }
    public string? Reason { get; set; }
}
