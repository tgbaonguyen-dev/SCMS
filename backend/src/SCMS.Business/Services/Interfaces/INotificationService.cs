using SCMS.Business.Services.Notifications;

namespace SCMS.Business.Services.Interfaces;

public interface INotificationService
{
    Task<NotificationPagedResponse> GetMyNotificationsAsync(
        bool unreadOnly,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task MarkReadAsync(long id, CancellationToken ct = default);

    Task MarkAllReadAsync(CancellationToken ct = default);
}
