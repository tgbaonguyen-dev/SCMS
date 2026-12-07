namespace SCMS.Business.Services.Payments;

public class CashPaymentResultDto
{
    public OrderDto Order { get; init; } = new();
    public InvoiceDto Invoice { get; init; } = new();
    public long ChangeAmount { get; init; }
}
