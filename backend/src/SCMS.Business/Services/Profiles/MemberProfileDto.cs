using System.Text.Json;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Profiles;

public class MemberProfileDto
{
    public int UserId { get; init; }
    public string Email { get; init; } = string.Empty;
    public string FullName { get; init; } = string.Empty;
    public string? Phone { get; init; }
    public string MemberCode { get; init; } = string.Empty;
    public DateOnly DateOfBirth { get; init; }
    public string Gender { get; init; } = string.Empty;
    public string? AvatarUrl { get; init; }
    public string? TrainingGoal { get; init; }
    public string? InjuryNotes { get; init; }
    public string? EmergencyContactName { get; init; }
    public string? EmergencyContactPhone { get; init; }
    public bool AiConsent { get; init; }
    public IReadOnlyList<bool?>? HealthDeclaration { get; init; }
    public bool HasHealthFlag { get; init; }
    public string? HealthNote { get; init; }
    public DateTime? HealthDeclaredAt { get; init; }

    public static MemberProfileDto From(User user)
    {
        MemberProfile p = user.MemberProfile!;
        List<bool?>? answers = null;
        if (!string.IsNullOrWhiteSpace(p.HealthAnswers))
        {
            answers = JsonSerializer.Deserialize<List<bool?>>(p.HealthAnswers);
        }

        return new MemberProfileDto
        {
            UserId = user.Id,
            Email = user.Email,
            FullName = user.FullName,
            Phone = user.Phone,
            MemberCode = p.MemberCode,
            DateOfBirth = p.DateOfBirth,
            Gender = p.Gender,
            AvatarUrl = p.AvatarUrl,
            TrainingGoal = p.TrainingGoal,
            InjuryNotes = p.InjuryNote,
            EmergencyContactName = p.EmergencyContactName,
            EmergencyContactPhone = p.EmergencyContactPhone,
            AiConsent = p.AiConsent,
            HealthDeclaration = answers,
            HasHealthFlag = p.HasHealthFlag,
            HealthNote = p.HealthNote,
            HealthDeclaredAt = p.HealthDeclaredAt
        };
    }
}
