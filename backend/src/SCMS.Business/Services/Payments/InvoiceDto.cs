using SCMS.Data.Repositories.Payments;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Payments;

public class InvoiceDto
{
    public int Id { get; init; }
    public string ReceiptNo { get; init; } = string.Empty;
    public string Kind { get; init; } = string.Empty;
    internal string OrderCode { get; init; } = string.Empty;
    public int OrderId { get; init; }
    public int MemberId { get; init; }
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

    public static InvoiceDto From(Invoice invoice, string memberCode)
    {
        return new InvoiceDto
        {
            Id = invoice.Id,
            ReceiptNo = invoice.ReceiptNo,
            Kind = invoice.Kind,
            OrderId = invoice.OrderId,
            OrderCode = invoice.Order.OrderCode,
            MemberId = invoice.Order.MemberId,
            MemberCode = memberCode,
            PayerName = invoice.PayerName,
            Content = invoice.Content,
            Amount = invoice.Amount,
            Method = invoice.Payment?.Method,
            CollectedBy = invoice.Payment?.CollectedBy,
            CollectedByName = invoice.Payment?.CollectedByNavigation?.FullName,
            OriginalId = invoice.OriginalId,
            Reason = invoice.Reason,
            IssuedAt = invoice.IssuedAt
        };
    }

    public static InvoiceDto From(InvoiceReadModel invoice)
    {
        return new InvoiceDto
        {
            Id = invoice.Id,
            ReceiptNo = invoice.ReceiptNo,
            Kind = invoice.Kind,
            OrderId = invoice.OrderId,
            OrderCode = invoice.OrderCode,
            MemberId = invoice.MemberId,
            MemberCode = invoice.MemberCode,
            PayerName = invoice.PayerName,
            Content = invoice.Content,
            Amount = invoice.Amount,
            Method = invoice.Method,
            CollectedBy = invoice.CollectedBy,
            CollectedByName = invoice.CollectedByName,
            OriginalId = invoice.OriginalId,
            Reason = invoice.Reason,
            IssuedAt = invoice.IssuedAt
        };
    }
}
