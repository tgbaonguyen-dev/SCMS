using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class AuditLog
{
    public long Id { get; set; }

    public int? ActorId { get; set; }

    public string Action { get; set; } = null!;

    public string EntityType { get; set; } = null!;

    public string? EntityId { get; set; }

    public string? EntityCode { get; set; }

    public string? OldValues { get; set; }

    public string? NewValues { get; set; }

    public string? Reason { get; set; }

    public bool IsEmergency { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual User? Actor { get; set; }
}
