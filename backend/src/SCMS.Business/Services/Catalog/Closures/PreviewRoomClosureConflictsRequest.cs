namespace SCMS.Business.Services.Catalog.Closures;

public class PreviewRoomClosureConflictsRequest
{
    public bool StartNow { get; set; }
    public int RoomId { get; set; }
    public DateTime StartsAt { get; set; }
    public DateTime EndsAt { get; set; }
}
