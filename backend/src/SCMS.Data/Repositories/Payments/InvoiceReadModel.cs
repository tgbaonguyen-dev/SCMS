namespace SCMS.Data.Repositories.Payments;

public class InvoiceReadModel
{
    public int Id { get; init; }
    public string ReceiptNo { get; init; } = string.Empty;
    public string Kind { get; init; } = string.Empty;
    public string OrderCode { get; init; } = string.Empty;
    public int OrderId { get; init; }
    public int MemberId { get; init; }
    public string MemberEmail { get; init; } = string.Empty;
    public string MemberCode { get; init; } = string.Empty;
    public string PayerName { get; init; } = string.Empty;
    public string Content { get; init; } = string.Empty;
    public long Amount { get; init; }
    public string? Method { get; init; }
    public int? CollectedBy { get; init; }
    public string? CollectedByName { get; init; }
    public int? OriginalId { get; init; }
    public string? Reason { get; init; }
    public DateTime IssuedAt { get; init; }
}
