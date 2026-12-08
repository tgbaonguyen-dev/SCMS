using System.Net.Http.Json;
using System.Security.Cryptography;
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
        _client.Timeout = TimeSpan.FromSeconds(12);
        _client.BaseAddress = new Uri(_options.BaseUrl.TrimEnd('/') + "/");
        _client.DefaultRequestHeaders.Add("x-client-id", _options.ClientId);
        _client.DefaultRequestHeaders.Add("x-api-key", _options.ApiKey);
    }

    public async Task<PaymentQr> CreateQrAsync(int orderId, long amount, DateTime expiresAt, CancellationToken ct = default)
    {
        // Keep the provider code above legacy Int32 IDs and within JSON safe integers.
        long providerCode = (BitConverter.ToInt64(RandomNumberGenerator.GetBytes(8)) & ((1L << 52) - 1)) | (1L << 52);
        string description = PaymentTransferCode.FromOrderId(orderId);
        string signText = $"amount={amount}&cancelUrl={_options.CancelUrl}&description={description}&orderCode={providerCode}&returnUrl={_options.ReturnUrl}";
        var body = new
        {
            orderCode = providerCode,
            amount,
            description,
            returnUrl = _options.ReturnUrl,
            cancelUrl = _options.CancelUrl,
            expiredAt = new DateTimeOffset(expiresAt).ToUnixTimeSeconds(),
            signature = PayOsWebhook.Sign(signText, _options.ChecksumKey)
        };
        using HttpResponseMessage response = await _client.PostAsJsonAsync("v2/payment-requests", body, ct);
        response.EnsureSuccessStatusCode();
        using JsonDocument document = await ReadJsonAsync(response, ct);
        JsonElement data = GetData(document.RootElement);
        if (GetOrderCode(data) != providerCode)
        {
            throw new HttpRequestException("payOS returned a different order code.");
        }
        return new PaymentQr(
            GetRequiredString(data, "paymentLinkId"),
            GetRequiredString(data, "qrCode"),
            GetRequiredString(data, "accountName"),
            GetRequiredString(data, "accountNumber"), providerCode);
    }

    public async Task CancelQrAsync(string providerRef, CancellationToken ct = default)
    {
        string path = $"v2/payment-requests/{Uri.EscapeDataString(providerRef)}";
        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"{path}/cancel", new { cancellationReason = "Order closed" }, ct);
        if (await ConfirmsCancellationAsync(response, providerRef, ct))
        {
            return;
        }
        // A previous attempt may have closed the link before its response was received.
        using HttpResponseMessage current = await _client.GetAsync(path, ct);
        if (!await ConfirmsCancellationAsync(current, providerRef, ct))
        {
            throw new HttpRequestException("payOS did not confirm cancellation of the payment link.");
        }
    }

    private static async Task<bool> ConfirmsCancellationAsync(HttpResponseMessage response, string providerRef, CancellationToken ct)
    {
        if (!response.IsSuccessStatusCode)
        {
            return false;
        }
        try
        {
            using JsonDocument document = await ReadJsonAsync(response, ct);
            JsonElement data = GetData(document.RootElement);
            return data.TryGetProperty("id", out var id) && id.ValueKind == JsonValueKind.String && id.GetString() == providerRef &&
                data.TryGetProperty("status", out var status) && status.ValueKind == JsonValueKind.String && status.GetString() == "CANCELLED";
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException)
        {
            return false;
        }
    }

    public async Task<IReadOnlyList<IncomingPayment>> GetPaymentsAsync(string providerRef, CancellationToken ct = default)
    {
        using HttpResponseMessage response = await _client.GetAsync($"v2/payment-requests/{Uri.EscapeDataString(providerRef)}", ct);
        response.EnsureSuccessStatusCode();
        using JsonDocument document = await ReadJsonAsync(response, ct);
        JsonElement data = GetData(document.RootElement);
        if (GetRequiredString(data, "id") != providerRef)
        {
            throw new HttpRequestException("payOS returned a different payment link.");
        }
        long providerCode = GetOrderCode(data);
        var result = new List<IncomingPayment>();
        if (!data.TryGetProperty("transactions", out JsonElement transactions))
        {
            throw new HttpRequestException("Missing payOS transactions.");
        }
        IEnumerable<JsonElement> items = transactions.ValueKind switch
        {
            JsonValueKind.Array => transactions.EnumerateArray(),
            JsonValueKind.Object => transactions.EnumerateObject().Select(item => item.Value),
            _ => throw new HttpRequestException("Invalid payOS transactions.")
        };
        foreach (JsonElement transaction in items)
        {
            if (!PayOsWebhook.TryReadTransaction(providerCode, transaction, out IncomingPayment? payment, providerRef))
            {
                throw new HttpRequestException("Invalid payOS transaction.");
            }
            result.Add(payment!);
        }

        return result;
    }

    public bool TryReadWebhook(JsonElement payload, out IncomingPayment? payment)
        => PayOsWebhook.TryRead(payload, _options.ChecksumKey, out payment) && payment?.ProviderRef != null;

    private static long GetOrderCode(JsonElement data)
    {
        if (!data.TryGetProperty("orderCode", out var value) || value.ValueKind != JsonValueKind.Number ||
            !value.TryGetInt64(out long code) || code <= 0)
        {
            throw new HttpRequestException("Invalid payOS order code.");
        }
        return code;
    }

    private static string GetRequiredString(JsonElement data, string name)
    {
        if (!data.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String ||
            string.IsNullOrWhiteSpace(value.GetString()))
        {
            throw new HttpRequestException($"Invalid payOS {name}.");
        }
        return value.GetString()!;
    }

    private static JsonElement GetData(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object ||
            !root.TryGetProperty("code", out JsonElement code) || code.ValueKind != JsonValueKind.String)
        {
            throw new HttpRequestException("Invalid payOS response.");
        }
        if (code.GetString() != "00")
        {
            string? value = code.GetString();
            string safeCode = value?.Length <= 8 && value.All(char.IsAsciiDigit) ? value : "unknown";
            throw new HttpRequestException($"payOS rejected the payment request (code {safeCode}).");
        }
        if (!root.TryGetProperty("data", out JsonElement data) || data.ValueKind != JsonValueKind.Object)
        {
            throw new HttpRequestException("Missing payOS payment data.");
        }

        return data;
    }

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response, CancellationToken ct)
    {
        using Stream stream = await response.Content.ReadAsStreamAsync(ct);
        try
        {
            return await JsonDocument.ParseAsync(stream, cancellationToken: ct);
        }
        catch (JsonException ex)
        {
            throw new HttpRequestException("Invalid payOS JSON response.", ex);
        }
    }
}
