using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Payments;

public class PaymentRepository : IPaymentRepository
{
    private readonly AppDbContext _db;

    public PaymentRepository(AppDbContext db)
    {
        _db = db;
    }

    public void ClearTracking() => _db.ChangeTracker.Clear();

    public async Task<(IReadOnlyList<TransactionHistoryRow> Items, int TotalCount)> GetTransactionHistoryAsync(
        int? memberId, string? keyword, string? status, string? method, DateTime? fromUtc, DateTime? toUtc,
        int page, int pageSize, string? sortBy = null, string? sortDir = null, CancellationToken ct = default)
    {
        IQueryable<Order> orders = _db.Orders.AsNoTracking();
        if (memberId.HasValue)
        {
            orders = orders.Where(order => order.MemberId == memberId.Value);
        }
        var payments = _db.Payments.Select(p => new
        {
            p.OrderId,
            PaymentId = (int?)p.Id,
            p.ProviderTxnId,
            p.Method,
            p.Amount,
            PaidAt = (DateTime?)p.ReceivedAt,
            p.IsDuplicate,
            RefundedDuplicate = p.DuplicateResolvedAt.HasValue
        });
        // A cash payment can close a QR without a bank transaction for that QR.
        var unpaidCodes = orders
            .Where(o => (o.QrContent != null || o.ProviderRef != null) && !o.Payments.Any(p => p.Method == "VIETQR"))
            .Select(o => new
            {
                OrderId = o.Id,
                PaymentId = (int?)null,
                ProviderTxnId = (string?)null,
                Method = "VIETQR",
                o.Amount,
                PaidAt = (DateTime?)null,
                IsDuplicate = false,
                RefundedDuplicate = false
            });
        DateTime now = DateTime.UtcNow;
        var history = from order in orders
                      join activity in payments.Concat(unpaidCodes) on order.Id equals activity.OrderId
                      select new TransactionHistoryRow
                      {
                          OrderId = order.Id,
                          MemberName = order.Member.FullName,
                          MemberCode = order.Member.MemberProfile == null ? null : order.Member.MemberProfile.MemberCode,
                          OrderCreatedAt = order.CreatedAt,
                          OrderCode = order.OrderCode,
                          PaymentId = activity.PaymentId,
                          ProviderTxnId = activity.ProviderTxnId,
                          Method = activity.Method,
                          Amount = activity.Amount,
                          QrCreatedAt = activity.Method == "VIETQR" ? order.QrCreatedAt : null,
                          PaidAt = activity.PaidAt,
                          Status = activity.RefundedDuplicate ? "REFUNDED"
                              : activity.IsDuplicate ? "DUPLICATE"
                              : activity.PaymentId.HasValue && (order.Resolution == "REFUNDED" ||
                                  (order.Enrollment != null && order.Enrollment.Status == EnrollmentStatuses.Refunded &&
                                   (order.PaidAt != null || order.Status == OrderStatuses.Paid ||
                                    order.Resolution == "ACCEPTED" || order.Resolution == "TRANSFERRED"))) ? "REFUNDED"
                              : activity.PaymentId.HasValue ? order.Status
                              : order.Status == OrderStatuses.Expired ? OrderStatuses.Expired
                              : order.Status != OrderStatuses.Pending ? OrderStatuses.Cancelled
                              : order.ExpiresAt <= now ? OrderStatuses.Expired : OrderStatuses.Pending
                      };
        if (!string.IsNullOrWhiteSpace(keyword))
        {
            string search = $"%{keyword.Trim()}%";
            string code = keyword.Trim().ToUpperInvariant();
            int? paymentId = code.StartsWith("GD", StringComparison.Ordinal) &&
                int.TryParse(code.AsSpan(2), out int id) && code == $"GD{id:D8}" ? id : null;
            history = history.Where(row =>
                (paymentId.HasValue && row.ProviderTxnId == null && row.PaymentId == paymentId) ||
                EF.Functions.ILike(row.OrderCode, search) ||
                EF.Functions.ILike(row.MemberName, search) ||
                (row.MemberCode != null && EF.Functions.ILike(row.MemberCode, search)) ||
                (row.ProviderTxnId != null && EF.Functions.ILike(row.ProviderTxnId, search)));
        }
        if (status != null)
        {
            history = history.Where(row => row.Status == status);
        }
        if (method != null)
        {
            history = history.Where(row => row.Method == method);
        }
        if (fromUtc.HasValue)
        {
            history = history.Where(row => (row.PaidAt ?? row.QrCreatedAt ?? row.OrderCreatedAt) >= fromUtc);
        }
        if (toUtc.HasValue)
        {
            history = history.Where(row => (row.PaidAt ?? row.QrCreatedAt ?? row.OrderCreatedAt) < toUtc);
        }
        int count = await history.CountAsync(ct);
        bool asc = string.Equals(sortDir, "asc", StringComparison.OrdinalIgnoreCase);
        IOrderedQueryable<TransactionHistoryRow> ordered = sortBy switch
        {
            "amount" => asc
                ? history.OrderBy(row => row.Amount)
                : history.OrderByDescending(row => row.Amount),
            "orderCode" => asc
                ? history.OrderBy(row => row.OrderCode)
                : history.OrderByDescending(row => row.OrderCode),
            _ => asc
                ? history.OrderBy(row => row.PaidAt ?? row.QrCreatedAt ?? row.OrderCreatedAt)
                : history.OrderByDescending(row => row.PaidAt ?? row.QrCreatedAt ?? row.OrderCreatedAt),
        };
        ordered = asc
            ? ordered.ThenBy(row => row.OrderId).ThenBy(row => row.PaymentId ?? 0)
            : ordered.ThenByDescending(row => row.OrderId).ThenByDescending(row => row.PaymentId ?? 0);
        var items = await ordered
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return (items, count);
    }

