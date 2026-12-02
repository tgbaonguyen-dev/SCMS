using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog.Closures;

public class AffectedSessionDto
{
    public int SessionId { get; init; }
    public int ClassId { get; init; }
    public string ClassName { get; init; } = string.Empty;
    public short SeqNo { get; init; }
    public DateTime StartsAt { get; init; }
    public DateTime EndsAt { get; init; }
    public int RoomId { get; init; }
    public string RoomName { get; init; } = string.Empty;
    public int CoachId { get; init; }
    public string CoachName { get; init; } = string.Empty;
    public int EnrolledCount { get; init; }

    public static AffectedSessionDto From(Session session)
    {
        return new AffectedSessionDto
        {
            SessionId = session.Id,
            ClassId = session.ClassId,
            ClassName = session.Class.Name,
            SeqNo = session.SeqNo,
            StartsAt = session.StartsAt,
            EndsAt = session.EndsAt,
            RoomId = session.RoomId,
            RoomName = session.Room.Name,
            CoachId = session.CoachId,
            CoachName = session.Coach.FullName,
            EnrolledCount = session.Class.Enrollments.Count
        };
    }
}
