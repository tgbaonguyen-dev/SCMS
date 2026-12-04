namespace SCMS.Business.Services.Reporting;

public sealed record ReportTable(string Name, IReadOnlyList<string> Headers,
    IReadOnlyList<IReadOnlyList<object?>> Rows);
