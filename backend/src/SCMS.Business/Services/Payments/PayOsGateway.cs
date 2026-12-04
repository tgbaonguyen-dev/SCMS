using System.Globalization;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace SCMS.Business.Services.Payments;

public sealed class PayOsGateway : IPaymentGateway
{
    private readonly HttpClient _client;
    private readonly PayOsOptions _options;

    public PayOsGateway(HttpClient client, IOptions<PayOsOptions> options)
    {
        _client = client;
        _options = options.Value;
        _client.BaseAddress = new Uri(_options.BaseUrl.TrimEnd('/') + "/");
        _client.DefaultRequestHeaders.Add("x-client-id", _options.ClientId);
        _client.DefaultRequestHeaders.Add("x-api-key", _options.ApiKey);
    }

    public async Task<PaymentQr> CreateQrAsync(int orderId, long amount, DateTime expiresAt, CancellationToken ct = default)
    {
        string description = PaymentTransferCode.FromOrderId(orderId);
        string signText = $"amount={amount}&cancelUrl={_options.CancelUrl}&description={description}&orderCode={orderId}&returnUrl={_options.ReturnUrl}";
        var body = new
        {
            orderCode = orderId,
            amount,
            description,
            returnUrl = _options.ReturnUrl,
            cancelUrl = _options.CancelUrl,
            expiredAt = new DateTimeOffset(expiresAt).ToUnixTimeSeconds(),
            signature = Sign(signText)
        };
        using HttpResponseMessage response = await _client.PostAsJsonAsync("v2/payment-requests", body, ct);
        response.EnsureSuccessStatusCode();
        using JsonDocument document = await ReadJsonAsync(response, ct);
        JsonElement data = GetData(document.RootElement);
        return new PaymentQr(
            data.GetProperty("paymentLinkId").GetString()!,
            data.GetProperty("qrCode").GetString()!,
            data.GetProperty("accountName").GetString() ?? string.Empty,
            data.GetProperty("accountNumber").GetString() ?? string.Empty);
    }

    public async Task CancelQrAsync(int orderId, CancellationToken ct = default)
    {
        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"v2/payment-requests/{orderId}/cancel", new { cancellationReason = "Order closed" }, ct);
        response.EnsureSuccessStatusCode();
    }

    public async Task<IReadOnlyList<IncomingPayment>> GetPaymentsAsync(int orderId, CancellationToken ct = default)
    {
        using HttpResponseMessage response = await _client.GetAsync($"v2/payment-requests/{orderId}", ct);
        response.EnsureSuccessStatusCode();
        using JsonDocument document = await ReadJsonAsync(response, ct);
        JsonElement data = GetData(document.RootElement);
        var result = new List<IncomingPayment>();
        if (data.TryGetProperty("transactions", out JsonElement transactions))
        {
            IEnumerable<JsonElement> items = transactions.ValueKind switch
            {
                JsonValueKind.Array => transactions.EnumerateArray(),
                JsonValueKind.Object => transactions.EnumerateObject().Select(item => item.Value),
                _ => []
            };
            foreach (JsonElement transaction in items)
            {
                if (TryReadTransaction(orderId, transaction, out IncomingPayment? payment))
                {
                    result.Add(payment!);
                }
            }
        }

        return result;
    }

    public bool TryReadWebhook(JsonElement payload, out IncomingPayment? payment)
    {
        payment = null;
        if (!payload.TryGetProperty("success", out JsonElement success) || !success.GetBoolean() ||
            !payload.TryGetProperty("data", out JsonElement data) || data.ValueKind != JsonValueKind.Object ||
            !payload.TryGetProperty("signature", out JsonElement signature))
        {
            return false;
        }

        string? supplied = signature.GetString();
        if (supplied == null || !Verify(data, supplied))
        {
            return false;
        }

        if (!data.TryGetProperty("orderCode", out JsonElement orderCode) || !orderCode.TryGetInt32(out int id))
        {
            return false;
        }

        return TryReadTransaction(id, data, out payment);
    }

    private bool TryReadTransaction(int orderId, JsonElement data, out IncomingPayment? payment)
    {
        payment = null;
        if (!data.TryGetProperty("reference", out JsonElement reference) ||
            !data.TryGetProperty("amount", out JsonElement amount) ||
            !amount.TryGetInt64(out long value) || value <= 0)
        {
            return false;
        }

        string? transactionId = reference.GetString();
        if (string.IsNullOrWhiteSpace(transactionId))
        {
            return false;
        }

        DateTime receivedAt = DateTime.UtcNow;
        if (data.TryGetProperty("transactionDateTime", out JsonElement dateValue) &&
            DateTime.TryParse(dateValue.GetString(), CultureInfo.InvariantCulture, DateTimeStyles.None, out DateTime local))
        {
            receivedAt = DateTime.SpecifyKind(local.AddHours(-7), DateTimeKind.Utc);
        }

        payment = new IncomingPayment(orderId, transactionId, value, receivedAt, data.GetRawText());
        return true;
    }

    private bool Verify(JsonElement data, string supplied)
    {
        string signed = string.Join("&", data.EnumerateObject()
            .OrderBy(property => property.Name, StringComparer.Ordinal)
            .Select(property => $"{property.Name}={Value(property.Value)}"));
        string expected = Sign(signed);
        return supplied.Length == expected.Length && CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(supplied.ToLowerInvariant()), Encoding.ASCII.GetBytes(expected));
    }

    private string Sign(string data)
    {
        byte[] digest = HMACSHA256.HashData(Encoding.UTF8.GetBytes(_options.ChecksumKey), Encoding.UTF8.GetBytes(data));
        return Convert.ToHexStringLower(digest);
    }

    private static string Value(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.String => value.GetString() ?? string.Empty,
        JsonValueKind.Null => string.Empty,
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        _ => value.GetRawText()
    };

    private static JsonElement GetData(JsonElement root)
    {
        if (!root.TryGetProperty("code", out JsonElement code) || code.GetString() != "00" ||
            !root.TryGetProperty("data", out JsonElement data))
        {
            throw new HttpRequestException("payOS rejected the payment request.");
        }

        return data;
    }

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response, CancellationToken ct)
    {
        Stream stream = await response.Content.ReadAsStreamAsync(ct);
        return await JsonDocument.ParseAsync(stream, cancellationToken: ct);
    }
}
