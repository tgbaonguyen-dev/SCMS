using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Payments;

public sealed class OrderQrDto
{
    public int OrderId { get; init; }
    public string QrContent { get; init; } = string.Empty;
    public string ProviderRef { get; init; } = string.Empty;
    public string AccountName { get; init; } = string.Empty;
    public string AccountNumber { get; init; } = string.Empty;
    public long Amount { get; init; }
    public string TransferContent { get; init; } = string.Empty;
    public DateTime ExpiresAt { get; init; }

    public static OrderQrDto From(Order order)
    {
        PaymentQr? qr = PaymentQr.ReadStored(order.QrContent);
        return new OrderQrDto
        {
            OrderId = order.Id,
            QrContent = qr?.QrContent ?? order.QrContent ?? string.Empty,
            ProviderRef = qr?.ProviderRef ?? order.ProviderRef ?? string.Empty,
            AccountName = qr?.AccountName ?? string.Empty,
            AccountNumber = qr?.AccountNumber ?? string.Empty,
            Amount = order.Amount,
            TransferContent = PaymentTransferCode.FromOrderId(order.Id),
            ExpiresAt = order.ExpiresAt
        };
    }
}
