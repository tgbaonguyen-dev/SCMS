using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class SessionResult
{
    public int Id { get; set; }

    public int SessionId { get; set; }

    public int MemberId { get; set; }

    public short CompletionLevel { get; set; }

    public string? Note { get; set; }

    public string? Metrics { get; set; }

    public int RecordedBy { get; set; }

    public DateTime RecordedAt { get; set; }

    public virtual User Member { get; set; } = null!;

    public virtual User RecordedByNavigation { get; set; } = null!;

    public virtual Session Session { get; set; } = null!;
}
