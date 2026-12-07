using SCMS.Business.Services.Payments;

namespace SCMS.Api.Email;

internal sealed class DisabledReceiptEmailQueue : IReceiptEmailQueue
{
    public Task EnqueueAsync(int invoiceId, CancellationToken ct = default) => Task.CompletedTask;
}
