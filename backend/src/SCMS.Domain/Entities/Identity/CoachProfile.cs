using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class CoachProfile
{
    public int UserId { get; set; }

    public string? PhotoUrl { get; set; }

    public string? Bio { get; set; }

    public short? YearsExperience { get; set; }

    public string? Specialties { get; set; }

    public List<string>? Certifications { get; set; }

    public DateTime UpdatedAt { get; set; }

    public virtual User User { get; set; } = null!;
}
