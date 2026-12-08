using System.Net;
using System.Text.Json;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using SCMS.Api.Email;
using SCMS.Business.Services.Identity;

namespace SCMS.Tests;

public class BrevoEmailSenderTests
{
    [Fact]
    public async Task SendOtpAsyncPostsExpectedBrevoPayloadAndApiKeyHeader()
    {
        var handler = new RecordingHandler(HttpStatusCode.Created);
        var sender = CreateSender(handler);

        await sender.SendOtpAsync("member@example.test", "123456", new DateTime(2026, 12, 9, 1, 0, 0, DateTimeKind.Utc));

        Assert.NotNull(handler.LastRequest);
        Assert.Equal(HttpMethod.Post, handler.LastRequest!.Method);
        Assert.Equal("https://api.brevo.com/v3/smtp/email", handler.LastRequest.RequestUri!.ToString());
        Assert.Equal("xkeysib-test-key", handler.LastRequest.Headers.GetValues("api-key").Single());

        using JsonDocument doc = JsonDocument.Parse(handler.LastBody!);
        JsonElement root = doc.RootElement;
        Assert.Equal("Kinetra", root.GetProperty("sender").GetProperty("name").GetString());
        Assert.Equal("sender@example.test", root.GetProperty("sender").GetProperty("email").GetString());
        Assert.Equal("member@example.test", root.GetProperty("to")[0].GetProperty("email").GetString());
        Assert.Contains("123456", root.GetProperty("textContent").GetString());
        Assert.Contains("08:00 09/12/2026", root.GetProperty("textContent").GetString());
    }

    [Fact]
    public async Task SendReceiptAsyncAttachesBase64Pdf()
    {
        var handler = new RecordingHandler(HttpStatusCode.Created);
        var sender = CreateSender(handler);
        byte[] pdfBytes = [0x25, 0x50, 0x44, 0x46]; // %PDF

        await sender.SendReceiptAsync("member@example.test", "BN20261209001", 500000, pdfBytes);

        using JsonDocument doc = JsonDocument.Parse(handler.LastBody!);
        JsonElement attachment = doc.RootElement.GetProperty("attachment")[0];
        Assert.Equal("receipt-BN20261209001.pdf", attachment.GetProperty("name").GetString());
        Assert.Equal(Convert.ToBase64String(pdfBytes), attachment.GetProperty("content").GetString());
    }

    [Fact]
    public async Task SendOtpAsyncThrowsEmailDeliveryExceptionOnProviderFailure()
    {
        var handler = new RecordingHandler(HttpStatusCode.Unauthorized);
        var sender = CreateSender(handler);

        await Assert.ThrowsAsync<EmailDeliveryException>(() =>
            sender.SendOtpAsync("member@example.test", "654321", DateTime.UtcNow.AddMinutes(5)));
    }

    private static BrevoEmailSender CreateSender(RecordingHandler handler)
    {
        var options = Options.Create(new EmailOptions
        {
            Mode = EmailOptions.Brevo,
            ApiKey = "xkeysib-test-key",
            From = "Kinetra <sender@example.test>",
            ApiBaseUrl = "https://api.brevo.com"
        });
        return new BrevoEmailSender(new HttpClient(handler), options, NullLogger<BrevoEmailSender>.Instance);
    }

    private sealed class RecordingHandler : HttpMessageHandler
    {
        private readonly HttpStatusCode _statusCode;

        public RecordingHandler(HttpStatusCode statusCode)
        {
            _statusCode = statusCode;
        }

        public HttpRequestMessage? LastRequest { get; private set; }
        public string? LastBody { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            LastRequest = request;
            LastBody = request.Content == null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
            return new HttpResponseMessage(_statusCode)
            {
                Content = new StringContent("""{"messageId":"<test@brevo>"}""")
            };
        }
    }
}
