using System.Globalization;
using System.Net;
using MimeKit;
using SCMS.Business.Common;

namespace SCMS.Api.Email;

internal static class TransactionEmailTemplate
{
    public const string LogoId = "kinetra-logo@kinetra";
    public const string LogoFile = "kinetra-logo.png";

    public static MimeEntity ToMimeBody(BodyBuilder body)
    {
        var logo = body.LinkedResources.Add(LogoFile, KinetraLogo.Png, new ContentType("image", "png"));
        logo.ContentId = LogoId;
        return body.ToMessageBody();
    }

    public static BodyBuilder Otp(string code, DateTime expiresAt)
    {
        string expiration = expiresAt.AddHours(7).ToString("HH:mm dd/MM/yyyy", CultureInfo.InvariantCulture);
        return new BodyBuilder
        {
            TextBody = $"OTP: {code}\nMã có hiệu lực đến {expiration} (giờ Việt Nam).\nVui lòng giữ kín mã xác thực.",
            HtmlBody = RenderHtml("Xác thực email", "Mã OTP của bạn", code,
                $"Mã có hiệu lực đến {expiration} (giờ Việt Nam).", "Vui lòng giữ kín mã xác thực.", "6px")
        };
    }

    private static string RenderHtml(string title, string label, string value, string detail, string note, string spacing)
    {
        return $"""
            <!doctype html>
            <html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
            <body style="margin:0;background:#ffffff;color:#171717;font-family:Arial,sans-serif">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#f2f1ef;text-align:center">
              <tr><td align="center" style="padding:40px 16px 8px;background:#e9e7e4">
                <img src="cid:{LogoId}" alt="Kinetra" width="72" height="72" style="display:block;border:0">
                <p style="margin:10px 0 12px;font-size:13px;font-weight:bold;letter-spacing:2px">KINETRA</p>
              </td></tr>
              <tr><td style="padding:24px 16px"><h1 style="margin:0;font-size:28px;line-height:1.3">{WebUtility.HtmlEncode(title)}</h1></td></tr>
              <tr><td style="padding:0 6%">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;text-align:center">
                <tr><td style="padding:32px 12px">
                  <p style="margin:0;color:#555">{WebUtility.HtmlEncode(label)}</p>
                  <p style="margin:20px 0;font-size:32px;line-height:1.3;font-weight:bold;letter-spacing:{spacing}">{WebUtility.HtmlEncode(value)}</p>
                  <p style="margin:0;color:#555;font-size:14px;line-height:1.6">{WebUtility.HtmlEncode(detail)}</p>
                </td></tr></table>
              </td></tr>
              <tr><td style="padding:24px 8% 36px;font-size:14px;line-height:1.6;color:#555">{WebUtility.HtmlEncode(note)}</td></tr>
            </table></td></tr></table></body></html>
            """;
    }
}
