using System.Text.Json;
using Microsoft.Extensions.Options;

namespace SCMS.Business.Services.Payments;

public sealed class FakePaymentGateway : IPaymentGateway
{
    private readonly string _checksumKey;

    public FakePaymentGateway(IOptions<PayOsOptions> options)
    {
        _checksumKey = options.Value.FakeChecksumKey;
    }

    public Task<PaymentQr> CreateQrAsync(int orderId, long amount, DateTime expiresAt, CancellationToken ct = default)
    {
        return Task.FromResult(new PaymentQr($"fake-{orderId}", $"FAKE-QR-{orderId}-{amount}",
            "SCMS DEVELOPMENT", "0000000000"));
    }

    public Task CancelQrAsync(string providerRef, CancellationToken ct = default) => Task.CompletedTask;

    public Task<IReadOnlyList<IncomingPayment>> GetPaymentsAsync(string providerRef, CancellationToken ct = default)
        => Task.FromResult<IReadOnlyList<IncomingPayment>>([]);

    public bool TryReadWebhook(JsonElement payload, out IncomingPayment? payment)
        => PayOsWebhook.TryRead(payload, _checksumKey, out payment);
}
