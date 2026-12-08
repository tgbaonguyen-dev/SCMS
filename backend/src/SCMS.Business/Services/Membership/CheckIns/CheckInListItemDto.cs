using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Membership.CheckIns;

public class CheckInListItemDto
{
    public long Id { get; init; }
    public int MemberId { get; init; }
    public string MemberName { get; init; } = string.Empty;
    public string? MemberCode { get; init; }
    public DateTime CheckedInAt { get; init; }
    public int RecordedBy { get; init; }
    public string RecordedByName { get; init; } = string.Empty;

    public static CheckInListItemDto From(CheckIn c)
    {
        return new CheckInListItemDto
        {
            Id = c.Id,
            MemberId = c.MemberId,
            MemberName = c.Member?.FullName ?? string.Empty,
            MemberCode = c.Member?.MemberProfile?.MemberCode,
            CheckedInAt = c.CheckedInAt,
            RecordedBy = c.RecordedBy,
            RecordedByName = c.RecordedByNavigation?.FullName ?? string.Empty
        };
    }
}
