using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Scheduling.Classes;

public class ClassRosterItemDto
{
    public int EnrollmentId { get; init; }
    public int MemberId { get; init; }
    public string MemberName { get; init; } = string.Empty;
    public string? MemberCode { get; init; }
    public string Status { get; init; } = string.Empty;
    public bool? HasHealthFlag { get; init; }
    public string? InjuryNote { get; init; }

    public static ClassRosterItemDto From(Enrollment e, bool includeHealthInfo)
    {
        return new ClassRosterItemDto
        {
            EnrollmentId = e.Id,
            MemberId = e.MemberId,
            MemberName = e.Member?.FullName ?? string.Empty,
            MemberCode = e.Member?.MemberProfile?.MemberCode,
            Status = e.Status,
            HasHealthFlag = includeHealthInfo ? e.Member?.MemberProfile?.HasHealthFlag : null,
            InjuryNote = includeHealthInfo ? e.Member?.MemberProfile?.InjuryNote : null
        };
    }
}
