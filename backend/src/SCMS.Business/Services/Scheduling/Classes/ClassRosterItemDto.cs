using SCMS.Business.Common.Time;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Scheduling.Classes;

public class ClassRosterItemDto
{
    public int EnrollmentId { get; init; }
    public int MemberId { get; init; }
    public string MemberName { get; init; } = string.Empty;
    public string? MemberCode { get; init; }
    public string Status { get; init; } = string.Empty;
    public string? Gender { get; init; }
    public int? Age { get; init; }

    // Training goal, health flags and AI consent are member-sensitive fields: only the assigned Coach,
    // substitute Coach on teaching day, and Managers see them.
    public string? TrainingGoal { get; init; }
    public bool? HasHealthFlag { get; init; }
    public string? InjuryNote { get; init; }
    public bool? AiConsent { get; init; }

    public static ClassRosterItemDto From(
        Enrollment e,
        bool includeHealthInfo,
        bool? includeHealthFlag = null,
        bool? includeInjuryNote = null)
    {
        bool showHealthFlag = includeHealthFlag ?? includeHealthInfo;
        bool showInjuryNote = includeInjuryNote ?? includeHealthInfo;

        return new ClassRosterItemDto
        {
            EnrollmentId = e.Id,
            MemberId = e.MemberId,
            MemberName = e.Member?.FullName ?? string.Empty,
            MemberCode = e.Member?.MemberProfile?.MemberCode,
            Status = e.Status,
            Gender = e.Member?.MemberProfile?.Gender,
            Age = e.Member?.MemberProfile == null
                ? null
                : ScheduleTimeHelper.CalculateAge(e.Member.MemberProfile.DateOfBirth, ScheduleTimeHelper.TodayVietnam()),
            TrainingGoal = includeHealthInfo ? e.Member?.MemberProfile?.TrainingGoal : null,
            HasHealthFlag = showHealthFlag ? e.Member?.MemberProfile?.HasHealthFlag : null,
            InjuryNote = showInjuryNote ? e.Member?.MemberProfile?.InjuryNote : null,
            AiConsent = includeHealthInfo ? e.Member?.MemberProfile?.AiConsent : null
        };
    }
}