    public Task<List<DateTime>> GetRecentQrIssuesAsync(int memberId, DateTime since, CancellationToken ct)
        => _db.Orders.AsNoTracking().Where(o => o.QrIssuedBy == memberId && o.MemberId == memberId && o.QrCreatedAt > since)
            .OrderByDescending(o => o.QrCreatedAt).Select(o => o.QrCreatedAt!.Value).Take(3).ToListAsync(ct);

    public Task<DateTime?> GetLastQrBlockAsync(int memberId, DateTime since, CancellationToken ct)
        => _db.Orders.AsNoTracking().Where(o => o.MemberId == memberId && o.QrBlockedAt > since)
            .MaxAsync(o => o.QrBlockedAt, ct);

    public Task<Order?> GetOrderForUpdateAsync(int id, CancellationToken ct = default)
        => OrdersForUpdate().FirstOrDefaultAsync(order => order.Id == id, ct);

    public Task<Order?> GetOrderByProviderRefAsync(string providerRef, CancellationToken ct)
        => OrdersForUpdate().SingleOrDefaultAsync(order => order.ProviderRef == providerRef, ct);

    private IQueryable<Order> OrdersForUpdate()
    {
        return _db.Orders
            .Include(order => order.Member).ThenInclude(member => member.MemberProfile)
            .Include(order => order.Membership).ThenInclude(membership => membership!.Plan)
            .Include(order => order.Enrollment).ThenInclude(enrollment => enrollment!.Class).ThenInclude(cls => cls.Sessions)
            .Include(order => order.SourceEnrollment)
            .Include(order => order.SourceOrder)
            .AsSplitQuery();
    }

    private static readonly Expression<Func<Order, OrderReadModel>> _orderProjection =
        order => new OrderReadModel
        {
            Id = order.Id,
            OrderCode = order.OrderCode,
            MemberId = order.MemberId,
            MemberName = order.Member.FullName,
            MemberCode = order.Member.MemberProfile == null ? null : order.Member.MemberProfile.MemberCode,
            ItemName = order.Membership != null ? order.Membership.Plan.Name
                : order.Enrollment != null ? order.Enrollment.Class.Name : null,
            ReceivedAmount = order.Payments.Where(p => !p.IsDuplicate).Sum(p => p.Amount),
            PaymentMethod = order.Invoices
                .Where(invoice => invoice.Kind == "ORIGINAL" && !invoice.InverseOriginal.Any(change => change.Kind == "VOID"))
                .Select(invoice => invoice.Payment == null ? null : invoice.Payment.Method).FirstOrDefault(),
            InvoiceId = order.Invoices
                .Where(invoice => invoice.Kind == "ORIGINAL" && !invoice.InverseOriginal.Any(change => change.Kind == "VOID"))
                .Select(invoice => (int?)invoice.Id).FirstOrDefault(),
            OrderType = order.OrderType,
            Amount = order.Amount,
            Status = order.Status,
            ExpiresAt = order.ExpiresAt,
            PaidAt = order.PaidAt,
            ProviderRef = order.ProviderRef,
            QrContent = order.QrContent,
            CreatedAt = order.CreatedAt
        };

