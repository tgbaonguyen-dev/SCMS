using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Scheduling.Classes;

public class EligibleRoomDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string RoomType { get; init; } = string.Empty;
    public short Capacity { get; init; }
    public string? Location { get; init; }

    public static EligibleRoomDto From(Room room)
    {
        return new EligibleRoomDto
        {
            Id = room.Id,
            Name = room.Name,
            RoomType = room.RoomType,
            Capacity = room.Capacity,
            Location = room.Location
        };
    }
}
