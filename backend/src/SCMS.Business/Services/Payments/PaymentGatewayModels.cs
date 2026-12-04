using System.Text.Json;

namespace SCMS.Business.Services.Payments;

public sealed record PaymentQr(string ProviderRef, string QrContent, string AccountName, string AccountNumber);

public sealed record IncomingPayment(int OrderId, string TransactionId, long Amount, DateTime ReceivedAt, string RawPayload);

public interface IPaymentGateway
{
    Task<PaymentQr> CreateQrAsync(int orderId, long amount, DateTime expiresAt, CancellationToken ct = default);
    Task CancelQrAsync(int orderId, CancellationToken ct = default);
    Task<IReadOnlyList<IncomingPayment>> GetPaymentsAsync(int orderId, CancellationToken ct = default);
    bool TryReadWebhook(JsonElement payload, out IncomingPayment? payment);
}
