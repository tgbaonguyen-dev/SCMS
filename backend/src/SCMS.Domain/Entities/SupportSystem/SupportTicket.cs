using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class SupportTicket
{
    public int Id { get; set; }

    public int OwnerId { get; set; }

    public int CreatedBy { get; set; }

    public string Category { get; set; } = null!;

    public string Title { get; set; } = null!;

    public string Content { get; set; } = null!;

    public int? RoomId { get; set; }

    public int? EquipmentId { get; set; }

    public string Status { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public virtual User CreatedByNavigation { get; set; } = null!;

    public virtual Equipment? Equipment { get; set; }

    public virtual User Owner { get; set; } = null!;

    public virtual Room? Room { get; set; }

    public List<SupportTicketImage> Images { get; set; } = [];

    public virtual ICollection<SupportTicketReply> SupportTicketReplies { get; set; } = new List<SupportTicketReply>();
}
