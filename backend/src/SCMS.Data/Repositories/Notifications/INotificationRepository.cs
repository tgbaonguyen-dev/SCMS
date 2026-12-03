using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Notifications;

public interface INotificationRepository
{
    Task<(IReadOnlyList<Notification> Items, int TotalCount, int UnreadCount)> GetPagedForUserAsync(
        int userId,
        bool unreadOnly,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<Notification?> GetByIdForUserAsync(long id, int userId, CancellationToken ct = default);

    Task<List<Notification>> GetUnreadForUserAsync(int userId, CancellationToken ct = default);
}
