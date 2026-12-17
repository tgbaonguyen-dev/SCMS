using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Support;

public class SupportTicketDetailDto
{
    public IReadOnlyList<TicketImageDto> Images { get; init; } = [];
    public int Id { get; init; }
    public int OwnerId { get; init; }
    public string OwnerName { get; init; } = string.Empty;
    public string Category { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Content { get; init; } = string.Empty;
    public int? RoomId { get; init; }
    public string? RoomName { get; init; }
    public int? EquipmentId { get; init; }
    public string? EquipmentName { get; init; }
    public string Status { get; init; } = string.Empty;
    public IReadOnlyList<SupportTicketReplyDto> Replies { get; init; } = [];
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }

    public static SupportTicketDetailDto From(SupportTicket t)
    {
        return new SupportTicketDetailDto
        {
            Images = t.Images.OrderBy(i => i.Position)
                .Select(i => new TicketImageDto(i.ContentType, i.Content)).ToList(),
            Id = t.Id,
            OwnerId = t.OwnerId,
            OwnerName = t.Owner?.FullName ?? string.Empty,
            Category = t.Category,
            Title = t.Title,
            Content = t.Content,
            RoomId = t.RoomId,
            RoomName = t.Room?.Name,
            EquipmentId = t.EquipmentId,
            EquipmentName = t.Equipment?.Name,
            Status = t.Status,
            Replies = t.SupportTicketReplies
                .OrderBy(r => r.CreatedAt)
                .Select(SupportTicketReplyDto.From)
                .ToList(),
            CreatedAt = t.CreatedAt,
            UpdatedAt = t.UpdatedAt
        };
    }
}
