using SCMS.Business.Services.Payments;

namespace SCMS.Api.Email;

internal sealed class PickupReceiptEmailQueue : IReceiptEmailQueue
{
    private readonly PaymentReceiptEmailJob _job;

    public PickupReceiptEmailQueue(PaymentReceiptEmailJob job)
    {
        _job = job;
    }

    public Task EnqueueAsync(int invoiceId, CancellationToken ct = default)
        => _job.DeliverAsync(invoiceId, ct);
}
