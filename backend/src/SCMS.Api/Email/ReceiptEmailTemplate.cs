using System.Net;
using MimeKit;
using SCMS.Business.Services.Payments;

namespace SCMS.Api.Email;

internal static class ReceiptEmailTemplate
{
    public static BodyBuilder Create(ReceiptPresentation receipt, string? portalBaseUrl)
    {
        string heading = receipt.Status == null ? "Cảm ơn bạn đã thanh toán!" : receipt.Title;
        string message = receipt.Status ?? "Kinetra đã nhận được khoản thanh toán của bạn.";
        string rows = string.Join("\n", receipt.Rows.Select(field => $"""
            <tr>
              <td width="38%" style="padding:8px 10px;color:#505050;vertical-align:top">{field.Label}</td>
              <td style="padding:8px 10px;overflow-wrap:anywhere">{WebUtility.HtmlEncode(field.Value)}</td>
            </tr>
            """));
        string textRows = string.Join("\n", receipt.Rows.Select(field => $"{field.Label}: {field.Value}"));
        const string attachment = "Bạn có thể tải biên nhận PDF từ tệp đính kèm trong email này.";
        const string support = "Khi liên hệ quầy lễ tân, vui lòng cung cấp số biên nhận để được hỗ trợ.";
        string history = "Để xem lại các khoản đã thanh toán, hãy đăng nhập Kinetra và mở mục Biên nhận của tôi.";
        string historyHtml = history;
        if (Uri.TryCreate(portalBaseUrl, UriKind.Absolute, out var portal) &&
            (portal.Scheme == Uri.UriSchemeHttps || (portal.IsLoopback && portal.Scheme == Uri.UriSchemeHttp)))
        {
            string receiptsUrl = new Uri(portal, "/member/receipts").AbsoluteUri;
            string transactionsUrl = new Uri(portal, "/member/transactions").AbsoluteUri;
            history = $"Biên nhận của tôi: {receiptsUrl}\nLịch sử giao dịch: {transactionsUrl}";
            historyHtml = $"""
                <a href="{WebUtility.HtmlEncode(receiptsUrl)}" style="display:block;padding:13px 10px;background:#ff7a00;color:#171717;text-decoration:none;text-align:center;font-weight:bold;border-radius:4px">Xem biên nhận của tôi</a>
                <a href="{WebUtility.HtmlEncode(transactionsUrl)}" style="display:inline-block;margin-top:20px;padding:10px 16px;border:1px solid #a74400;color:#923c00;text-decoration:none;border-radius:4px">Xem lịch sử giao dịch</a>
                """;
        }

        return new BodyBuilder
        {
            TextBody = $"""
                {heading}
                {message}

                Mã đơn: {receipt.OrderCode}
                Ngày phát hành: {receipt.IssuedAt}
                Phương thức: {receipt.Method}
                {textRows}
                Số tiền: {receipt.Total}

                {attachment}
                {history}

                {support}
                {ReceiptPresentation.Disclaimer}
                """,
            HtmlBody = $$"""
                <!doctype html>
                <html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
                <style>
                  @media only screen and (max-width:480px) {
                    .summary td {display:block!important;width:auto!important;padding:6px 0!important}
                    .summary strong {display:inline!important;margin-left:8px}
                  }
                </style></head>
                <body style="margin:0;background:#f6f6f6;color:#171717;font:15px/1.5 Arial,sans-serif">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr><td align="center">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#fff;text-align:left">
                  <tr><td style="padding:36px 6%">
                    <img src="cid:{{TransactionEmailTemplate.LogoId}}" width="48" height="48" alt="Kinetra" style="vertical-align:middle">
                    <strong style="vertical-align:middle;letter-spacing:1px;font-size:18px">&nbsp; KINETRA</strong>
                    <h1 style="font-size:26px;line-height:1.25;margin:30px 0 10px">{{heading}}</h1>
                    <p style="margin:0 0 24px">{{message}}</p>
                    <table role="presentation" class="summary" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px dashed #ccc;border-bottom:1px dashed #ccc;font-size:14px">
                      <tr>
                        <td width="30%" style="padding:20px 0">Mã đơn <strong style="display:block;margin-top:6px">{{WebUtility.HtmlEncode(receipt.OrderCode)}}</strong></td>
                        <td width="40%" style="padding:20px 0">Ngày phát hành <strong style="display:block;margin-top:6px">{{receipt.IssuedAt}}</strong></td>
                        <td width="30%" style="padding:20px 0">Phương thức <strong style="display:block;margin-top:6px">{{WebUtility.HtmlEncode(receipt.Method)}}</strong></td>
                      </tr>
                    </table>
                    <h2 style="font-size:19px;background:#f1f1f1;padding:10px;margin:26px 0 6px">Thông tin thanh toán</h2>
                    <table width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;font-size:15px">
                      {{rows}}
                      <tr>
                        <td style="padding:16px 10px;border-top:1px dashed #ccc;font-weight:bold">Số tiền</td>
                        <td style="padding:16px 10px;border-top:1px dashed #ccc;font-size:20px;font-weight:bold;text-align:right">{{receipt.Total}}</td>
                      </tr>
                    </table>
                    <p style="padding-top:18px;border-top:1px dashed #ccc;margin:0 0 18px">{{attachment}}</p>
                    {{historyHtml}}
                    <h2 style="font-size:18px;border-top:1px solid #ddd;margin:28px 0 6px;padding-top:22px">Bạn cần hỗ trợ?</h2>
                    <p style="margin:0">{{support}}</p>
                  </td></tr>
                  <tr><td align="center" style="background:#f6f6f6;color:#555;font-size:13px;padding:24px 12px">
                    <img src="cid:{{TransactionEmailTemplate.LogoId}}" width="28" height="28" alt="Kinetra" style="display:block;margin-bottom:10px">
                    {{ReceiptPresentation.Disclaimer}}
                  </td></tr>
                  </table>
                </td></tr></table></body></html>
                """
        };
    }
}
