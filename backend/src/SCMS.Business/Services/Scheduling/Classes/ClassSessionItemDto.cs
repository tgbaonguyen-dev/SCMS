using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Scheduling.Classes;

public class ClassSessionItemDto
{
    public int Id { get; init; }
    public short SeqNo { get; init; }
    public DateTime StartsAt { get; init; }
    public DateTime EndsAt { get; init; }
    public int RoomId { get; init; }
    public string RoomName { get; init; } = string.Empty;
    public int CoachId { get; init; }
    public string CoachName { get; init; } = string.Empty;
    public bool IsSubstitute { get; init; }
    public string Status { get; init; } = string.Empty;
    public string? CancelReason { get; init; }

    public static ClassSessionItemDto From(Session s)
    {
        return new ClassSessionItemDto
        {
            Id = s.Id,
            SeqNo = s.SeqNo,
            StartsAt = s.StartsAt,
            EndsAt = s.EndsAt,
            RoomId = s.RoomId,
            RoomName = s.Room?.Name ?? string.Empty,
            CoachId = s.CoachId,
            CoachName = s.Coach?.FullName ?? string.Empty,
            IsSubstitute = s.IsSubstitute,
            Status = s.Status,
            CancelReason = s.CancelReason
        };
    }
}
