using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class ProgressNote
{
    public int Id { get; set; }

    public int ClassId { get; set; }

    public int MemberId { get; set; }

    public int CoachId { get; set; }

    public string Content { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    public DateTime? UpdatedAt { get; set; }

    public DateTime? DeletedAt { get; set; }

    public virtual Class Class { get; set; } = null!;

    public virtual User Coach { get; set; } = null!;

    public virtual User Member { get; set; } = null!;
}
