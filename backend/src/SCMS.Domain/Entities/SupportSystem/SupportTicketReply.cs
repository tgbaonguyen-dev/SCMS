using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class SupportTicketReply
{
    public int Id { get; set; }

    public int TicketId { get; set; }

    public int AuthorId { get; set; }

    public string Content { get; set; } = null!;

    public string? StatusAfter { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual User Author { get; set; } = null!;

    public virtual SupportTicket Ticket { get; set; } = null!;
}
