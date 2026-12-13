using System.Globalization;

namespace SCMS.Business.Services.Payments;

public sealed class ReceiptPresentation
{
    public const string Disclaimer = "Biên nhận nội bộ, không phải hóa đơn điện tử";
    public string ReceiptNo { get; }
    public string OrderCode { get; }
    public string IssuedAt { get; }
    public string Method { get; }
    public string Total { get; }
    public string Title { get; }
    public string? Status { get; }
    public IReadOnlyList<(string Label, string Value)> Rows { get; }

    public ReceiptPresentation(InvoiceDetailDto detail)
    {
        InvoiceDto invoice = detail.Invoice;
        ReceiptNo = invoice.ReceiptNo;
        OrderCode = invoice.OrderCode;
        IssuedAt = invoice.IssuedAt.AddHours(7).ToString("dd/MM/yyyy HH:mm", CultureInfo.InvariantCulture);
        Method = invoice.Method switch
        {
            "CASH" => "Tiền mặt",
            "VIETQR" => "VietQR",
            _ => invoice.Method ?? "—"
        };
        Total = invoice.Amount.ToString("N0", CultureInfo.GetCultureInfo("vi-VN")) + " VND";
        Title = invoice.Kind switch
        {
            "VOID" => "Bản hủy biên nhận",
            "ADJUSTMENT" => "Biên nhận điều chỉnh",
            _ => "Biên nhận thanh toán"
        };
        if (detail.HasVoid && invoice.Kind != "VOID")
        {
            Status = "Biên nhận gốc đã có bản hủy.";
        }

        var rows = new List<(string Label, string Value)>
        {
            ("Số biên nhận", ReceiptNo),
            ("Nội dung", invoice.Content),
            ("Người nộp", invoice.PayerName),
            ("Mã thành viên", invoice.MemberCode)
        };
        if (invoice.CollectedBy.HasValue)
        {
            rows.Add(("Người thu", invoice.CollectedByName ?? invoice.CollectedBy.Value.ToString(CultureInfo.InvariantCulture)));
        }
        if (invoice.Kind != "ORIGINAL")
        {
            rows.Add(("Lý do", invoice.Reason ?? "—"));
        }
        Rows = rows;
    }
}
