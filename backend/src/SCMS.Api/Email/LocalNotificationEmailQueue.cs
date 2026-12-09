using Microsoft.Extensions.Options;
using SCMS.Business.Services.Notifications;

namespace SCMS.Api.Email;

// Local development with workers off uses the configured pickup transport, like OTP and receipts.
internal sealed class LocalNotificationEmailQueue : INotificationEmailQueue
{
    private readonly NotificationEmailJob _job;
    private readonly EmailOptions _options;

    public LocalNotificationEmailQueue(NotificationEmailJob job, IOptions<EmailOptions> options)
    {
        _job = job;
        _options = options.Value;
    }

    public Task EnqueueAsync(long notificationId, CancellationToken ct) =>
        _options.Mode == EmailOptions.Disabled ? Task.CompletedTask : _job.DeliverAsync(notificationId, ct);
}
