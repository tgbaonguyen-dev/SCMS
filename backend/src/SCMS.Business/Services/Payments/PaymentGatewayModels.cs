using System.Text.Json;

namespace SCMS.Business.Services.Payments;

public sealed record PaymentQr(string ProviderRef, string QrContent, string AccountName, string AccountNumber)
{
    internal static PaymentQr? ReadStored(string? value)
    {
        if (string.IsNullOrWhiteSpace(value) || !value.TrimStart().StartsWith('{'))
        {
            return null;
        }

        try
        {
            return JsonSerializer.Deserialize<PaymentQr>(value);
        }
        catch (JsonException)
        {
            return null;
        }
    }
}

public sealed record IncomingPayment(int OrderId, string TransactionId, long Amount, DateTime ReceivedAt, string RawPayload);

public interface IPaymentGateway
{
    Task<PaymentQr> CreateQrAsync(int orderId, long amount, DateTime expiresAt, CancellationToken ct = default);
    Task CancelQrAsync(int orderId, CancellationToken ct = default);
    Task<IReadOnlyList<IncomingPayment>> GetPaymentsAsync(int orderId, CancellationToken ct = default);
    bool TryReadWebhook(JsonElement payload, out IncomingPayment? payment);
}
