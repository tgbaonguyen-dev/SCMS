using Hangfire;
using SCMS.Business.Services.Notifications;
using SCMS.Data.Common;

namespace SCMS.Api.Email;

internal sealed class HangfireNotificationEmailQueue : INotificationEmailQueue
{
    private readonly IBackgroundJobClient _jobs;
    private readonly IUnitOfWork _work;

    public HangfireNotificationEmailQueue(IBackgroundJobClient jobs, IUnitOfWork work)
    {
        _jobs = jobs;
        _work = work;
    }

    public async Task EnqueueAsync(long notificationId, CancellationToken ct)
    {
        await _work.AcquireAdvisoryLockAsync($"notification-email:{notificationId}", ct);
        _jobs.Enqueue<NotificationEmailJob>(job => job.DeliverAsync(notificationId, CancellationToken.None));
    }
}
