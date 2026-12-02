using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class MemberProfile
{
    public int UserId { get; set; }

    public string MemberCode { get; set; } = null!;

    public DateOnly DateOfBirth { get; set; }

    public string Gender { get; set; } = null!;

    public string? AvatarUrl { get; set; }

    public string? TrainingGoal { get; set; }

    public string? InjuryNote { get; set; }

    public string? HealthAnswers { get; set; }

    public bool HasHealthFlag { get; set; }

    public string? HealthNote { get; set; }

    public DateTime? HealthDeclaredAt { get; set; }

    public string? EmergencyContactName { get; set; }

    public string? EmergencyContactPhone { get; set; }

    public bool AiConsent { get; set; }

    public DateTime? AiConsentAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public virtual User User { get; set; } = null!;
}
