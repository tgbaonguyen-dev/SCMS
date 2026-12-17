namespace SCMS.Business.Services.Support;

public class CreateSupportTicketRequest
{
    public List<TicketImageDto> Images { get; set; } = [];
    public int? OwnerId { get; set; }
    public string Category { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public int? RoomId { get; set; }
    public int? EquipmentId { get; set; }
}
