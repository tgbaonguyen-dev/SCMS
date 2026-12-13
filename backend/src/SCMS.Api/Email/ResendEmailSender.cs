using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using MimeKit;
using SCMS.Business.Common;
using SCMS.Business.Services.Identity;
using SCMS.Business.Services.Payments;

namespace SCMS.Api.Email;

public sealed class ResendEmailSender : IEmailSender
{
    private static readonly JsonSerializerOptions _jsonOptions = new()
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly HttpClient _http;
    private readonly EmailOptions _options;
    private readonly ILogger<ResendEmailSender> _logger;

    public ResendEmailSender(
        HttpClient http,
        IOptions<EmailOptions> options,
        ILogger<ResendEmailSender> logger)
    {
        _http = http;
        _options = options.Value;
        _logger = logger;
    }

    public Task SendOtpAsync(string email, string code, DateTime expiresAt, CancellationToken ct = default)
    {
        var body = TransactionEmailTemplate.Otp(code, expiresAt);
        return SendAsync(email, "Kinetra | Mã xác thực email", body.TextBody!, [_logoAttachment], ct, html: body.HtmlBody);
    }

    public Task SendActivationGuideAsync(string email, CancellationToken ct)
    {
        const string text = "Trung tâm đã tạo tài khoản Kinetra cho bạn. Mở trang Kinetra của trung tâm, " +
            "chọn Đăng nhập rồi chọn Kích hoạt tài khoản. Nhập địa chỉ email đã nhận thư này, " +
            "xác minh mã OTP được gửi đến email và đặt mật khẩu của bạn.";
        return SendAsync(email, "Kinetra | Hướng dẫn kích hoạt tài khoản", text, attachments: null, ct);
    }

    public Task SendNotificationAsync(long id, string email, string title, string content, CancellationToken ct)
        => SendAsync(email, title, content, null, ct, $"notification-{id}");

    public Task SendReceiptAsync(string email, ReceiptPresentation receipt, byte[] pdf, CancellationToken ct = default)
    {
        var body = ReceiptEmailTemplate.Create(receipt, _options.PortalBaseUrl);
        var attachments = new[]
        {
            new ResendAttachment($"receipt-{receipt.ReceiptNo}.pdf", Convert.ToBase64String(pdf), "application/pdf"),
            _logoAttachment
        };
        return SendAsync(email, $"Kinetra | Biên nhận {receipt.ReceiptNo}", body.TextBody!, attachments, ct, html: body.HtmlBody);
    }

    private async Task SendAsync(
        string recipientEmail,
        string subject,
        string text,
        ResendAttachment[]? attachments,
        CancellationToken ct, string? idempotencyKey = null, string? html = null)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(15));

        try
        {
            MailboxAddress fromAddress = MailboxAddress.Parse(_options.From);
            string senderName = string.IsNullOrWhiteSpace(fromAddress.Name)
                ? (string.IsNullOrWhiteSpace(_options.SenderName) ? "Kinetra" : _options.SenderName.Trim())
                : fromAddress.Name;
            string from = $"{senderName} <{fromAddress.Address}>";

            var payload = new ResendSendEmailPayload(
                from,
                [recipientEmail.Trim()],
                subject,
                text,
                html,
                attachments);

            var endpoint = new Uri(new Uri(_options.ApiBaseUrl.TrimEnd('/') + "/"), "emails");
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint)
            {
                Content = JsonContent.Create(payload, options: _jsonOptions)
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ApiKey);
            request.Headers.Add("Accept", "application/json");
            if (idempotencyKey != null) request.Headers.Add("Idempotency-Key", idempotencyKey);

            using HttpResponseMessage response = await _http.SendAsync(request, timeout.Token);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Resend email delivery failed with HTTP {StatusCode}", (int)response.StatusCode);
                throw new EmailDeliveryException();
            }
        }
        catch (EmailDeliveryException)
        {
            throw;
        }
        catch (Exception ex) when (!ct.IsCancellationRequested &&
                                   ex is HttpRequestException or OperationCanceledException or FormatException or ParseException)
        {
            _logger.LogWarning("Resend email transport failed with {ErrorType}", ex.GetType().Name);
            throw new EmailDeliveryException();
        }
    }

    private sealed record ResendSendEmailPayload(
        [property: JsonPropertyName("from")] string From,
        [property: JsonPropertyName("to")] string[] To,
        [property: JsonPropertyName("subject")] string Subject,
        [property: JsonPropertyName("text")] string Text,
        [property: JsonPropertyName("html")] string? Html,
        [property: JsonPropertyName("attachments")] ResendAttachment[]? Attachments);

    private static readonly ResendAttachment _logoAttachment = new(TransactionEmailTemplate.LogoFile,
        Convert.ToBase64String(KinetraLogo.Png), "image/png", TransactionEmailTemplate.LogoId);

    private sealed record ResendAttachment(
        [property: JsonPropertyName("filename")] string Filename,
        [property: JsonPropertyName("content")] string Content,
        [property: JsonPropertyName("content_type")] string ContentType,
        [property: JsonPropertyName("content_id")] string? ContentId = null);
}
