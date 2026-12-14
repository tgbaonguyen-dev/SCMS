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
                    SetExcelValue(sheet.Cell(row + 6, column + 1), table.Rows[row][column]);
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
                                foreach (object? value in row)
                                {
                                    pdfTable.Cell().BorderBottom(0.3f).Padding(3)
                                        .Text(FormatValue(value));
                                }
                            }
                        });
                        bool secondColumnIsId = table.Headers.Count >= 2 &&
                            table.Headers[1].StartsWith("Mã ", StringComparison.OrdinalIgnoreCase);
                        if (!secondColumnIsId && table.Rows.Count > 0 && table.Rows[0].Count >= 2 &&
                            table.Rows[0][1] is long or int or double)
                        {
                            double maximum = table.Rows.Max(row => ToNumber(row[1]));
                            foreach (IReadOnlyList<object?> row in table.Rows.Take(10))
                            {
                                double value = ToNumber(row[1]);
                                float width = maximum <= 0 ? 1 : (float)Math.Max(1, value / maximum * 230);
                                column.Item().Row(bar =>
                                {
                                    bar.ConstantItem(150).Text(FormatValue(row[0]));
                                    bar.ConstantItem(width).Height(8).Background(Colors.Blue.Medium);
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
