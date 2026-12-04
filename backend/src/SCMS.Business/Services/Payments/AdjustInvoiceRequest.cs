namespace SCMS.Business.Services.Payments;

public sealed class AdjustInvoiceRequest
{
    public string Reason { get; set; } = string.Empty;
    public string? PayerName { get; set; }
    public string? Content { get; set; }
}
