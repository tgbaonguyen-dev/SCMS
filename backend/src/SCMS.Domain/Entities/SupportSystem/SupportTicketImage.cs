namespace SCMS.Domain.Entities;

public class SupportTicketImage
{
    public int TicketId { get; set; }
    public int Position { get; set; }
    public string ContentType { get; set; } = string.Empty;
    public byte[] Content { get; set; } = [];
}
