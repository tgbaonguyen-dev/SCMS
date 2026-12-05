using System.Net.Http.Json;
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
            signature = PayOsWebhook.Sign(signText, _options.ChecksumKey)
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
                if (PayOsWebhook.TryReadTransaction(orderId, transaction, out IncomingPayment? payment))
                {
                    result.Add(payment!);
                }
            }
        }

        return result;
    }

    public bool TryReadWebhook(JsonElement payload, out IncomingPayment? payment)
        => PayOsWebhook.TryRead(payload, _options.ChecksumKey, out payment);

    private static JsonElement GetData(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object ||
            !root.TryGetProperty("code", out JsonElement code) || code.ValueKind != JsonValueKind.String ||
            code.GetString() != "00" || !root.TryGetProperty("data", out JsonElement data) ||
            data.ValueKind != JsonValueKind.Object)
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
