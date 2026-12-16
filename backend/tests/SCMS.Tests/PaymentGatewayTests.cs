using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using SCMS.Business;
using SCMS.Business.Services.Payments;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public sealed class PaymentGatewayTests
{
    private const string _testKey = "test-payment-gateway";

    [Theory]
    [InlineData("Fake")]
    [InlineData("payos")]
    public async Task WebhookRejectsInvalidJsonTypesWithBadRequest(string mode)
    {
        using var factory = new WebApplicationFactory<Program>();
        using var configured = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureLogging(logging => logging.ClearProviders());
            builder.UseSetting("PayOs:Mode", mode);
            builder.UseSetting("PayOs:ClientId", "test-client");
            builder.UseSetting("PayOs:ApiKey", "test-api-key");
            builder.UseSetting("PayOs:ChecksumKey", _testKey);
            builder.UseSetting("PayOs:FakeChecksumKey", _testKey);
            builder.UseSetting("PayOs:ReturnUrl", "https://example.test/return");
            builder.UseSetting("PayOs:CancelUrl", "https://example.test/cancel");
            builder.UseSetting("Email:Mode", "Pickup");
            builder.UseSetting("PaymentJobs:Enabled", "false");
        });
        using HttpClient client = configured.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost")
        });
        object[] invalidPayloads =
        [
            Array.Empty<int>(),
            new { success = 1, data = new { }, signature = "x" },
            new { success = true, data = 10, signature = "x" },
            new { success = true, data = new { orderCode = 17 }, signature = new { } },
            SignWith("orderCode", "17"),
            SignWith("amount", "1000"),
            SignWith("reference", 17),
            SignWith("transactionDateTime", false),
            SignWith("transactionDateTime", "invalid-date")
        ];
        foreach (object payload in invalidPayloads)
        {
            using var response = await client.PostAsJsonAsync("/api/webhooks/vietqr", payload);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }
    }

    [Theory]
    [InlineData("payos")]
    [InlineData("PAYOS")]
    public void PayOsCredentialsAreValidatedForEveryCasing(string mode)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?> { ["PayOs:Mode"] = mode }).Build();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddBusiness(configuration);
        using ServiceProvider provider = services.BuildServiceProvider();
        Assert.Throws<OptionsValidationException>(() => provider.GetRequiredService<IOptions<PayOsOptions>>().Value);
    }

    [Theory]
    [InlineData("000201010212")]
    [InlineData("{invalid-legacy-content")]
    public void ExistingQrKeepsLegacyPayloadAndProviderReference(string stored)
    {
        var order = new Order { Id = 17, Amount = 1000, QrContent = stored, ProviderRef = "provider-17", ExpiresAt = DateTime.UtcNow };
        OrderQrDto qr = OrderQrDto.From(order);
        Assert.Equal(stored, qr.QrContent);
        Assert.Equal(order.ProviderRef, qr.ProviderRef);
        Assert.Equal(order.ExpiresAt, qr.ExpiresAt);
        Assert.Equal(string.Empty, qr.AccountName);
        Assert.Equal(string.Empty, qr.AccountNumber);
    }

    [Fact]
    public async Task ReusingLocalIdSendsDistinctProviderCodesAndKeepsTransferDescription()
    {
        var handler = new CapturePaymentLinks();
        using var client = new HttpClient(handler);
        var gateway = new PayOsGateway(client, Options.Create(new PayOsOptions { ChecksumKey = _testKey }));
        for (int i = 0; i < 2; i++)
        {
            await gateway.CreateQrAsync(3, 20000, DateTime.UtcNow.AddMinutes(15));
        }
        Assert.Equal(2, handler.Codes.Distinct().Count());
        Assert.All(handler.Codes, code => Assert.InRange(code, 2147483648L, 9007199254740991L));
    }

    [Fact]
    public async Task ReconcileAndCancelUseTheIssuedPaymentLink()
    {
        var handler = new ExistingPaymentLink();
        using var client = new HttpClient(handler);
        var gateway = new PayOsGateway(client, Options.Create(new PayOsOptions()));
        IncomingPayment payment = Assert.Single(await gateway.GetPaymentsAsync("issued-link"));
        Assert.Equal(5100000000000042L, payment.OrderCode);
        Assert.Equal("issued-link", payment.ProviderRef);
        await gateway.CancelQrAsync("issued-link");
        Assert.Equal(new[] { "GET /v2/payment-requests/issued-link", "POST /v2/payment-requests/issued-link/cancel" }, handler.Requests);
    }

    [Theory]
    [InlineData("CANCELLED", true)]
    [InlineData("PAID", false)]
    [InlineData("PENDING", false)]
    public async Task CancelChecksLinkStatusWhenProviderRejectsTheRequest(string remoteStatus, bool alreadyCancelled)
    {
        var handler = new ExistingPaymentLink { RejectCancellation = true, Status = remoteStatus };
        using var client = new HttpClient(handler);
        var gateway = new PayOsGateway(client, Options.Create(new PayOsOptions()));
        if (alreadyCancelled)
        {
            await gateway.CancelQrAsync("issued-link");
        }
        else
        {
            await Assert.ThrowsAsync<HttpRequestException>(() => gateway.CancelQrAsync("issued-link"));
        }
        Assert.Equal(new[] { "POST /v2/payment-requests/issued-link/cancel", "GET /v2/payment-requests/issued-link" }, handler.Requests);
    }

    [Theory]
    [InlineData("invalid-json")]
    [InlineData("""{"code":"00","data":{}}""")]
    [InlineData("""{"code":"00","data":{"id":"issued-link","orderCode":"17"}}""")]
    [InlineData("""{"code":"00","data":{"id":"issued-link","orderCode":17,"transactions":false}}""")]
    public async Task InvalidProviderPayloadsUseTheGatewayErrorContract(string payload)
    {
        using var client = new HttpClient(new ExistingPaymentLink { RawResponse = payload });
        var gateway = new PayOsGateway(client, Options.Create(new PayOsOptions()));
        Assert.InRange(client.Timeout.TotalSeconds, 10, 15);
        await Assert.ThrowsAsync<HttpRequestException>(() => gateway.GetPaymentsAsync("issued-link"));
        await Assert.ThrowsAsync<HttpRequestException>(() => gateway.CreateQrAsync(17, 1000, DateTime.UtcNow.AddMinutes(10)));
    }

    private sealed class ExistingPaymentLink : HttpMessageHandler
    {
        public string? RawResponse { get; init; }
        public bool RejectCancellation { get; init; }
        public string Status { get; init; } = "PENDING";
        public List<string> Requests { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Requests.Add($"{request.Method} {request.RequestUri!.AbsolutePath}");
            if (RawResponse != null)
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(RawResponse) });
            }
            if (RejectCancellation && request.Method == HttpMethod.Post)
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = JsonContent.Create(new { code = "20", desc = "Cannot cancel" })
                });
            }
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(new
                {
                    code = "00",
                    data = new { id = "issued-link", status = request.Method == HttpMethod.Post ? "CANCELLED" : Status, orderCode = 5100000000000042L, transactions = new[] { new { reference = "bank-ref", amount = 20000 } } }
                })
            });
        }
    }

    private sealed class CapturePaymentLinks : HttpMessageHandler
    {
        public List<long> Codes { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            JsonElement body = await request.Content!.ReadFromJsonAsync<JsonElement>(ct);
            long code = body.GetProperty("orderCode").GetInt64();
            Codes.Add(code);
            Assert.Equal("DH3", body.GetProperty("description").GetString());
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(new
                {
                    code = "00",
                    data = new { orderCode = code, paymentLinkId = "test-link", qrCode = "qr", accountName = "test", accountNumber = "123" }
                })
            };
        }
    }

    private static object SignWith(string field, object value)
    {
        var data = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["amount"] = 1000,
            ["orderCode"] = 17,
            ["reference"] = "payment-17",
            ["transactionDateTime"] = "2026-12-05 10:30:00"
        };
        data[field] = value;
        string signed = string.Join("&", data.Select(item =>
            $"{item.Key}={((item.Value as string) ?? JsonSerializer.Serialize(item.Value))}"));
        string signature = Convert.ToHexStringLower(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes(_testKey), Encoding.UTF8.GetBytes(signed)));
        return new { success = true, data, signature };
    }

    [Fact]
    public async Task WebhookAcceptsPayOsVerificationProbeWithoutValidSignature()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var configured = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureLogging(logging => logging.ClearProviders());
            builder.UseSetting("PayOs:Mode", "PayOs");
            builder.UseSetting("PayOs:ClientId", "test-client");
            builder.UseSetting("PayOs:ApiKey", "test-api-key");
            builder.UseSetting("PayOs:ChecksumKey", _testKey);
            builder.UseSetting("PayOs:ReturnUrl", "https://example.test/return");
            builder.UseSetting("PayOs:CancelUrl", "https://example.test/cancel");
            builder.UseSetting("Email:Mode", "Pickup");
            builder.UseSetting("PaymentJobs:Enabled", "false");
        });
        using HttpClient client = configured.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost")
        });

        var probe = new
        {
            code = "00",
            desc = "success",
            success = true,
            data = new
            {
                orderCode = 123,
                amount = 3000,
                description = "VQRIO123",
                accountNumber = "12345678",
                reference = "TF230204212323",
                transactionDateTime = "2023-02-04 18:25:00",
                currency = "VND",
                paymentLinkId = "124c33293c43417ab7879e14c8d9eb18",
                code = "00",
                desc = "Thành công"
            },
            signature = "8d8640d802576397a1ce45ebda7f835055768ac7ad2e0bfb77f9b8f12cca4c7f"
        };

        using var response = await client.PostAsJsonAsync("/api/webhooks/vietqr", probe);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public void PayOsWebhookNormalizesNullLiteralAndAllowsCode00WithoutSuccessField()
    {
        var data = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["amount"] = 10000,
            ["counterAccountBankId"] = "null",
            ["orderCode"] = 99999,
            ["paymentLinkId"] = "link-abc",
            ["reference"] = "FT-12345",
            ["transactionDateTime"] = "2026-12-16 08:30:00"
        };
        string signed = string.Join("&", data.Select(item =>
        {
            string val = item.Value is string s ? (s is "null" or "undefined" ? string.Empty : s) : JsonSerializer.Serialize(item.Value);
            return $"{item.Key}={val}";
        }));
        string signature = Convert.ToHexStringLower(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes(_testKey), Encoding.UTF8.GetBytes(signed)));

        using JsonDocument doc = JsonDocument.Parse(JsonSerializer.Serialize(new { code = "00", desc = "success", data, signature }));
        var gateway = new PayOsGateway(
            new HttpClient(),
            Options.Create(new PayOsOptions { Mode = "PayOs", ClientId = "c", ApiKey = "k", ChecksumKey = _testKey }));

        Assert.True(gateway.TryReadWebhook(doc.RootElement, out IncomingPayment? payment));
        Assert.NotNull(payment);
        Assert.Equal("link-abc", payment!.ProviderRef);
        Assert.Equal(10000, payment.Amount);
    }
}
