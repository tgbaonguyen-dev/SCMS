using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class TrainingPlan
{
    public int Id { get; set; }

    public int ClassId { get; set; }

    public int? MemberId { get; set; }

    public int CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? DeletedAt { get; set; }

    public virtual Class Class { get; set; } = null!;

    public virtual User CreatedByNavigation { get; set; } = null!;

    public virtual User? Member { get; set; }

    public virtual ICollection<AiRecommendation> AiRecommendations { get; set; } = new List<AiRecommendation>();

    public virtual ICollection<TrainingPlanVersion> TrainingPlanVersions { get; set; } = new List<TrainingPlanVersion>();
}
