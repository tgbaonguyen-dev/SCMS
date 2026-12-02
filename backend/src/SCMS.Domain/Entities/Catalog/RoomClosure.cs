using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class RoomClosure
{
    public int Id { get; set; }

    public int RoomId { get; set; }

    public DateTime StartsAt { get; set; }

    public DateTime EndsAt { get; set; }

    public string ClosureType { get; set; } = null!;

    public string? Note { get; set; }

    public string Status { get; set; } = null!;

    public int CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual User CreatedByNavigation { get; set; } = null!;

    public virtual Room Room { get; set; } = null!;
}
