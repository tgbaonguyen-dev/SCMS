using Hangfire;
using SCMS.Business.Services.Identity;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Notifications;

namespace SCMS.Api.Email;

public sealed class NotificationEmailJob
{
    private readonly NotificationRepository _repository;
    private readonly IUnitOfWork _work;
    private readonly IEmailSender _sender;

    public NotificationEmailJob(NotificationRepository repository, IUnitOfWork work, IEmailSender sender)
    {
        _repository = repository;
        _work = work;
        _sender = sender;
    }

    [AutomaticRetry(Attempts = 5)]
    public async Task DeliverAsync(long notificationId, CancellationToken ct = default)
    {
        // Hangfire can start before the writer commits. Wait for that transaction and ignore rolled-back IDs.
        NotificationEmailRow? email = null;
        await _work.ExecuteInTransactionAsync(async token =>
        {
            await _work.AcquireAdvisoryLockAsync($"notification-email:{notificationId}", token);
            email = await _repository.GetEmailAsync(notificationId, token);
        }, ct);
        if (email != null)
            await _sender.SendNotificationAsync(notificationId, email.Email, email.Title, email.Content, ct);
    }
}