    public Task<OrderReadModel?> GetOrderAsync(int id, CancellationToken ct = default)
    {
        return _db.Orders.AsNoTracking()
            .Where(order => order.Id == id)
            .Select(_orderProjection)
            .FirstOrDefaultAsync(ct);
    }

    private static string SearchPattern(string keyword)
    {
        string text = keyword.Trim().Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_");
        return $"%{text}%";
    }

    public async Task<(IReadOnlyList<OrderReadModel> Items, int TotalCount)> GetOrdersAsync(
        int? memberId, DateTime? fromUtc, DateTime? toUtc, string? status,
        string? orderType, string? keyword, int page, int pageSize, CancellationToken ct = default)
    {
        IQueryable<Order> query = _db.Orders.AsNoTracking();
        if (memberId.HasValue)
        {
            query = query.Where(order => order.MemberId == memberId.Value);
        }

        if (fromUtc.HasValue)
        {
            query = query.Where(order => order.CreatedAt >= fromUtc.Value);
        }

        if (toUtc.HasValue)
        {
            query = query.Where(order => order.CreatedAt < toUtc.Value);
        }

        if (status != null)
        {
            query = query.Where(order => order.Status == status);
        }

        if (orderType != null)
        {
            query = query.Where(order => order.OrderType == orderType);
        }

        if (!string.IsNullOrWhiteSpace(keyword))
        {
            string search = SearchPattern(keyword);
            query = query.Where(order =>
                EF.Functions.ILike(order.OrderCode, search) ||
                EF.Functions.ILike(order.Member.FullName, search) ||
                EF.Functions.ILike(order.Member.Email, search) ||
                (order.Member.Phone != null && EF.Functions.ILike(order.Member.Phone, search)) ||
                (order.Member.MemberProfile != null && EF.Functions.ILike(order.Member.MemberProfile.MemberCode, search)));
        }

        int count = await query.CountAsync(ct);
        List<OrderReadModel> items = await query.OrderByDescending(order => order.CreatedAt)
            .ThenByDescending(order => order.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(_orderProjection).ToListAsync(ct);
        return (items, count);
    }

    public Task<InvoiceReadModel?> GetInvoiceAsync(int id, CancellationToken ct = default)
    {
        return _db.Invoices.AsNoTracking()
            .Where(invoice => invoice.Id == id)
            .Select(invoice => new InvoiceReadModel
            {
                Id = invoice.Id,
                ReceiptNo = invoice.ReceiptNo,
                Kind = invoice.Kind,
                OrderId = invoice.OrderId,
                OrderCode = invoice.Order.OrderCode,
                MemberId = invoice.Order.MemberId,
                MemberEmail = invoice.Order.Member.Email,
                MemberCode = invoice.Order.Member.MemberProfile == null ? string.Empty
                    : invoice.Order.Member.MemberProfile.MemberCode,
                PayerName = invoice.PayerName,
                Content = invoice.Content,
                Amount = invoice.Amount,
                Method = invoice.Payment == null ? null : invoice.Payment.Method,
                CollectedBy = invoice.Payment == null ? null : invoice.Payment.CollectedBy,
                CollectedByName = invoice.Payment == null || invoice.Payment.CollectedByNavigation == null
                    ? null : invoice.Payment.CollectedByNavigation.FullName,
                OriginalId = invoice.OriginalId,
                Reason = invoice.Reason,
                IssuedAt = invoice.IssuedAt
            }).FirstOrDefaultAsync(ct);
    }

    public Task<Invoice?> GetInvoiceForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.Invoices.Include(invoice => invoice.Order)
            .ThenInclude(order => order.Member).ThenInclude(member => member.MemberProfile)
            .Include(invoice => invoice.Payment)
            .FirstOrDefaultAsync(invoice => invoice.Id == id, ct);
    }

