using System.Text.Json;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Payments;

namespace SCMS.Business.Services.Interfaces;

public interface IPaymentService
{
    Task<PagedResult<TransactionHistoryDto>> GetTransactionHistoryAsync(
        int? memberId, string? keyword, string? status, string? method, DateOnly? fromDate, DateOnly? toDate,
        int? page, int? pageSize, CancellationToken ct = default);
    Task<CashPaymentResultDto> PayCashAsync(int id, CashPaymentRequest request, CancellationToken ct = default);
    Task CancelMembershipOrderAsync(int id, CancellationToken ct = default);
    Task<OrderQrDto> CreateQrAsync(int id, CancellationToken ct = default);
    Task<bool> HandleWebhookAsync(JsonElement payload, CancellationToken ct = default);
    Task<OrderDto> GetOrderAsync(int id, CancellationToken ct = default);
    Task<PagedResult<OrderDto>> GetOrdersAsync(DateOnly? date, string? status,
        string? orderType, int? memberId, int? page, int? pageSize, CancellationToken ct = default);
    Task<PagedResult<InvoiceDto>> GetInvoicesAsync(
        DateOnly? fromDate, DateOnly? toDate, int? memberId, string? keyword, int? page, int? pageSize,
        CancellationToken ct = default);
    Task<InvoiceDetailDto> GetInvoiceAsync(int id, CancellationToken ct = default);
    Task<InvoiceDto> VoidInvoiceAsync(int id, VoidInvoiceRequest request, CancellationToken ct = default);
    Task<InvoiceDto> AdjustInvoiceAsync(int id, AdjustInvoiceRequest request, CancellationToken ct = default);
    Task<byte[]> GetInvoicePdfAsync(int id, CancellationToken ct = default);
    Task<PagedResult<ReviewItemDto>> GetReviewItemsAsync(string? type, int? page,
        int? pageSize, CancellationToken ct = default);
    Task<ResolveOrderDto> ResolveOrderAsync(int id, ResolveOrderRequest request, CancellationToken ct = default);
    Task<RefundDto> RecordRefundAsync(RefundRequest request, CancellationToken ct = default);
    Task<PagedResult<RefundHistoryItemDto>> GetRefundsAsync(
        DateOnly? fromDate, DateOnly? toDate, string? sourceType,
        int? page, int? pageSize, CancellationToken ct = default);
}
