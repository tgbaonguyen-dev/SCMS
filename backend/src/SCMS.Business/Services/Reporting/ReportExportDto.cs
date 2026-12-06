namespace SCMS.Business.Services.Reporting;

public sealed record ReportExportDto(byte[] Content, string ContentType, string FileName);