    public async Task<IReadOnlyList<InvoiceReadModel>> GetInvoiceRevisionsAsync(int originalId,
        CancellationToken ct = default)
    {
        return await _db.Invoices.AsNoTracking()
            .Where(invoice => invoice.OriginalId == originalId)
            .OrderBy(invoice => invoice.IssuedAt)
            .Select(invoice => new InvoiceReadModel
            {
                Id = invoice.Id,
                ReceiptNo = invoice.ReceiptNo,
                Kind = invoice.Kind,
                OrderId = invoice.OrderId,
                OrderCode = invoice.Order.OrderCode,
                MemberId = invoice.Order.MemberId,
                MemberEmail = invoice.Order.Member.Email,
                MemberCode = invoice.Order.Member.MemberProfile == null ? string.Empty
                    : invoice.Order.Member.MemberProfile.MemberCode,
                PayerName = invoice.PayerName,
                Content = invoice.Content,
                Amount = invoice.Amount,
                Method = invoice.Payment == null ? null : invoice.Payment.Method,
                CollectedBy = invoice.Payment == null ? null : invoice.Payment.CollectedBy,
                CollectedByName = invoice.Payment == null || invoice.Payment.CollectedByNavigation == null
                    ? null : invoice.Payment.CollectedByNavigation.FullName,
                OriginalId = invoice.OriginalId,
                Reason = invoice.Reason,
                IssuedAt = invoice.IssuedAt
            }).ToListAsync(ct);
    }

    public Task<bool> HasVoidInvoiceAsync(int originalId, CancellationToken ct = default)
    {
        return _db.Invoices.AsNoTracking().AnyAsync(invoice =>
            invoice.OriginalId == originalId && invoice.Kind == "VOID", ct);
    }

    public Task<bool> HasOriginalInvoiceAsync(int orderId, CancellationToken ct = default)
    {
        return _db.Invoices.AsNoTracking().AnyAsync(invoice =>
            invoice.OrderId == orderId && invoice.Kind == "ORIGINAL", ct);
    }

    public async Task<IReadOnlyList<ReviewItemRow>> GetReviewItemsAsync(CancellationToken ct = default)
    {
        IQueryable<Order> accessibleOrders = _db.Orders.AsNoTracking();
        List<ReviewItemRow> orders = await accessibleOrders
            .Where(order => order.Status == OrderStatuses.NeedsReview)
            .Select(order => new ReviewItemRow("ORDER", order.Id, order.Id, order.MemberId,
                order.Member.FullName, order.Member.Email, order.Member.Phone, order.OrderCode,
                order.Payments.Where(payment => !payment.IsDuplicate).Sum(payment => payment.Amount),
                order.ReviewReason ?? string.Empty, order.CreatedAt, order.OrderType, order.Amount, null,
                order.Payments.Where(p => !p.IsDuplicate).Max(p => (DateTime?)p.ReceivedAt)))
            .ToListAsync(ct);
        List<ReviewItemRow> duplicates = await accessibleOrders.SelectMany(order => order.Payments)
            .Where(payment => payment.IsDuplicate && payment.DuplicateResolvedAt == null)
            .Select(payment => new ReviewItemRow("PAYMENT", payment.Id, payment.OrderId,
                payment.Order.MemberId, payment.Order.Member.FullName, payment.Order.Member.Email,
                payment.Order.Member.Phone, payment.Order.OrderCode, payment.Amount,
                "DUPLICATE", payment.ReceivedAt, payment.Order.OrderType, payment.Order.Amount, null, payment.ReceivedAt))
            .ToListAsync(ct);
        List<ReviewItemRow> rawRefunds = await _db.Enrollments.AsNoTracking()
            .Where(enrollment => enrollment.Status == EnrollmentStatuses.AwaitingRefund)
            .Select(enrollment => new ReviewItemRow("ENROLLMENT", enrollment.Id, null,
                enrollment.MemberId, enrollment.Member.FullName, enrollment.Member.Email,
                enrollment.Member.Phone, null, 0L,
                enrollment.CancelledAt.HasValue ? "MEMBER_CANCELLED" : "CLASS_CANCELLED",
                enrollment.CancelledAt ?? enrollment.CreatedAt, OrderTypes.Class, null, enrollment.Class.Name, null))
            .ToListAsync(ct);
        List<ReviewItemRow> refunds = new(rawRefunds.Count);
        foreach (ReviewItemRow item in rawRefunds)
        {
            EnrollmentRefund refund = await GetEnrollmentRefundAsync(item.Id, ct);
            refunds.Add(item with
            {
                ReceivedAmount = refund.Amount,
                LastReceivedAt = refund.LastReceivedAt,
                OrderId = refund.OrderId,
                OrderCode = refund.OrderCode
            });
        }
        return orders.Concat(duplicates).Concat(refunds).OrderBy(item => item.CreatedAt).ToList();
    }

