using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Support;

public class SupportTicketListItemDto
{
    public int Id { get; init; }
    public int OwnerId { get; init; }
    public string OwnerName { get; init; } = string.Empty;
    public string Category { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public int? RoomId { get; init; }
    public string? RoomName { get; init; }
    public int? EquipmentId { get; init; }
    public string? EquipmentName { get; init; }
    public string Status { get; init; } = string.Empty;
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }

    public static SupportTicketListItemDto From(SupportTicket t)
    {
        return new SupportTicketListItemDto
        {
            Id = t.Id,
            OwnerId = t.OwnerId,
            OwnerName = t.Owner?.FullName ?? string.Empty,
            Category = t.Category,
            Title = t.Title,
            RoomId = t.RoomId,
            RoomName = t.Room?.Name,
            EquipmentId = t.EquipmentId,
            EquipmentName = t.Equipment?.Name,
            Status = t.Status,
            CreatedAt = t.CreatedAt,
            UpdatedAt = t.UpdatedAt
        };
    }
}
