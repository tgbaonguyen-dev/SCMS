using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog.Rooms;

public class RoomListItemDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string RoomType { get; init; } = string.Empty;
    public short Capacity { get; init; }
    public decimal? AreaM2 { get; init; }
    public string? Location { get; init; }
    public string? Description { get; init; }
    public IReadOnlyList<string> ImageUrls { get; init; } = [];
    public string Status { get; init; } = string.Empty;
    public IReadOnlyList<RoomSportItemDto> Sports { get; init; } = [];
    public IReadOnlyList<RoomEquipmentItemDto> Equipments { get; init; } = [];
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }

    public static RoomListItemDto From(Room room)
    {
        return new RoomListItemDto
        {
            Id = room.Id,
            Name = room.Name,
            RoomType = room.RoomType,
            Capacity = room.Capacity,
            AreaM2 = room.AreaM2,
            Location = room.Location,
            Description = room.Description,
            ImageUrls = room.ImageUrls ?? [],
            Status = room.Status,
            Sports = room.Sports
                .OrderBy(s => s.Name)
                .Select(RoomSportItemDto.From)
                .ToList(),
            Equipments = room.RoomEquipments
                .OrderBy(re => re.Equipment.Name)
                .Select(RoomEquipmentItemDto.From)
                .ToList(),
            CreatedAt = room.CreatedAt,
            UpdatedAt = room.UpdatedAt
        };
    }
}
