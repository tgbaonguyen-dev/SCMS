namespace SCMS.Business.Services.Payments;

public interface IReceiptEmailQueue
{
    Task EnqueueAsync(int invoiceId, CancellationToken ct = default);
}
