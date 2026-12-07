namespace SCMS.Business.Services.Payments;

public sealed class VoidInvoiceRequest
{
    public string Reason { get; set; } = string.Empty;
    public bool Confirm { get; set; }
}
