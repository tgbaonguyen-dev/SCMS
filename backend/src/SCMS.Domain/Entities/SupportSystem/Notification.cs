using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Notification
{
    public long Id { get; set; }

    public int UserId { get; set; }

    public string EventType { get; set; } = null!;

    public string Title { get; set; } = null!;

    public string Content { get; set; } = null!;

    public string? Link { get; set; }

    public DateTime? ReadAt { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual User User { get; set; } = null!;
}
