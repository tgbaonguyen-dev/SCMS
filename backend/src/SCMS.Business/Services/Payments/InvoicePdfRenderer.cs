using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using SCMS.Business.Common;

namespace SCMS.Business.Services.Payments;

public static class InvoicePdfRenderer
{
    public static byte[] Render(InvoiceDetailDto detail)
    {
        return Render(new ReceiptPresentation(detail));
    }

    public static byte[] Render(ReceiptPresentation receipt)
    {
        QuestPDF.Settings.License = LicenseType.Community;
        return Document.Create(document =>
        {
            document.Page(page =>
            {
                page.Size(PageSizes.A5);
                page.Margin(28);
                page.DefaultTextStyle(style => style.FontSize(10).FontColor("#181818"));
                page.Header().Row(row =>
                {
                    row.ConstantItem(28).Image(KinetraLogo.Png);
                    row.RelativeItem().PaddingLeft(8).AlignMiddle().Text("KINETRA").Bold().FontSize(13);
                });
                page.Content().PaddingVertical(16).Column(column =>
                {
                    column.Item().Text(receipt.Title).Bold().FontSize(19);
                    if (receipt.Status != null)
                    {
                        column.Item().PaddingTop(5).Text(receipt.Status).Bold().FontColor("#9F2D17");
                    }
                    column.Item().PaddingTop(12).Element(Divider);
                    column.Item().PaddingVertical(11).Row(row =>
                    {
                        Summary(row.RelativeItem(), "Mã đơn", receipt.OrderCode);
                        Summary(row.RelativeItem(1.4f), "Ngày phát hành", receipt.IssuedAt);
                        Summary(row.RelativeItem(), "Phương thức", receipt.Method);
                    });
                    column.Item().Element(Divider);
                    column.Item().PaddingTop(16).PaddingBottom(6).Background("#F1F1F1").Padding(8)
                        .Text("Thông tin thanh toán").Bold().FontSize(13);
                    foreach (var field in receipt.Rows)
                    {
                        column.Item().PaddingHorizontal(8).PaddingVertical(5).Row(row =>
                        {
                            row.RelativeItem(2).Text(field.Label).FontColor("#555555");
                            row.RelativeItem(3).Text(field.Value);
                        });
                    }
                    column.Item().PaddingTop(9).Element(Divider);
                    column.Item().Padding(8).Row(row =>
                    {
                        row.RelativeItem().AlignMiddle().Text("Số tiền").Bold().FontSize(11);
                        row.RelativeItem(2).AlignRight().Text(receipt.Total).Bold().FontSize(15);
                    });
                    column.Item().Element(Divider);
                });
                page.Footer().Column(column =>
                {
                    column.Item().Text("Bạn cần hỗ trợ?").Bold();
                    column.Item().PaddingTop(4).Text("Vui lòng cung cấp số biên nhận khi liên hệ quầy lễ tân.").FontSize(9);
                    column.Item().PaddingTop(12).Text(ReceiptPresentation.Disclaimer).FontSize(8).FontColor("#595959");
                });
            });
        }).GeneratePdf();
    }

    private static void Summary(IContainer container, string label, string value)
    {
        container.Column(column =>
        {
            column.Item().Text(label).FontSize(9).FontColor("#555555");
            column.Item().PaddingTop(5).Text(value).Bold();
        });
    }

    private static void Divider(IContainer container)
    {
        container.LineHorizontal(0.8f).LineColor("#CCCCCC").LineDashPattern([3, 2]);
    }
}
