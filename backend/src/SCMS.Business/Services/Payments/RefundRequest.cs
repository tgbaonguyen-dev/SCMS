namespace SCMS.Business.Services.Payments;

public sealed class RefundRequest
{
    public string SourceType { get; set; } = string.Empty;
    public int SourceId { get; set; }
    public long Amount { get; set; }
    public DateOnly TransferDate { get; set; }
    public string ReferenceCode { get; set; } = string.Empty;
    public string? Note { get; set; }
}
