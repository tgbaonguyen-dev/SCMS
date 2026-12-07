namespace SCMS.Data.Repositories.Payments;

public class TransactionHistoryRow
{
    public string OrderCode { get; init; } = string.Empty;
    public int? PaymentId { get; init; }
    public string? ProviderTxnId { get; init; }
    public string Method { get; init; } = string.Empty;
    public long Amount { get; init; }
    public DateTime? QrCreatedAt { get; init; }
    public DateTime? PaidAt { get; init; }
    public string Status { get; init; } = string.Empty;
}
