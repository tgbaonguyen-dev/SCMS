using Hangfire;
using SCMS.Business.Services.Payments;

namespace SCMS.Api.Email;

internal sealed class HangfireReceiptEmailQueue : IReceiptEmailQueue
{
    private readonly IBackgroundJobClient _jobs;

    public HangfireReceiptEmailQueue(IBackgroundJobClient jobs)
    {
        _jobs = jobs;
    }

    public Task EnqueueAsync(int invoiceId, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();
        _jobs.Enqueue<PaymentReceiptEmailJob>(job => job.DeliverAsync(invoiceId, CancellationToken.None));
        return Task.CompletedTask;
    }
}
