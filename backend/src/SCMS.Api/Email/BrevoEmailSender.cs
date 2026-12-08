using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using MimeKit;
using SCMS.Business.Services.Identity;

namespace SCMS.Api.Email;

public sealed class BrevoEmailSender : IEmailSender
{
    private static readonly JsonSerializerOptions _jsonOptions = new()
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly HttpClient _http;
    private readonly EmailOptions _options;
    private readonly ILogger<BrevoEmailSender> _logger;

    public BrevoEmailSender(
        HttpClient http,
        IOptions<EmailOptions> options,
        ILogger<BrevoEmailSender> logger)
    {
        _http = http;
        _options = options.Value;
        _logger = logger;
    }

    public Task SendOtpAsync(string email, string code, DateTime expiresAt, CancellationToken ct = default)
    {
        string expiration = expiresAt.AddHours(7).ToString("HH:mm dd/MM/yyyy", CultureInfo.InvariantCulture);
        string text = $"OTP: {code}\nMã có hiệu lực đến {expiration} (giờ Việt Nam).\nVui lòng giữ kín mã xác thực.";
        return SendAsync(email, "Kinetra | Mã xác thực email", text, attachments: null, ct);
    }

    public Task SendActivationGuideAsync(string email, CancellationToken ct)
    {
        const string text = "Trung tâm đã tạo tài khoản Kinetra cho bạn. Mở trang Kinetra của trung tâm, " +
            "chọn Đăng nhập rồi chọn Kích hoạt tài khoản. Nhập địa chỉ email đã nhận thư này, " +
            "xác minh mã OTP được gửi đến email và đặt mật khẩu của bạn.";
        return SendAsync(email, "Kinetra | Hướng dẫn kích hoạt tài khoản", text, attachments: null, ct);
    }

    public Task SendReceiptAsync(string email, string receiptNo, long amount, byte[] pdf, CancellationToken ct = default)
    {
        string text = $"Thanh toán đã được ghi nhận. Biên nhận {receiptNo}, số tiền {amount:N0} VND. " +
            "Tệp PDF đính kèm là biên nhận nội bộ, không phải hóa đơn điện tử.";
        var attachments = new[]
        {
            new BrevoAttachment($"receipt-{receiptNo}.pdf", Convert.ToBase64String(pdf))
        };
        return SendAsync(email, $"Kinetra | Biên nhận {receiptNo}", text, attachments, ct);
    }

    private async Task SendAsync(
        string recipientEmail,
        string subject,
        string textContent,
        BrevoAttachment[]? attachments,
        CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(15));

        try
        {
            MailboxAddress fromAddress = MailboxAddress.Parse(_options.From);
            string senderName = string.IsNullOrWhiteSpace(fromAddress.Name)
                ? (string.IsNullOrWhiteSpace(_options.SenderName) ? "Kinetra" : _options.SenderName.Trim())
                : fromAddress.Name;

            var payload = new BrevoSendEmailPayload(
                new BrevoAddress(senderName, fromAddress.Address),
                [new BrevoAddress(null, recipientEmail.Trim())],
                subject,
                textContent,
                attachments);

            var endpoint = new Uri(new Uri(_options.ApiBaseUrl.TrimEnd('/') + "/"), "v3/smtp/email");
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint)
            {
                Content = JsonContent.Create(payload, options: _jsonOptions)
            };
            request.Headers.Add("api-key", _options.ApiKey);
            request.Headers.Add("Accept", "application/json");

            using HttpResponseMessage response = await _http.SendAsync(request, timeout.Token);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Brevo email delivery failed with HTTP {StatusCode}", (int)response.StatusCode);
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
            _logger.LogWarning("Brevo email transport failed with {ErrorType}", ex.GetType().Name);
            throw new EmailDeliveryException();
        }
    }

    private sealed record BrevoSendEmailPayload(
        [property: JsonPropertyName("sender")] BrevoAddress Sender,
        [property: JsonPropertyName("to")] BrevoAddress[] To,
        [property: JsonPropertyName("subject")] string Subject,
        [property: JsonPropertyName("textContent")] string TextContent,
        [property: JsonPropertyName("attachment")] BrevoAttachment[]? Attachment);

    private sealed record BrevoAddress(
        [property: JsonPropertyName("name")] string? Name,
        [property: JsonPropertyName("email")] string Email);

    private sealed record BrevoAttachment(
        [property: JsonPropertyName("name")] string Name,
        [property: JsonPropertyName("content")] string Content);
}
