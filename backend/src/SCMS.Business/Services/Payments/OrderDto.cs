using SCMS.Data.Repositories.Payments;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Payments;

public class OrderDto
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
    public string TransferContent { get; init; } = string.Empty;
    public string? AccountName { get; init; }
    public string? AccountNumber { get; init; }
    public DateTime CreatedAt { get; init; }

    public static OrderDto From(Order order)
    {
        PaymentQr? qr = PaymentQr.ReadStored(order.QrContent);
        return new OrderDto
        {
            Id = order.Id,
            OrderCode = order.OrderCode,
            MemberId = order.MemberId,
            MemberName = order.Member.FullName,
            OrderType = order.OrderType,
            Amount = order.Amount,
            Status = order.Status,
            ExpiresAt = order.ExpiresAt,
            PaidAt = order.PaidAt,
            ProviderRef = order.ProviderRef,
            QrContent = qr?.QrContent ?? order.QrContent,
            TransferContent = PaymentTransferCode.FromOrderId(order.Id),
            AccountName = qr?.AccountName,
            AccountNumber = qr?.AccountNumber,
            CreatedAt = order.CreatedAt
        };
    }

    public static OrderDto From(OrderReadModel order)
    {
        PaymentQr? qr = PaymentQr.ReadStored(order.QrContent);
        return new OrderDto
        {
            ItemName = order.ItemName,
            MemberCode = order.MemberCode,
            PaymentMethod = order.PaymentMethod,
            ReceivedAmount = order.ReceivedAmount,
            InvoiceId = order.InvoiceId,
            Id = order.Id,
            OrderCode = order.OrderCode,
            MemberId = order.MemberId,
            MemberName = order.MemberName,
            OrderType = order.OrderType,
            Amount = order.Amount,
            Status = order.Status,
            ExpiresAt = order.ExpiresAt,
            PaidAt = order.PaidAt,
            ProviderRef = order.ProviderRef,
            QrContent = qr?.QrContent ?? order.QrContent,
            TransferContent = PaymentTransferCode.FromOrderId(order.Id),
            AccountName = qr?.AccountName,
            AccountNumber = qr?.AccountNumber,
            CreatedAt = order.CreatedAt
        };
    }
}
