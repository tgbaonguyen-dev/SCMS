namespace SCMS.Business.Services.Notifications;

public interface INotificationEmailQueue
{
    // Call inside the transaction that created the notification, after its ID has been assigned.
    Task EnqueueAsync(long notificationId, CancellationToken ct);
}
