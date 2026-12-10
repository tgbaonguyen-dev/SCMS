using System.Globalization;
using System.Net;
using MimeKit;

namespace SCMS.Api.Email;

internal static class TransactionEmailTemplate
{
    public static BodyBuilder Otp(string code, DateTime expiresAt)
    {
        string expiration = expiresAt.AddHours(7).ToString("HH:mm dd/MM/yyyy", CultureInfo.InvariantCulture);
        return new BodyBuilder
        {
            TextBody = $"OTP: {code}\nMã có hiệu lực đến {expiration} (giờ Việt Nam).\nVui lòng giữ kín mã xác thực.",
            HtmlBody = RenderHtml("Xác thực email", "Mã OTP của bạn", code,
                $"Mã có hiệu lực đến {expiration} (giờ Việt Nam). Vui lòng giữ kín mã xác thực.")
        };
    }

    public static BodyBuilder Receipt(string receiptNo, long amount)
    {
        string total = amount.ToString("N0", CultureInfo.GetCultureInfo("vi-VN")) + " VND";
        const string note = "Tệp PDF đính kèm là biên nhận nội bộ, không phải hóa đơn điện tử.";
        return new BodyBuilder
        {
            TextBody = $"Thanh toán đã được ghi nhận. Biên nhận {receiptNo}, số tiền {total}. {note}",
            HtmlBody = RenderHtml("Biên nhận thanh toán", $"Số biên nhận: {receiptNo}", total, note)
        };
    }

    private static string RenderHtml(string title, string label, string value, string note)
    {
        return $"""
            <!doctype html>
            <html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
            <body style="margin:0;padding:20px 12px;background:#f4f4f4;color:#121212;font-family:Arial,sans-serif">
            <table role="presentation" align="center" width="100%" cellspacing="0" cellpadding="0"
                   style="max-width:520px;margin:auto;background:white;border:1px solid #ddd">
              <tr><td style="background:#121212;color:white;border-bottom:4px solid #ff7a00;padding:16px 24px;font-weight:bold;letter-spacing:2px">KINETRA</td></tr>
              <tr><td style="padding:24px">
                <h1 style="margin:0 0 20px;font-size:24px">{WebUtility.HtmlEncode(title)}</h1>
                <p style="margin:0;color:#555">{WebUtility.HtmlEncode(label)}</p>
                <p style="margin:6px 0 20px;font-size:30px;font-weight:bold">{WebUtility.HtmlEncode(value)}</p>
                <p style="margin:0;line-height:1.5">{WebUtility.HtmlEncode(note)}</p>
              </td></tr>
            </table></body></html>
            """;
    }
}
