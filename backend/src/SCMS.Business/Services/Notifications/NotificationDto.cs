using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Notifications;

public class NotificationDto
{
    public long Id { get; init; }
    public string EventType { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string Content { get; init; } = string.Empty;
    public string? Link { get; init; }
    public bool IsRead { get; init; }
    public DateTime? ReadAt { get; init; }
    public DateTime CreatedAt { get; init; }

    public static NotificationDto From(Notification n)
    {
        return new NotificationDto
        {
            Id = n.Id,
            EventType = n.EventType,
            Title = n.Title,
            Content = n.Content,
            Link = n.Link,
            IsRead = n.ReadAt.HasValue,
            ReadAt = n.ReadAt,
            CreatedAt = n.CreatedAt
        };
    }
}
