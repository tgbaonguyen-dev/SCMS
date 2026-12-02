using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class TrainingPlanVersion
{
    public int Id { get; set; }

    public int PlanId { get; set; }

    public int VersionNo { get; set; }

    public string Title { get; set; } = null!;

    public string Content { get; set; } = null!;

    public DateOnly EffectiveFrom { get; set; }

    public DateOnly EffectiveTo { get; set; }

    public int CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual User CreatedByNavigation { get; set; } = null!;

    public virtual TrainingPlan Plan { get; set; } = null!;
}
