namespace SCMS.Business.Services.Profiles;

public class UpdateMemberProfileRequest
{
    public string FullName { get; set; } = string.Empty;
    public DateOnly? DateOfBirth { get; set; }
    public string? Gender { get; set; }
    public string? Phone { get; set; }
    public string? AvatarUrl { get; set; }
    public string? TrainingGoal { get; set; }
    public string? InjuryNotes { get; set; }
    public string? EmergencyContactName { get; set; }
    public string? EmergencyContactPhone { get; set; }
    public bool AiConsent { get; set; }
    public List<bool?>? HealthDeclaration { get; set; }
    public string? HealthNote { get; set; }
}
