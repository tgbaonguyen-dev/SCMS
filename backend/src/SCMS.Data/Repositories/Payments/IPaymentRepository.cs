using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Payments;

public interface IPaymentRepository
{
    void ClearTracking();
    Task<(IReadOnlyList<TransactionHistoryRow> Items, int TotalCount)> GetTransactionHistoryAsync(
        int? memberId, string? keyword, string? status, string? method, DateTime? fromUtc, DateTime? toUtc,
        int page, int pageSize, string? sortBy = null, string? sortDir = null, CancellationToken ct = default);
    Task<List<DateTime>> GetRecentQrIssuesAsync(int memberId, DateTime since, CancellationToken ct);
    Task<DateTime?> GetLastQrBlockAsync(int memberId, DateTime since, CancellationToken ct);
    Task<Order?> GetOrderForUpdateAsync(int id, CancellationToken ct = default);
    Task<Order?> GetOrderByProviderRefAsync(string providerRef, CancellationToken ct);
    Task<OrderReadModel?> GetOrderAsync(int id, CancellationToken ct = default);
    Task<(IReadOnlyList<OrderReadModel> Items, int TotalCount)> GetOrdersAsync(
        int? memberId, DateTime? fromUtc, DateTime? toUtc, string? status,
        string? orderType, string? keyword, int page, int pageSize, CancellationToken ct = default);
    Task<InvoiceReadModel?> GetInvoiceAsync(int id, CancellationToken ct = default);
    Task<Invoice?> GetInvoiceForUpdateAsync(int id, CancellationToken ct = default);
    Task<IReadOnlyList<InvoiceReadModel>> GetInvoiceRevisionsAsync(int originalId, CancellationToken ct = default);
    Task<bool> HasVoidInvoiceAsync(int originalId, CancellationToken ct = default);
    Task<bool> HasOriginalInvoiceAsync(int orderId, CancellationToken ct = default);
    Task<IReadOnlyList<ReviewItemRow>> GetReviewItemsAsync(CancellationToken ct = default);
    Task<Payment?> GetDuplicatePaymentForUpdateAsync(int id, CancellationToken ct = default);
    Task<Enrollment?> GetAwaitingRefundEnrollmentForUpdateAsync(int id, CancellationToken ct = default);
    Task<EnrollmentRefund> GetEnrollmentRefundAsync(int enrollmentId, CancellationToken ct);
    Task<DateTime?> GetLastReceivedAtAsync(int orderId, CancellationToken ct);
    Task<bool> HasRefundReferenceAsync(DateOnly date, string reference, CancellationToken ct);
    Task<long> GetRefundedAmountAsync(string sourceType, int sourceId, CancellationToken ct = default);
    Task<long> GetReceivedAmountAsync(int orderId, CancellationToken ct = default);
    Task<Payment?> GetFirstUnresolvedPaymentAsync(int orderId, CancellationToken ct = default);
    Task<bool> HasPendingDifferenceAsync(int sourceOrderId, CancellationToken ct = default);
    Task<List<Order>> GetOtherPendingDifferenceOrdersAsync(int sourceEnrollmentId, int excludeOrderId, CancellationToken ct = default);
    Task<Payment?> GetPaymentByTransactionIdAsync(string transactionId, CancellationToken ct = default);
    Task<List<int>> GetReviewStaffIdsAsync(CancellationToken ct = default);
    Task<DateOnly?> GetLastMembershipEndAsync(int memberId, int excludeId, CancellationToken ct = default);
    Task<List<int>> GetPendingQrCancellationIdsAsync(int afterId, CancellationToken ct);
    Task<Order?> GetPendingQrCancellationAsync(int id, CancellationToken ct);
    Task ClearPendingQrCancellationAsync(int id, CancellationToken ct);
    Task<IReadOnlyList<int>> GetExpiredPendingOrderIdsAsync(DateTime now, int afterId, CancellationToken ct = default);
    Task<IReadOnlyList<int>> GetReconciliationOrderIdsAsync(DateTime now, DateTime retryBefore, CancellationToken ct = default);
    Task<(IReadOnlyList<InvoiceReadModel> Items, int TotalCount)> GetInvoicesAsync(
        int? memberId, DateTime? fromUtc, DateTime? toUtc, string? keyword,
        int page, int pageSize, CancellationToken ct = default);
    Task<(IReadOnlyList<RefundHistoryRow> Items, int TotalCount)> GetRefundsAsync(
        DateOnly? fromDate, DateOnly? toDate, string? sourceType,
        int page, int pageSize, CancellationToken ct = default);
    Task<int> NextInvoiceIdAsync(CancellationToken ct = default);
    void AddPayment(Payment payment);
    void AddInvoice(Invoice invoice);
    void AddAuditLog(AuditLog auditLog);
    void AddNotification(Notification notification);
    void AddRefund(RefundRecord refund);
}
