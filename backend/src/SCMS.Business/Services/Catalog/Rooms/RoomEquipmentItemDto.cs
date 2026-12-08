using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog.Rooms;

public class RoomEquipmentItemDto
{
    public int EquipmentId { get; init; }
    public string EquipmentName { get; init; } = string.Empty;
    public string Category { get; init; } = string.Empty;
    public string Unit { get; init; } = string.Empty;
    public int TotalQty { get; init; }
    public int BrokenQty { get; init; }

    public static RoomEquipmentItemDto From(RoomEquipment roomEquipment)
    {
        return new RoomEquipmentItemDto
        {
            EquipmentId = roomEquipment.EquipmentId,
            EquipmentName = roomEquipment.Equipment.Name,
            Category = roomEquipment.Equipment.GroupName,
            Unit = roomEquipment.Equipment.Unit,
            TotalQty = roomEquipment.TotalQty,
            BrokenQty = roomEquipment.BrokenQty
        };
    }
}
