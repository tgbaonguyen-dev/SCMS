using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class CheckIn
{
    public long Id { get; set; }

    public int MemberId { get; set; }

    public DateTime CheckedInAt { get; set; }

    public int RecordedBy { get; set; }

    public virtual User Member { get; set; } = null!;

    public virtual User RecordedByNavigation { get; set; } = null!;
}
