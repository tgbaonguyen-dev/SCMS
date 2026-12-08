using System.Text.Json;
using SCMS.Business.Common.Time;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Training.Core;

/// <summary>
/// Member card a coach opens from the class roster (UC45 step 1, FR-4.8).
/// Contact details (email, phone) are intentionally not exposed.
/// </summary>
public class ClassMemberProfileDto
{
    public int ClassId { get; init; }
    public int MemberId { get; init; }
    public string FullName { get; init; } = string.Empty;
    public string? MemberCode { get; init; }
    public string? Gender { get; init; }
    public int? BirthYear { get; init; }
    public int? Age { get; init; }
    public string? TrainingGoal { get; init; }
    public string? InjuryNote { get; init; }
    public bool HasHealthFlag { get; init; }

    // The 9 PAR-Q+ answers in question order (true = "Có", false = "Không", null = unanswered);
    // the array itself is null when the member has not declared yet.
    public IReadOnlyList<bool?>? HealthDeclaration { get; init; }
    public string? HealthNote { get; init; }

    public static ClassMemberProfileDto From(
        Enrollment enrollment,
        bool includeInjury = true,
        bool includeHealth = true)
    {
        MemberProfile? profile = enrollment.Member?.MemberProfile;
        return new ClassMemberProfileDto
        {
            ClassId = enrollment.ClassId,
            MemberId = enrollment.MemberId,
            FullName = enrollment.Member?.FullName ?? string.Empty,
            MemberCode = profile?.MemberCode,
            Gender = profile?.Gender,
            BirthYear = profile?.DateOfBirth.Year,
            Age = profile == null ? null : ScheduleTimeHelper.CalculateAge(profile.DateOfBirth, ScheduleTimeHelper.TodayVietnam()),
            TrainingGoal = profile?.TrainingGoal,
            InjuryNote = includeInjury ? profile?.InjuryNote : null,
            HasHealthFlag = includeHealth && (profile?.HasHealthFlag ?? false),
            HealthDeclaration = includeHealth ? ReadHealthAnswers(profile?.HealthAnswers) : null,
            HealthNote = includeHealth ? profile?.HealthNote : null
        };
    }

    private static IReadOnlyList<bool?>? ReadHealthAnswers(string? healthAnswers)
    {
        if (string.IsNullOrWhiteSpace(healthAnswers))
        {
            return null;
        }

        // Stored as a JSON array of nullable booleans by ProfileService (UC07).
        return JsonSerializer.Deserialize<List<bool?>>(healthAnswers);
    }
}
