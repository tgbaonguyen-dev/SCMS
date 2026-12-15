using System.Text.Json;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Profiles;

internal static class HealthDeclaration
{
    internal const int PregnancyQuestionIndex = 7;

    internal static void Apply(MemberProfile profile, List<bool?> answers, string? note, DateTime now)
    {
        List<bool?> normalized = [.. answers];
        if (!string.Equals(profile.Gender, "FEMALE", StringComparison.OrdinalIgnoreCase))
        {
            normalized[PregnancyQuestionIndex] = null;
        }

        profile.HealthAnswers = JsonSerializer.Serialize(normalized);
        profile.HasHealthFlag = normalized.Contains(true);
        profile.HealthNote = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        profile.HealthDeclaredAt = now;
    }
}
