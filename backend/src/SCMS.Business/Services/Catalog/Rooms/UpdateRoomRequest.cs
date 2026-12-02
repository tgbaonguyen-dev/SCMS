namespace SCMS.Business.Services.Catalog.Rooms;

public class UpdateRoomRequest
{
    public string Name { get; set; } = string.Empty;
    public string RoomType { get; set; } = string.Empty;
    public short Capacity { get; set; }
    public decimal? AreaM2 { get; set; }
    public string? Location { get; set; }
    public string? Description { get; set; }
    public List<string>? ImageUrls { get; set; }
    public List<int> SportIds { get; set; } = [];
    public string Status { get; set; } = string.Empty;
}
