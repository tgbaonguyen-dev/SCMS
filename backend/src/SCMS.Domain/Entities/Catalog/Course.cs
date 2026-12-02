using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Course
{
    public int Id { get; set; }

    public int SportId { get; set; }

    public string Name { get; set; } = null!;

    public string? Level { get; set; }

    public short StandardSessions { get; set; }

    public short? MinCapacity { get; set; }

    public string LearningOutcome { get; set; } = null!;

    public string Syllabus { get; set; } = null!;

    public long SuggestedPrice { get; set; }

    public string Status { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public DateTime? DeletedAt { get; set; }

    public virtual ICollection<Class> Classes { get; set; } = new List<Class>();

    public virtual Sport Sport { get; set; } = null!;
}
