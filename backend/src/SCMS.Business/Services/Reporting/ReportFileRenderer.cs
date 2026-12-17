using ClosedXML.Excel;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace SCMS.Business.Services.Reporting;

public static class ReportFileRenderer
{
    public static byte[] RenderExcel(string title, string filters, string exporter,
        DateTime exportedAt, IReadOnlyList<ReportTable> tables)
    {
        using var workbook = new XLWorkbook();
        foreach (ReportTable table in tables)
        {
            IXLWorksheet sheet = workbook.Worksheets.Add(table.Name);
            sheet.Cell(1, 1).Value = title;
            sheet.Cell(2, 1).Value = $"Bộ lọc: {filters}";
            sheet.Cell(3, 1).Value = $"Xuất lúc: {exportedAt.AddHours(7):dd/MM/yyyy HH:mm} — {exporter}";
            for (int column = 0; column < table.Headers.Count; column++)
            {
                sheet.Cell(5, column + 1).Value = table.Headers[column];
            }

            for (int row = 0; row < table.Rows.Count; row++)
            {
                for (int column = 0; column < table.Rows[row].Count; column++)
                {
                    IXLCell cell = sheet.Cell(row + 6, column + 1);
                    SetExcelValue(cell, table.Rows[row][column]);
                    if (IsRate(table.Headers[column])) cell.Style.NumberFormat.Format = "0.0%";
                }
            }

            sheet.Range(5, 1, 5, table.Headers.Count).Style.Font.Bold = true;
            sheet.Columns().AdjustToContents();
        }

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        return stream.ToArray();
    }

    public static byte[] RenderPdf(string title, string filters, string exporter,
        DateTime exportedAt, IReadOnlyList<ReportTable> tables)
    {
        QuestPDF.Settings.License = LicenseType.Community;
        return Document.Create(document =>
        {
            document.Page(page =>
            {
                page.Size(PageSizes.A4.Landscape());
                page.Margin(24);
                page.DefaultTextStyle(style => style.FontSize(9));
                page.Header().Column(column =>
                {
                    column.Item().Text(title).Bold().FontSize(17);
                    column.Item().Text($"Bộ lọc: {filters}");
                    column.Item().Text($"Xuất lúc: {exportedAt.AddHours(7):dd/MM/yyyy HH:mm} — {exporter}");
                });
                page.Content().PaddingVertical(12).Column(column =>
                {
                    column.Spacing(10);
                    foreach (ReportTable table in tables)
                    {
                        column.Item().Text(table.Name).Bold().FontSize(12);
                        column.Item().Table(pdfTable =>
                        {
                            pdfTable.ColumnsDefinition(columns =>
                            {
                                foreach (string _ in table.Headers)
                                {
                                    columns.RelativeColumn();
                                }
                            });
                            pdfTable.Header(header =>
                            {
                                foreach (string label in table.Headers)
                                {
                                    header.Cell().BorderBottom(1).Padding(3).Text(label).Bold();
                                }
                            });
                            foreach (IReadOnlyList<object?> row in table.Rows)
                            {
                                for (int i = 0; i < row.Count; i++)
                                {
                                    pdfTable.Cell().BorderBottom(0.3f).Padding(3)
                                        .Text(IsRate(table.Headers[i]) ? $"{ToNumber(row[i]) * 100:0.#}%" : FormatValue(row[i]));
                                }
                            }
                        });
                        string? metric = table.Name switch
                        {
                            "Theo kỳ" => "Thuần",
                            "Lớp" => "Lấp đầy",
                            "Theo lớp" => "Tỷ lệ",
                            "Học viên mới" => "Số lượng",
                            "Lượt vào" => "Số lượt",
                            _ => null
                        };
                        int index = metric == null ? -1 : table.Headers.ToList().IndexOf(metric);
                        if (index >= 0 && table.Rows.Count > 0)
                        {
                            column.Item().Text(metric!).Bold();
                            double maximum = table.Rows.Max(row => Math.Abs(ToNumber(row[index])));
                            foreach (IReadOnlyList<object?> row in table.Rows)
                            {
                                double value = ToNumber(row[index]);
                                float width = maximum <= 0 ? 1 : (float)Math.Max(1, Math.Abs(value) / maximum * 230);
                                column.Item().Row(bar =>
                                {
                                    bar.ConstantItem(150).Text(FormatValue(row[table.Name is "Lớp" or "Theo lớp" ? 1 : 0]));
                                    bar.ConstantItem(width).Height(8).Background(value < 0 ? Colors.Red.Medium : Colors.Blue.Medium);
                                    bar.RelativeItem().AlignRight().Text(IsRate(metric!) ? $"{value * 100:0.#}%" : FormatValue(row[index]));
                                });
                            }
                        }
                    }
                });
                page.Footer().AlignRight().Text(text =>
                {
                    text.Span("Trang ");
                    text.CurrentPageNumber();
                });
            });
        }).GeneratePdf();
    }

    private static void SetExcelValue(IXLCell cell, object? value)
    {
        switch (value)
        {
            case null:
                cell.Value = string.Empty;
                break;
            case long number:
                cell.Value = (double)number;
                cell.Style.NumberFormat.Format = "#,##0";
                break;
            case int number:
                cell.Value = number;
                break;
            case double number:
                cell.Value = number;
                break;
            case DateOnly date:
                cell.Value = date.ToString("dd/MM/yyyy");
                break;
            default:
                cell.Value = value.ToString() ?? string.Empty;
                break;
        }
    }

    private static bool IsRate(string header) => header is "Lấp đầy" or "Tỷ lệ" or "Tỷ lệ có mặt";

    private static string FormatValue(object? value) => value switch
    {
        null => string.Empty,
        DateOnly date => date.ToString("dd/MM/yyyy"),
        long amount => amount.ToString("N0"),
        _ => value.ToString() ?? string.Empty
    };

    private static double ToNumber(object? value) => value switch
    {
        long number => number,
        int number => number,
        double number => number,
        _ => 0
    };
}
