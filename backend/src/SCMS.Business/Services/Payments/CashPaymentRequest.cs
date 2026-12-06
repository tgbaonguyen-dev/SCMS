namespace SCMS.Business.Services.Payments;

public class CashPaymentRequest
{
    public long AmountReceived { get; set; }
    public string? Note { get; set; }
}
