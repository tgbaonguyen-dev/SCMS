using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog.Rooms;

public class RoomSportItemDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Status { get; init; } = string.Empty;

    public static RoomSportItemDto From(Sport sport)
    {
        return new RoomSportItemDto
        {
            Id = sport.Id,
            Name = sport.Name,
            Status = sport.Status
        };
    }
}
