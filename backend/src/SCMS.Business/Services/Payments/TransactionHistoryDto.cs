using SCMS.Data.Repositories.Payments;

namespace SCMS.Business.Services.Payments;

public sealed record TransactionHistoryDto(int OrderId, string MemberName, string? MemberCode, DateTime OrderCreatedAt,
    string OrderCode, string? ProviderTxnId, string? TransactionCode, string Method,
    long Amount, DateTime? QrCreatedAt, DateTime? PaidAt, string Status)
{
    public static TransactionHistoryDto From(TransactionHistoryRow row)
    {
        string? code = row.ProviderTxnId;
        if (code == null && row.PaymentId.HasValue)
        {
            code = $"GD{row.PaymentId:D8}";
        }
        return new TransactionHistoryDto(row.OrderId, row.MemberName, row.MemberCode, row.OrderCreatedAt, row.OrderCode, row.ProviderTxnId, code, row.Method, row.Amount,
            row.QrCreatedAt, row.PaidAt, row.Status);
    }
}