    public Task<Payment?> GetDuplicatePaymentForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.Payments.Include(payment => payment.Order)
            .FirstOrDefaultAsync(payment => payment.Id == id && payment.IsDuplicate, ct);
    }

    public Task<Enrollment?> GetAwaitingRefundEnrollmentForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.Enrollments.FirstOrDefaultAsync(enrollment =>
            enrollment.Id == id && enrollment.Status == EnrollmentStatuses.AwaitingRefund, ct);
    }

    private IQueryable<Payment> GetRecognizedEnrollmentPayments()
    {
        return _db.Payments.AsNoTracking().Where(payment => !payment.IsDuplicate &&
            (payment.Order.PaidAt != null || (payment.Order.Status == OrderStatuses.Resolved &&
                (payment.Order.Resolution == "ACCEPTED" || payment.Order.Resolution == "TRANSFERRED"))));
    }

    public Task<DateTime?> GetLastReceivedAtAsync(int orderId, CancellationToken ct)
    {
        return _db.Payments.Where(p => p.OrderId == orderId && !p.IsDuplicate)
            .MaxAsync(p => (DateTime?)p.ReceivedAt, ct);
    }

    public Task<bool> HasRefundReferenceAsync(DateOnly date, string reference, CancellationToken ct)
    {
        return _db.RefundRecords.AnyAsync(r => r.TransferDate == date &&
            r.ReferenceCode.Trim().ToUpper() == reference.ToUpper(), ct);
    }

    public async Task<EnrollmentRefund> GetEnrollmentRefundAsync(int enrollmentId, CancellationToken ct)
    {
        // F01: Walk backwards across any TransferredToId chain so transferred enrollments retain prior payments.
        // Per BR-6 (confirmed rule): refund amount is capped at the target class price: min(totalReceivedInChain, targetClassPrice).
        var chainIds = new HashSet<int> { enrollmentId };
        int currentId = enrollmentId;
        for (int depth = 0; depth < 20; depth++)
        {
            int? previousId = await _db.Enrollments.AsNoTracking()
                .Where(e => e.TransferredToId == currentId)
                .Select(e => (int?)e.Id)
                .FirstOrDefaultAsync(ct);
            if (!previousId.HasValue || !chainIds.Add(previousId.Value))
            {
                break;
            }

            currentId = previousId.Value;
        }

        long? targetClassPrice = await _db.Enrollments.AsNoTracking()
            .Where(e => e.Id == enrollmentId)
            .Select(e => (long?)e.Class.Price)
            .FirstOrDefaultAsync(ct);

        var payments = await GetRecognizedEnrollmentPayments()
            .Where(p => p.Order.EnrollmentId.HasValue && chainIds.Contains(p.Order.EnrollmentId.Value))
            .OrderBy(p => p.ReceivedAt).ThenBy(p => p.Id)
            .Select(p => new { p.Amount, p.ReceivedAt, p.OrderId, p.Order.OrderCode })
            .ToListAsync(ct);
        long totalReceived = payments.Sum(p => p.Amount);

        // B02: BR-6 target-class cap applies ONLY when the enrollment was transferred (via TransferredToId or TRANSFERRED order).
        // Non-transferred enrollments (e.g., accepted overpayment) refund the full recognized amount per FR-3.10 / UC37.
        bool isTransferred = chainIds.Count > 1 || await _db.Orders.AsNoTracking()
            .AnyAsync(o => o.EnrollmentId == enrollmentId && o.Status == OrderStatuses.Resolved && o.Resolution == "TRANSFERRED", ct);

        long amount = isTransferred && targetClassPrice.HasValue
            ? Math.Min(totalReceived, targetClassPrice.Value)
            : totalReceived;
        var original = payments.FirstOrDefault();
        return new EnrollmentRefund(targetClassPrice <= 0 ? 0 : amount,
            payments.LastOrDefault()?.ReceivedAt, original?.OrderId, original?.OrderCode);
    }

    public Task<long> GetRefundedAmountAsync(string sourceType, int sourceId, CancellationToken ct = default)
    {
        return _db.RefundRecords.AsNoTracking()
            .Where(refund => (sourceType == "ORDER" && refund.OrderId == sourceId) ||
                (sourceType == "PAYMENT" && refund.PaymentId == sourceId) ||
                (sourceType == "ENROLLMENT" && refund.EnrollmentId == sourceId))
            .SumAsync(refund => refund.Amount, ct);
    }

    public Task<long> GetReceivedAmountAsync(int orderId, CancellationToken ct = default)
    {
        return _db.Payments.AsNoTracking()
            .Where(payment => payment.OrderId == orderId && !payment.IsDuplicate)
            .SumAsync(payment => payment.Amount, ct);
    }

    public Task<Payment?> GetFirstUnresolvedPaymentAsync(int orderId, CancellationToken ct = default)
    {
        return _db.Payments
            .Where(payment => payment.OrderId == orderId && !payment.IsDuplicate)
            .OrderBy(payment => payment.ReceivedAt).FirstOrDefaultAsync(ct);
    }

    public Task<bool> HasPendingDifferenceAsync(int sourceOrderId, CancellationToken ct = default)
    {
        return _db.Orders.AsNoTracking().AnyAsync(order =>
            order.SourceOrderId == sourceOrderId && order.Status == OrderStatuses.Pending, ct);
    }

    public Task<List<Order>> GetOtherPendingDifferenceOrdersAsync(
        int sourceEnrollmentId, int excludeOrderId, CancellationToken ct = default)
    {
        return _db.Orders
            .Include(order => order.Enrollment)
            .Where(order =>
                order.OrderType == OrderTypes.ClassDifference &&
                order.SourceEnrollmentId == sourceEnrollmentId &&
                order.Id != excludeOrderId &&
                order.Status == OrderStatuses.Pending)
            .ToListAsync(ct);
    }

    public Task<Payment?> GetPaymentByTransactionIdAsync(string transactionId, CancellationToken ct = default)
    {
        return _db.Payments.AsNoTracking()
            .FirstOrDefaultAsync(payment => payment.ProviderTxnId == transactionId, ct);
    }

    public Task<List<int>> GetReviewStaffIdsAsync(CancellationToken ct = default)
    {
        return _db.Users.AsNoTracking()
            .Where(user => user.Status == ActiveStatuses.Active &&
                (user.Role.Code == RoleCodes.Manager || user.Role.Code == RoleCodes.Receptionist))
            .Select(user => user.Id)
            .ToListAsync(ct);
    }

    public Task<DateOnly?> GetLastMembershipEndAsync(int memberId, int excludeId, CancellationToken ct = default)
    {
        return _db.Memberships.AsNoTracking()
            .Where(membership => membership.MemberId == memberId && membership.Id != excludeId &&
                (membership.Status == MembershipStatuses.Active || membership.Status == MembershipStatuses.PendingStart))
            .Select(membership => (DateOnly?)membership.EndDate)
            .MaxAsync(ct);
    }

    public Task<List<int>> GetPendingQrCancellationIdsAsync(int afterId, CancellationToken ct) =>
        _db.Orders.AsNoTracking().Where(o => o.QrCancelPending && o.Id > afterId)
            .OrderBy(o => o.Id).Select(o => o.Id).Take(100).ToListAsync(ct);

    public Task<Order?> GetPendingQrCancellationAsync(int id, CancellationToken ct) =>
        _db.Orders.AsNoTracking().SingleOrDefaultAsync(o => o.Id == id && o.QrCancelPending, ct);

    public Task ClearPendingQrCancellationAsync(int id, CancellationToken ct) =>
        _db.Orders.Where(o => o.Id == id && o.QrCancelPending)
            .ExecuteUpdateAsync(update => update.SetProperty(o => o.QrCancelPending, false), ct);

    public async Task<IReadOnlyList<int>> GetExpiredPendingOrderIdsAsync(DateTime now, int afterId, CancellationToken ct = default)
    {
        return await _db.Orders.AsNoTracking()
            .Where(order => order.Id > afterId && order.Status == OrderStatuses.Pending && order.ExpiresAt <= now)
            .OrderBy(order => order.Id).Select(order => order.Id).Take(100).ToListAsync(ct);
    }

    public async Task<IReadOnlyList<int>> GetReconciliationOrderIdsAsync(DateTime now, DateTime retryBefore, CancellationToken ct = default)
    {
        return await _db.Orders.AsNoTracking()
            .Where(order => order.ProviderRef != null && order.ExpiresAt <= now && order.ExpiresAt >= now.AddHours(-48) &&
                (order.Status == OrderStatuses.Pending || order.Status == OrderStatuses.Expired ||
                 order.Status == OrderStatuses.Cancelled || order.Status == OrderStatuses.Paid) &&
                !order.Payments.Any(payment => payment.Method == "VIETQR") &&
                (order.ReconciledAt == null || order.ReconciledAt <= retryBefore))
            .OrderBy(order => order.ReconciledAt ?? order.CreatedAt)
            .ThenBy(order => order.Id).Select(order => order.Id).Take(100).ToListAsync(ct);
    }

    public async Task<(IReadOnlyList<InvoiceReadModel> Items, int TotalCount)> GetInvoicesAsync(
        int? memberId, DateTime? fromUtc, DateTime? toUtc, string? keyword,
        int page, int pageSize, CancellationToken ct = default)
    {
        IQueryable<Invoice> query = _db.Invoices.AsNoTracking();
        if (memberId.HasValue)
        {
            query = query.Where(invoice => invoice.Order.MemberId == memberId.Value);
        }

        if (fromUtc.HasValue)
        {
            query = query.Where(invoice => invoice.IssuedAt >= fromUtc.Value);
        }

        if (toUtc.HasValue)
        {
            query = query.Where(invoice => invoice.IssuedAt < toUtc.Value);
        }

        if (!string.IsNullOrWhiteSpace(keyword))
        {
            string search = SearchPattern(keyword);
            query = query.Where(invoice =>
                EF.Functions.ILike(invoice.ReceiptNo, search) ||
                EF.Functions.ILike(invoice.Order.OrderCode, search) ||
                EF.Functions.ILike(invoice.PayerName, search) ||
                EF.Functions.ILike(invoice.Order.Member.Email, search) ||
                (invoice.Order.Member.Phone != null && EF.Functions.ILike(invoice.Order.Member.Phone, search)) ||
                (invoice.Order.Member.MemberProfile != null &&
                 EF.Functions.ILike(invoice.Order.Member.MemberProfile.MemberCode, search)));
        }

        int totalCount = await query.CountAsync(ct);
        List<InvoiceReadModel> items = await query
            .OrderByDescending(invoice => invoice.IssuedAt)
            .ThenByDescending(invoice => invoice.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(invoice => new InvoiceReadModel
            {
                Id = invoice.Id,
                ReceiptNo = invoice.ReceiptNo,
                Kind = invoice.Kind,
                OrderId = invoice.OrderId,
                OrderCode = invoice.Order.OrderCode,
                MemberId = invoice.Order.MemberId,
                MemberEmail = invoice.Order.Member.Email,
                MemberCode = invoice.Order.Member.MemberProfile == null
                    ? string.Empty
                    : invoice.Order.Member.MemberProfile.MemberCode,
                PayerName = invoice.PayerName,
                Content = invoice.Content,
                Amount = invoice.Amount,
                Method = invoice.Payment == null ? null : invoice.Payment.Method,
                CollectedBy = invoice.Payment == null ? null : invoice.Payment.CollectedBy,
                CollectedByName = invoice.Payment == null || invoice.Payment.CollectedByNavigation == null
                    ? null : invoice.Payment.CollectedByNavigation.FullName,
                OriginalId = invoice.OriginalId,
                Reason = invoice.Reason,
                IssuedAt = invoice.IssuedAt
            })
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public async Task<(IReadOnlyList<RefundHistoryRow> Items, int TotalCount)> GetRefundsAsync(
        DateOnly? fromDate, DateOnly? toDate, string? sourceType,
        int page, int pageSize, CancellationToken ct = default)
    {
        IQueryable<RefundRecord> query = _db.RefundRecords.AsNoTracking();
        if (fromDate.HasValue)
        {
            query = query.Where(r => r.TransferDate >= fromDate.Value);
        }

        if (toDate.HasValue)
        {
            query = query.Where(r => r.TransferDate <= toDate.Value);
        }

        if (!string.IsNullOrWhiteSpace(sourceType))
        {
            string norm = sourceType.Trim().ToUpperInvariant();
            query = norm switch
            {
                "ORDER" => query.Where(r => r.OrderId != null),
                "PAYMENT" => query.Where(r => r.PaymentId != null),
                "ENROLLMENT" => query.Where(r => r.EnrollmentId != null),
                _ => query
            };
        }

        int totalCount = await query.CountAsync(ct);
        List<RefundHistoryRow> items = await query
            .OrderByDescending(r => r.TransferDate)
            .ThenByDescending(r => r.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new RefundHistoryRow(
                r.Id,
                r.OrderId != null ? "ORDER" : r.PaymentId != null ? "PAYMENT" : "ENROLLMENT",
                r.OrderId ?? r.PaymentId ?? r.EnrollmentId ?? 0,
                r.Order != null ? r.Order.OrderCode
                    : r.Payment != null ? r.Payment.Order.OrderCode
                    : r.Enrollment != null ? r.Enrollment.Class.Name
                    : string.Empty,
                r.Order != null ? r.Order.MemberId
                    : r.Payment != null ? r.Payment.Order.MemberId
                    : r.Enrollment != null ? r.Enrollment.MemberId
                    : null,
                r.Order != null ? r.Order.Member.FullName
                    : r.Payment != null ? r.Payment.Order.Member.FullName
                    : r.Enrollment != null ? r.Enrollment.Member.FullName
                    : null,
                r.Order != null && r.Order.Member.MemberProfile != null ? r.Order.Member.MemberProfile.MemberCode
                    : r.Payment != null && r.Payment.Order.Member.MemberProfile != null ? r.Payment.Order.Member.MemberProfile.MemberCode
                    : r.Enrollment != null && r.Enrollment.Member.MemberProfile != null ? r.Enrollment.Member.MemberProfile.MemberCode
                    : null,
                r.Amount,
                r.TransferDate,
                r.ReferenceCode,
                r.Note,
                r.RecordedBy,
                r.RecordedByNavigation.FullName,
                r.CreatedAt))
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<int> NextInvoiceIdAsync(CancellationToken ct = default)
    {
        return _db.Database.SqlQueryRaw<int>(
            "SELECT nextval(pg_get_serial_sequence('invoices', 'id'))::int AS \"Value\"")
            .SingleAsync(ct);
    }

    public void AddPayment(Payment payment) => _db.Payments.Add(payment);
    public void AddInvoice(Invoice invoice) => _db.Invoices.Add(invoice);
    public void AddAuditLog(AuditLog auditLog) => _db.AuditLogs.Add(auditLog);
    public void AddNotification(Notification notification) => _db.Notifications.Add(notification);
    public void AddRefund(RefundRecord refund) => _db.RefundRecords.Add(refund);
}
