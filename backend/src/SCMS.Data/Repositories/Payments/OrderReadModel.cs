namespace SCMS.Data.Repositories.Payments;

public class OrderReadModel
{
    public int Id { get; init; }
    public string OrderCode { get; init; } = string.Empty;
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
