using System.Globalization;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace SCMS.Business.Services.Payments;

public static class InvoicePdfRenderer
{
    public static byte[] Render(InvoiceDetailDto detail)
    {
        QuestPDF.Settings.License = LicenseType.Community;
        InvoiceDto invoice = detail.Invoice;
        return Document.Create(document =>
        {
            document.Page(page =>
            {
                page.Size(PageSizes.A5);
                page.Margin(25);
                page.DefaultTextStyle(style => style.FontSize(11));
                page.Header().Column(column =>
                {
                    column.Item().Background("#121212").Padding(12).Text("KINETRA SPORTS CENTER")
                        .Bold().FontSize(12).FontColor("#FFFFFF");
                    column.Item().Height(3).Background("#FF7A00");
                    column.Item().PaddingTop(14).Text("Biên nhận thanh toán").Bold().FontSize(20);
                });
                page.Content().PaddingVertical(15).Column(column =>
                {
                    column.Spacing(8);
                    column.Item().Text($"Số biên nhận: {invoice.ReceiptNo}");
                    column.Item().Text($"Ngày phát hành: {invoice.IssuedAt.AddHours(7):dd/MM/yyyy HH:mm}");
                    column.Item().Text($"Họ tên người nộp: {invoice.PayerName}");
                    column.Item().Text($"Mã thành viên: {invoice.MemberCode}");
                    column.Item().Text($"Nội dung: {invoice.Content}");
                    column.Item().Text($"Phương thức: {invoice.Method ?? "-"}");
                    if (invoice.CollectedBy.HasValue)
                    {
                        column.Item().Text($"Người thu: {invoice.CollectedByName ?? invoice.CollectedBy.Value.ToString(CultureInfo.InvariantCulture)}");
                    }

                    column.Item().BorderLeft(3).BorderColor("#FF7A00").Background("#F5F5F5").Padding(10)
                        .Text($"Số tiền: {invoice.Amount.ToString("N0", CultureInfo.GetCultureInfo("vi-VN"))} VND")
                        .Bold().FontSize(16);
                    if (detail.HasVoid)
                    {
                        column.Item().Text("Đã có bản hủy liên kết với biên nhận này.");
                    }

                    if (invoice.Kind != "ORIGINAL")
                    {
                        column.Item().Text($"Loại: {invoice.Kind}; lý do: {invoice.Reason}");
                    }
                });
                page.Footer().BorderTop(1).BorderColor("#DDDDDD").PaddingTop(6).Text("Biên nhận nội bộ, không phải hóa đơn điện tử").FontSize(9);
            });
        }).GeneratePdf();
    }
}
