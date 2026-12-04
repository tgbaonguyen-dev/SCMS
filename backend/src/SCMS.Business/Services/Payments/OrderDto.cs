using System.Text.Json;
using SCMS.Data.Repositories.Payments;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Payments;

public class OrderDto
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
    public string TransferContent { get; init; } = string.Empty;
    public string? AccountName { get; init; }
    public string? AccountNumber { get; init; }
    public DateTime CreatedAt { get; init; }

    public static OrderDto From(Order order)
    {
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
            QrContent = ReadQr(order.QrContent)?.QrContent ?? order.QrContent,
            TransferContent = PaymentTransferCode.FromOrderId(order.Id),
            AccountName = ReadQr(order.QrContent)?.AccountName,
            AccountNumber = ReadQr(order.QrContent)?.AccountNumber,
            CreatedAt = order.CreatedAt
        };
    }

    public static OrderDto From(OrderReadModel order)
    {
        return new OrderDto
        {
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
            QrContent = ReadQr(order.QrContent)?.QrContent ?? order.QrContent,
            TransferContent = PaymentTransferCode.FromOrderId(order.Id),
            AccountName = ReadQr(order.QrContent)?.AccountName,
            AccountNumber = ReadQr(order.QrContent)?.AccountNumber,
            CreatedAt = order.CreatedAt
        };
    }

    private static PaymentQr? ReadQr(string? value)
    {
        if (string.IsNullOrWhiteSpace(value) || !value.StartsWith('{'))
        {
            return null;
        }

        try
        {
            return JsonSerializer.Deserialize<PaymentQr>(value);
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
