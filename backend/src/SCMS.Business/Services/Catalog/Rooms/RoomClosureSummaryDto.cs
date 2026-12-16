using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog.Rooms;

public class RoomClosureSummaryDto
{
    public int Id { get; init; }
    public string ClosureType { get; init; } = string.Empty;
    public DateTime StartsAt { get; init; }
    public DateTime EndsAt { get; init; }
    public string? Note { get; init; }
    public string Status { get; init; } = string.Empty;

    public static RoomClosureSummaryDto From(RoomClosure closure, string roleCode)
    {
        return new RoomClosureSummaryDto
        {
            Id = closure.Id,
            ClosureType = closure.ClosureType,
            StartsAt = closure.StartsAt,
            EndsAt = closure.EndsAt,
            Note = roleCode == RoleCodes.Manager ? closure.Note : null,
            Status = closure.Status
        };
    }
}
