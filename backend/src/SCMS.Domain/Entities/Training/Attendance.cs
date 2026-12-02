using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Attendance
{
    public int Id { get; set; }

    public int SessionId { get; set; }

    public int MemberId { get; set; }

    public string Status { get; set; } = null!;

    public int RecordedBy { get; set; }

    public DateTime RecordedAt { get; set; }

    public virtual User Member { get; set; } = null!;

    public virtual User RecordedByNavigation { get; set; } = null!;

    public virtual Session Session { get; set; } = null!;
}
