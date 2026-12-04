using System.Globalization;
using System.Security.Cryptography;
using System.Text;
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

    public Task CancelQrAsync(int orderId, CancellationToken ct = default) => Task.CompletedTask;

    public Task<IReadOnlyList<IncomingPayment>> GetPaymentsAsync(int orderId, CancellationToken ct = default)
        => Task.FromResult<IReadOnlyList<IncomingPayment>>([]);

    public bool TryReadWebhook(JsonElement payload, out IncomingPayment? payment)
    {
        payment = null;
        if (string.IsNullOrEmpty(_checksumKey) ||
            !payload.TryGetProperty("success", out JsonElement success) || !success.GetBoolean() ||
            !payload.TryGetProperty("data", out JsonElement data) || data.ValueKind != JsonValueKind.Object ||
            !payload.TryGetProperty("signature", out JsonElement signature))
        {
            return false;
        }

        string signed = string.Join("&", data.EnumerateObject()
            .OrderBy(property => property.Name, StringComparer.Ordinal)
            .Select(property => $"{property.Name}={GetValue(property.Value)}"));
        string expected = Convert.ToHexStringLower(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes(_checksumKey), Encoding.UTF8.GetBytes(signed)));
        string supplied = signature.GetString() ?? string.Empty;
        if (supplied.Length != expected.Length || !CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(supplied.ToLowerInvariant()), Encoding.ASCII.GetBytes(expected)))
        {
            return false;
        }

        if (!data.TryGetProperty("orderCode", out JsonElement orderCode) || !orderCode.TryGetInt32(out int orderId) ||
            !data.TryGetProperty("amount", out JsonElement amount) || !amount.TryGetInt64(out long value) || value <= 0 ||
            !data.TryGetProperty("reference", out JsonElement reference) || string.IsNullOrWhiteSpace(reference.GetString()))
        {
            return false;
        }

        DateTime receivedAt = DateTime.UtcNow;
        if (data.TryGetProperty("transactionDateTime", out JsonElement date) &&
            DateTime.TryParse(date.GetString(), CultureInfo.InvariantCulture, DateTimeStyles.None, out DateTime local))
        {
            receivedAt = DateTime.SpecifyKind(local.AddHours(-7), DateTimeKind.Utc);
        }

        payment = new IncomingPayment(orderId, reference.GetString()!, value, receivedAt, data.GetRawText());
        return true;
    }

    private static string GetValue(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.String => value.GetString() ?? string.Empty,
        JsonValueKind.Null => string.Empty,
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        _ => value.GetRawText()
    };
}
