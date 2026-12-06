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
}
