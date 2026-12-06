using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class AiRecommendation
{
    public int Id { get; set; }

    public int CoachId { get; set; }

    public int ClassId { get; set; }

    public int? MemberId { get; set; }

    public string? RequestNote { get; set; }

    public string ContextSnapshot { get; set; } = null!;

    public string Status { get; set; } = null!;

    public string? Result { get; set; }

    public string? ErrorMessage { get; set; }

    public bool CountsTowardLimit { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? CompletedAt { get; set; }

    public int? AppliedPlanId { get; set; }

    public DateTime? AppliedAt { get; set; }

    public virtual TrainingPlan? AppliedPlan { get; set; }

    public virtual Class Class { get; set; } = null!;

    public virtual User Coach { get; set; } = null!;

    public virtual User? Member { get; set; }
}
