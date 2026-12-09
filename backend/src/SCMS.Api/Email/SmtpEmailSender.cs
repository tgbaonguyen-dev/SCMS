using System.Globalization;
using System.Net.Sockets;
using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Options;
using MimeKit;
using SCMS.Business.Services.Identity;

namespace SCMS.Api.Email;

internal sealed class SmtpEmailSender : IEmailSender
{
    private readonly EmailOptions _options;
    private readonly IWebHostEnvironment _environment;
    private readonly ILogger<SmtpEmailSender> _logger;

    public SmtpEmailSender(
        IOptions<EmailOptions> options, IWebHostEnvironment environment, ILogger<SmtpEmailSender> logger)
    {
        _options = options.Value;
        _environment = environment;
        _logger = logger;
    }

    public async Task SendOtpAsync(string email, string code, DateTime expiresAt, CancellationToken ct = default)
    {
        using var message = CreateMessage(email, code, expiresAt);
        await DeliverAsync(message, ct);
    }

    public async Task SendActivationGuideAsync(string email, CancellationToken ct)
    {
        using var message = new MimeMessage
        {
            Subject = "Kinetra | Hướng dẫn kích hoạt tài khoản",
            Body = new TextPart("plain")
            {
                Text = "Trung tâm đã tạo tài khoản Kinetra cho bạn. Mở trang Kinetra của trung tâm, " +
                    "chọn Đăng nhập rồi chọn Kích hoạt tài khoản. Nhập địa chỉ email đã nhận thư này, " +
                    "xác minh mã OTP được gửi đến email và đặt mật khẩu của bạn.",
                ContentTransferEncoding = ContentEncoding.QuotedPrintable
            }
        };
        message.From.Add(MailboxAddress.Parse(_options.From));
        message.To.Add(MailboxAddress.Parse(email));
        await DeliverAsync(message, ct);
    }

    public async Task SendNotificationAsync(long id, string email, string title, string content, CancellationToken ct)
    {
        using var message = new MimeMessage
        {
            MessageId = $"notification-{id}@kinetra.local",
            Subject = title,
            Body = new TextPart("plain") { Text = content }
        };
        message.From.Add(MailboxAddress.Parse(_options.From));
        message.To.Add(MailboxAddress.Parse(email));
        await DeliverAsync(message, ct);
    }

    public async Task SendReceiptAsync(string email, string receiptNo, long amount, byte[] pdf,
        CancellationToken ct = default)
    {
        var body = new Multipart("mixed")
        {
            new TextPart("plain")
            {
                Text = $"Thanh toán đã được ghi nhận. Biên nhận {receiptNo}, số tiền {amount:N0} VND. Tệp PDF đính kèm là biên nhận nội bộ, không phải hóa đơn điện tử.",
                ContentTransferEncoding = ContentEncoding.QuotedPrintable
            },
            new MimePart("application", "pdf")
            {
                Content = new MimeContent(new MemoryStream(pdf)),
                ContentDisposition = new ContentDisposition(ContentDisposition.Attachment),
                ContentTransferEncoding = ContentEncoding.Base64,
                FileName = $"receipt-{receiptNo}.pdf"
            }
        };
        using var message = new MimeMessage
        {
            Subject = $"Kinetra | Biên nhận {receiptNo}",
            Body = body
        };
        message.From.Add(MailboxAddress.Parse(_options.From));
        message.To.Add(MailboxAddress.Parse(email));
        await DeliverAsync(message, ct);
    }

    private async Task DeliverAsync(MimeMessage message, CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(15));
        try
        {
            if (_options.Mode == EmailOptions.Pickup)
            {
                string directory = Path.GetFullPath(_options.PickupDirectory, _environment.ContentRootPath);
                Directory.CreateDirectory(directory);
                await message.WriteToAsync(Path.Combine(directory, $"{Guid.NewGuid():N}.eml"), timeout.Token);
            }
            else if (_options.Mode == EmailOptions.Smtp)
            {
                await SendViaSmtpAsync(message, timeout.Token);
            }
            else
            {
                throw new EmailDeliveryException();
            }
        }
        catch (Exception ex) when (!ct.IsCancellationRequested &&
                                   ex is IOException or SocketException or UnauthorizedAccessException or
                                   CommandException or ProtocolException or AuthenticationException or SslHandshakeException or
                                   ParseException or NotSupportedException or OperationCanceledException)
        {
            // Provider replies can include addresses, so only record the error type.
            _logger.LogWarning("Email transport failed with {ErrorType}", ex.GetType().Name);
            throw new EmailDeliveryException();
        }
    }

    private MimeMessage CreateMessage(string email, string code, DateTime expiresAt)
    {
        string expiration = expiresAt.AddHours(7).ToString("HH:mm dd/MM/yyyy", CultureInfo.InvariantCulture);
        var message = new MimeMessage
        {
            Subject = "Kinetra | Mã xác thực email",
            Body = new TextPart("plain")
            {
                Text = $"OTP: {code}\nMã có hiệu lực đến {expiration} (giờ Việt Nam).\nVui lòng giữ kín mã xác thực.",
                ContentTransferEncoding = ContentEncoding.QuotedPrintable
            }
        };
        message.From.Add(MailboxAddress.Parse(_options.From));
        message.To.Add(MailboxAddress.Parse(email));
        return message;
    }

    private async Task SendViaSmtpAsync(MimeMessage message, CancellationToken ct)
    {
        await using var client = new SmtpClient();
        SecureSocketOptions socketOptions = _options.Port == 465
            ? SecureSocketOptions.SslOnConnect
            : SecureSocketOptions.StartTls;
        await client.ConnectAsync(_options.Host, _options.Port, socketOptions, ct);
        if (!string.IsNullOrWhiteSpace(_options.Username) && !string.IsNullOrWhiteSpace(_options.Password))
        {
            await client.AuthenticateAsync(_options.Username, _options.Password, ct);
        }

        var result = await client.SendAsync(message, ct);
        if (result.AcceptedRecipients.Count == 0)
        {
            throw new EmailDeliveryException();
        }

        await client.DisconnectAsync(quit: true, ct);
    }
}
