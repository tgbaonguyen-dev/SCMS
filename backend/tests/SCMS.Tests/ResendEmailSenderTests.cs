using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using SCMS.Api.Email;
using SCMS.Business.Services.Identity;
using Xunit;

namespace SCMS.Tests;

public sealed class ResendEmailSenderTests
{
    [Fact]
    public async Task SendOtpAsync_PostsExpectedResendPayloadAndBearerHeader()
    {
        HttpRequestMessage? captured = null;
        string? capturedBody = null;
        using var http = new HttpClient(new StubHandler(async req =>
        {
            captured = req;
            capturedBody = await req.Content!.ReadAsStringAsync();
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"id":"email_123"}""", Encoding.UTF8, "application/json")
            };
        }));

        var sender = CreateSender(http);
        await sender.SendOtpAsync("member@example.com", "654321", new DateTime(2026, 12, 9, 10, 30, 0, DateTimeKind.Utc));

        Assert.NotNull(captured);
        Assert.Equal(HttpMethod.Post, captured!.Method);
        Assert.Equal("https://api.resend.com/emails", captured.RequestUri!.ToString());
        Assert.Equal("Bearer", captured.Headers.Authorization?.Scheme);
        Assert.Equal("re_test_key", captured.Headers.Authorization?.Parameter);

        Assert.NotNull(capturedBody);
        using JsonDocument doc = JsonDocument.Parse(capturedBody!);
        JsonElement root = doc.RootElement;
        Assert.Equal("Kinetra <no-reply@camellya.me>", root.GetProperty("from").GetString());
        Assert.Equal("member@example.com", root.GetProperty("to")[0].GetString());
        Assert.Equal("Kinetra | Mã xác thực email", root.GetProperty("subject").GetString());
        string text = root.GetProperty("text").GetString()!;
        Assert.Contains("654321", root.GetProperty("html").GetString());
        Assert.Contains("OTP: 654321", text);
        Assert.Contains("17:30 09/12/2026", text);
        Assert.False(root.TryGetProperty("attachments", out _));
    }

    [Fact]
    public async Task SendReceiptAsync_AttachesBase64Pdf()
    {
        string? capturedBody = null;
        using var http = new HttpClient(new StubHandler(async req =>
        {
            capturedBody = await req.Content!.ReadAsStringAsync();
            return new HttpResponseMessage(HttpStatusCode.OK);
        }));

        var sender = CreateSender(http);
        byte[] pdfBytes = "%PDF-1.4 test"u8.ToArray();
        await sender.SendReceiptAsync("member@example.com", "RC-2026-0001", 500_000, pdfBytes);

        Assert.NotNull(capturedBody);
        using JsonDocument doc = JsonDocument.Parse(capturedBody!);
        Assert.Contains("500.000 VND", doc.RootElement.GetProperty("html").GetString());
        JsonElement attachment = doc.RootElement.GetProperty("attachments")[0];
        Assert.Equal("receipt-RC-2026-0001.pdf", attachment.GetProperty("filename").GetString());
        Assert.Equal(Convert.ToBase64String(pdfBytes), attachment.GetProperty("content").GetString());
        Assert.Equal("application/pdf", attachment.GetProperty("content_type").GetString());
    }

    [Fact]
    public async Task SendOtpAsync_NonSuccessStatus_ThrowsEmailDeliveryException()
    {
        using var http = new HttpClient(new StubHandler(_ =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.Forbidden))));

        var sender = CreateSender(http);

        await Assert.ThrowsAsync<EmailDeliveryException>(() =>
            sender.SendOtpAsync("member@example.com", "123456", DateTime.UtcNow.AddMinutes(5)));
    }

    private static ResendEmailSender CreateSender(HttpClient http) =>
        new(
            http,
            Options.Create(new EmailOptions
            {
                Mode = EmailOptions.Resend,
                From = "no-reply@camellya.me",
                SenderName = "Kinetra",
                ApiKey = "re_test_key",
                ApiBaseUrl = "https://api.resend.com"
            }),
            NullLogger<ResendEmailSender>.Instance);

    private sealed class StubHandler(Func<HttpRequestMessage, Task<HttpResponseMessage>> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            handler(request);
    }
}
