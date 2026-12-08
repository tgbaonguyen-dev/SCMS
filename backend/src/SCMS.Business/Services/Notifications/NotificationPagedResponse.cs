namespace SCMS.Business.Services.Notifications;

public class NotificationPagedResponse
{
    public int UnreadCount { get; init; }
    public IReadOnlyList<NotificationDto> Items { get; init; } = [];
    public int Page { get; init; }
    public int PageSize { get; init; }
    public int TotalCount { get; init; }
}
