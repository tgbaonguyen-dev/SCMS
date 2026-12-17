namespace SCMS.Data.Repositories.Payments;

public class OrderReadModel
{
    public int Id { get; init; }
    public string OrderCode { get; init; } = string.Empty;
    public string? MemberCode { get; init; }
    public string? ItemName { get; init; }
    public string? PaymentMethod { get; init; }
    public long ReceivedAmount { get; init; }
    public int? InvoiceId { get; init; }
    public int MemberId { get; init; }
    public string MemberName { get; init; } = string.Empty;
    public string OrderType { get; init; } = string.Empty;
    public long Amount { get; init; }
    public string Status { get; init; } = string.Empty;
    public DateTime ExpiresAt { get; init; }
    public DateTime? PaidAt { get; init; }
    public string? ProviderRef { get; init; }
    public string? QrContent { get; init; }
    public DateTime CreatedAt { get; init; }
}
