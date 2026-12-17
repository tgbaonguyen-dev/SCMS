using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog.Closures;

public class RoomClosureDto
{
    public int Id { get; init; }
    public int RoomId { get; init; }
    public string RoomName { get; init; } = string.Empty;
    public string ClosureType { get; init; } = string.Empty;
    public DateTime StartsAt { get; init; }
    public DateTime EndsAt { get; init; }
    public string? Reason { get; init; }
    public string Status { get; init; } = string.Empty;
    public int CreatedBy { get; init; }
    public DateTime CreatedAt { get; init; }
    public int PendingAffectedSessionCount { get; init; }

    public static RoomClosureDto From(RoomClosure closure, string roomName, int pendingAffectedSessionCount, string roleCode)
    {
        return new RoomClosureDto
        {
            Id = closure.Id,
            RoomId = closure.RoomId,
            RoomName = roomName,
            ClosureType = closure.ClosureType,
            StartsAt = closure.StartsAt,
            EndsAt = closure.EndsAt,
            Reason = roleCode == RoleCodes.Manager ? closure.Note : null,
            Status = closure.Status,
            CreatedBy = closure.CreatedBy,
            CreatedAt = closure.CreatedAt,
            PendingAffectedSessionCount = pendingAffectedSessionCount
        };
    }
}
