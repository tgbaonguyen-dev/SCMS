using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class ClassReview
{
    public int Id { get; set; }

    public int ClassId { get; set; }

    public int MemberId { get; set; }

    public int CoachId { get; set; }

    public short ClassRating { get; set; }

    public short CoachRating { get; set; }

    public string? Comment { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual Class Class { get; set; } = null!;

    public virtual User Coach { get; set; } = null!;

    public virtual User Member { get; set; } = null!;
}
