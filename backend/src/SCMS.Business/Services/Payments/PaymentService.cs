using System.Globalization;
using System.Text.Json;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Billing;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Identity;
using SCMS.Data.Repositories.Payments;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Payments;

public class PaymentService : IPaymentService
{
    private readonly IPaymentRepository _payments;
    private readonly AccountRepository _accounts;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<CashPaymentRequest> _cashValidator;
    private readonly ILogger<PaymentService> _logger;
    private readonly IPaymentGateway _gateway;
    private readonly IEnrollmentRepository _enrollments;
    private readonly IReceiptEmailQueue _receiptEmails;

    public PaymentService(
        IPaymentRepository payments,
        AccountRepository accounts,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CashPaymentRequest> cashValidator,
        ILogger<PaymentService> logger,
        IPaymentGateway gateway,
        IEnrollmentRepository enrollments,
        IReceiptEmailQueue receiptEmails)
    {
        _payments = payments;
        _accounts = accounts;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _cashValidator = cashValidator;
        _logger = logger;
        _gateway = gateway;
        _enrollments = enrollments;
        _receiptEmails = receiptEmails;
    }

    public async Task<CashPaymentResultDto> PayCashAsync(
        int id, CashPaymentRequest request, CancellationToken ct = default)
    {
        await EnsureStaffPermissionAsync("payment.cash", ct);
        await ValidationHelper.ValidateAndThrowAsync(_cashValidator, request, ct);

        CashPaymentResultDto result = null!;
        int? sourceInvoiceId = null;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"payment-qr:{id}", innerCt);
            (result, sourceInvoiceId) = await CollectCashAsync(id, request, innerCt);
        }, ct);

        await QueueReceiptSafelyAsync(result.Invoice.Id, ct);
        if (sourceInvoiceId.HasValue)
        {
            await QueueReceiptSafelyAsync(sourceInvoiceId.Value, ct);
        }
        if (result.Order.ProviderRef != null)
        {
            try
            {
                await _gateway.CancelQrAsync(result.Order.ProviderRef, ct);
            }
            catch (Exception exception) when (exception is HttpRequestException ||
                (exception is OperationCanceledException && !ct.IsCancellationRequested))
            {
                _logger.LogWarning(exception, "Could not cancel QR for paid cash order {OrderCode}", result.Order.OrderCode);
            }
        }
        _logger.LogInformation("Paid order {OrderCode} in cash", result.Order.OrderCode);

        return result;
    }

    private async Task<(CashPaymentResultDto Result, int? SourceInvoiceId)> CollectCashAsync(
        int id, CashPaymentRequest request, CancellationToken ct)
    {
        Order? order = await _payments.GetOrderForUpdateAsync(id, ct);
        if (order == null)
        {
            throw new NotFoundException($"Không tìm thấy đơn hàng với mã {id}.");
        }

        // P01 & P02: Serialize membership chain and class enrollment updates across concurrent cash/webhook payments.
        if (order.OrderType == OrderTypes.Membership)
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"membership:member:{order.MemberId}", ct);
            _payments.ClearTracking();
            order = await _payments.GetOrderForUpdateAsync(id, ct)
                ?? throw new NotFoundException($"Không tìm thấy đơn hàng với mã {id}.");
        }
        else if (order.Enrollment != null)
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"enrollment:class:{order.Enrollment.ClassId}", ct);
            await _unitOfWork.AcquireAdvisoryLockAsync($"enrollment:member:{order.MemberId}", ct);
            _payments.ClearTracking();
            order = await _payments.GetOrderForUpdateAsync(id, ct)
                ?? throw new NotFoundException($"Không tìm thấy đơn hàng với mã {id}.");
        }

        DateTime now = DateTime.UtcNow;
        if (order.Status != OrderStatuses.Pending || order.ExpiresAt <= now)
        {
            throw new ConflictException("Đơn không còn chờ thanh toán.");
        }

        if (request.AmountReceived < order.Amount)
        {
            throw new BusinessException("Số tiền khách đưa chưa đủ.");
        }

        await ActivateProductAsync(order, now, false, ct);
        order.Status = OrderStatuses.Paid;
        order.PaidAt = now;

        var payment = new Payment
        {
            Order = order,
            Method = "CASH",
            Amount = order.Amount,
            CashReceived = request.AmountReceived,
            CollectedBy = _currentUser.UserId,
            Note = request.Note?.Trim(),
            ReceivedAt = now
        };
        _payments.AddPayment(payment);

        int receiptId = await _payments.NextInvoiceIdAsync(ct);
        var invoice = new Invoice
        {
            Id = receiptId,
            ReceiptNo = $"BN{ScheduleTimeHelper.ToVietnamDate(now).Year}-{receiptId.ToString("D6", CultureInfo.InvariantCulture)}",
            Kind = "ORIGINAL",
            Order = order,
            Payment = payment,
            PayerName = order.Member.FullName,
            Content = GetOrderContent(order),
            Amount = order.Amount,
            IssuedBy = _currentUser.UserId,
            IssuedAt = now
        };
        _payments.AddInvoice(invoice);

        Invoice? sourceInvoice = await FinalizeSourceOrderAsync(order, now, ct);

        _payments.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "PAYMENT_CASH",
            EntityType = "ORDER",
            EntityId = order.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = order.OrderCode,
            OldValues = JsonSerializer.Serialize(new { status = OrderStatuses.Pending }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { status = OrderStatuses.Paid, paymentMethod = "CASH", amount = order.Amount }, ScmsJsonOptions.Default),
            CreatedAt = now
        });
        _payments.AddNotification(new Notification
        {
            UserId = order.MemberId,
            EventType = "PAYMENT_SUCCESS",
            Title = "Thanh toán thành công",
            Content = $"Đơn {order.OrderCode} đã thanh toán. Biên nhận {invoice.ReceiptNo}.",
            Link = "/member/receipts",
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);
        return (new CashPaymentResultDto
        {
            Order = OrderDto.From(order),
            Invoice = InvoiceDto.From(invoice, order.Member.MemberProfile?.MemberCode ?? string.Empty),
            ChangeAmount = request.AmountReceived - order.Amount
        }, sourceInvoice?.Id);
    }

    public Task CancelMembershipOrderAsync(int id, CancellationToken ct = default)
    {
        return _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"payment-qr:{id}", innerCt);
            Order order = await _payments.GetOrderForUpdateAsync(id, innerCt)
                ?? throw new NotFoundException("Không tìm thấy đơn hàng.");
            if (_currentUser.RoleCode == RoleCodes.Member)
            {
                if (order.MemberId != _currentUser.UserId)
                {
                    throw new ForbiddenException();
                }
            }
            else
            {
                await EnsureStaffPermissionAsync("membership.sell", innerCt);
            }
            if (order.OrderType != OrderTypes.Membership)
            {
                throw new BusinessException("Chỉ có thể hủy đơn mua gói thành viên tại đây.");
            }
            if (order.Status == OrderStatuses.Cancelled)
            {
                return;
            }
            if (order.Status != OrderStatuses.Pending || order.ExpiresAt <= DateTime.UtcNow ||
                order.Membership?.Status != MembershipStatuses.PendingPayment)
            {
                throw new ConflictException("Đơn hoặc gói không còn chờ thanh toán trong hạn.");
            }

            order.Status = OrderStatuses.Cancelled;
            order.Membership.Status = MembershipStatuses.Cancelled;
            // The xmin check and row locks take effect before contacting the provider.
            // A failed QR cancellation rolls back both local state changes.
            await _unitOfWork.SaveChangesAsync(innerCt);
            if (order.ProviderRef != null)
            {
                try
                {
                    await _gateway.CancelQrAsync(order.ProviderRef, innerCt);
                }
                catch (Exception ex) when (ex is HttpRequestException ||
                    (ex is OperationCanceledException && !innerCt.IsCancellationRequested))
                {
                    _logger.LogWarning(ex, "Could not confirm QR cancellation for order {OrderId}", id);
                    throw new ServiceUnavailableException(
                        "Chưa xác nhận được việc hủy mã VietQR. Vui lòng kiểm tra trạng thái đơn rồi thử lại.",
                        "QR_CANCELLATION_UNCONFIRMED");
                }
            }
        }, ct);
    }

    public async Task<OrderQrDto> CreateQrAsync(int id, CancellationToken ct = default)
    {
        OrderQrDto result = null!;
        DateTime? retryAt = null;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"payment-qr:{id}", innerCt);
            Order? order = await _payments.GetOrderForUpdateAsync(id, innerCt);
            if (order == null)
            {
                throw new NotFoundException($"Không tìm thấy đơn hàng với mã {id}.");
            }

            if (_currentUser.RoleCode == RoleCodes.Member && order.MemberId != _currentUser.UserId)
            {
                throw new ForbiddenException();
            }
            if (_currentUser.RoleCode != RoleCodes.Member)
            {
                await EnsureStaffPermissionAsync("payment.qr", innerCt);
            }

            if (order.Status != OrderStatuses.Pending || order.ExpiresAt <= DateTime.UtcNow)
            {
                throw new ConflictException("Đơn không còn chờ thanh toán.");
            }

            if (order.Enrollment != null &&
                (order.Enrollment.Class.DeletedAt != null || !HasActiveSessions(order.Enrollment.Class)))
            {
                throw new ConflictException("Lớp không còn buổi học nào khả dụng để thanh toán.");
            }

            if (order.OrderType == OrderTypes.ClassDifference && !CanCompleteDifference(order))
            {
                throw new ConflictException("Đơn hoặc đăng ký gốc không còn chờ chuyển lớp.");
            }

            if (order.QrContent == null)
            {
                if (order.Amount <= 0 || order.Amount > int.MaxValue)
                {
                    throw new BusinessException("Số tiền không phù hợp với giới hạn của cổng thanh toán.");
                }

                if (_currentUser.RoleCode == RoleCodes.Member)
                {
                    await _unitOfWork.AcquireAdvisoryLockAsync($"payment-qr-account:{order.MemberId}", innerCt);
                    retryAt = await GetQrRetryAtAsync(order, DateTime.UtcNow, innerCt);
                    if (retryAt.HasValue)
                    {
                        // Commit the first denial before returning HTTP 429.
                        return;
                    }
                }
                if (order.ExpiresAt <= DateTime.UtcNow)
                {
                    throw new ConflictException("Đơn không còn chờ thanh toán.");
                }
                PaymentQr qr;
                try
                {
                    qr = await _gateway.CreateQrAsync(order.Id, order.Amount, order.ExpiresAt, innerCt);
                }
                catch (Exception ex) when (ex is HttpRequestException ||
                    (ex is OperationCanceledException && !innerCt.IsCancellationRequested))
                {
                    _logger.LogWarning(ex, "Could not create QR for order {OrderId}", id);
                    throw new ServiceUnavailableException("Không tạo được mã QR, vui lòng thử lại.", "QR_UNAVAILABLE");
                }
                order.ProviderRef = qr.ProviderRef;
                order.QrContent = JsonSerializer.Serialize(qr);
                order.QrCreatedAt = DateTime.UtcNow;
                order.QrIssuedBy = _currentUser.UserId;
                await _unitOfWork.SaveChangesAsync(innerCt);
            }
            result = OrderQrDto.From(order);
        }, ct);
        if (retryAt.HasValue)
        {
            int seconds = Math.Max(1, (int)Math.Ceiling((retryAt.Value - DateTime.UtcNow).TotalSeconds));
            throw new RateLimitException(
                $"Bạn đã đạt giới hạn 3 mã VietQR trong 15 phút. Vui lòng thử lại sau {seconds} giây.", seconds);
        }
        return result;
    }

    private async Task<DateTime?> GetQrRetryAtAsync(Order order, DateTime now, CancellationToken ct)
    {
        var issued = await _payments.GetRecentQrIssuesAsync(order.MemberId, now.AddMinutes(-15), ct);
        DateTime? blockedAt = await _payments.GetLastQrBlockAsync(order.MemberId, now.AddMinutes(-15), ct);
        DateTime? cooldownEnd = blockedAt?.AddMinutes(5);
        if (issued.Count < 3)
        {
            return cooldownEnd > now ? cooldownEnd : null;
        }

        if (!blockedAt.HasValue || issued[0] > blockedAt.Value)
        {
            order.QrBlockedAt = now;
            await _unitOfWork.SaveChangesAsync(ct);
            cooldownEnd = now.AddMinutes(5);
        }
        DateTime windowEnd = issued[2].AddMinutes(15);
        return cooldownEnd > windowEnd ? cooldownEnd : windowEnd;
    }

    public async Task<bool> HandleWebhookAsync(JsonElement payload, CancellationToken ct = default)
    {
        if (!_gateway.TryReadWebhook(payload, out IncomingPayment? incoming) || incoming == null)
        {
            _logger.LogWarning("Rejected payment webhook with invalid signature or payload");
            return false;
        }

        try
        {
            await RecordIncomingAsync(incoming, ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // RecordIncomingAsync cleared tracking after a concurrent write. Read the
            // winning state so money arriving during cancellation is recorded for review.
            await RecordIncomingAsync(incoming, ct);
        }
        return true;
    }

    public async Task RecordIncomingAsync(IncomingPayment incoming, CancellationToken ct = default)
    {
        Invoice? issuedInvoice = null;
        Invoice? sourceInvoice = null;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            // Only the development gateway accepts a signed payload without a payment link.
            Order? order = null;
            if (incoming.ProviderRef != null)
            {
                order = await _payments.GetOrderByProviderRefAsync(incoming.ProviderRef, innerCt);
            }
            else if (incoming.OrderCode is > 0 and <= int.MaxValue)
            {
                order = await _payments.GetOrderForUpdateAsync((int)incoming.OrderCode, innerCt);
            }
            if (order == null || incoming.OrderCode != (PaymentQr.ReadStored(order.QrContent)?.ProviderOrderCode ?? order.Id))
            {
                _logger.LogWarning("Payment transaction {TransactionId} refers to an unknown order", incoming.TransactionId);
                return;
            }

            int orderId = order.Id;
            int memberId = order.MemberId;
            string orderType = order.OrderType;
            int? classId = order.Enrollment?.ClassId;

            // P01 & P02: Acquire order + membership/enrollment locks when order can still activate;
            // already-settled orders only record idempotent duplicates via unique provider_txn_id.
            if (order.Status is OrderStatuses.Pending or OrderStatuses.Expired)
            {
                await _unitOfWork.AcquireAdvisoryLockAsync($"payment-qr:{orderId}", innerCt);
                if (orderType == OrderTypes.Membership)
                {
                    await _unitOfWork.AcquireAdvisoryLockAsync($"membership:member:{memberId}", innerCt);
                }
                else if (classId.HasValue)
                {
                    await _unitOfWork.AcquireAdvisoryLockAsync($"enrollment:class:{classId.Value}", innerCt);
                    await _unitOfWork.AcquireAdvisoryLockAsync($"enrollment:member:{memberId}", innerCt);
                }

                _payments.ClearTracking();
                order = await _payments.GetOrderForUpdateAsync(orderId, innerCt);
                if (order == null)
                {
                    return;
                }
            }

            DateTime now = DateTime.UtcNow;
            if (await HasRecordedIncomingAsync(order.Id, incoming, innerCt))
            {
                return;
            }
            var payment = new Payment
            {
                Order = order,
                Method = "VIETQR",
                Amount = incoming.Amount,
                ProviderTxnId = incoming.TransactionId,
                ReceivedAt = incoming.ReceivedAt,
                RawPayload = incoming.RawPayload
            };
            _payments.AddPayment(payment);

            if (order.Status == OrderStatuses.Paid || order.Status == OrderStatuses.Resolved ||
                order.Status == OrderStatuses.NeedsReview)
            {
                payment.IsDuplicate = true;
                await AddReviewNotificationsAsync(order, "Đã nhận thêm một giao dịch QR.", now, innerCt);
            }
            else if (incoming.Amount != order.Amount || order.Status == OrderStatuses.Cancelled)
            {
                order.Status = OrderStatuses.NeedsReview;
                order.ReviewReason = incoming.Amount != order.Amount ? "AMOUNT_MISMATCH" : "CANCELLED_ORDER";
                CancelPendingProduct(order);
                await AddReviewNotificationsAsync(order, "Giao dịch QR cần xử lý thủ công.", now, innerCt);
            }
            else
            {
                // J01: Evaluate expiration directly against order.ExpiresAt so results do not depend on background sweep timing.
                bool isLate = order.Status == OrderStatuses.Expired || order.ExpiresAt <= incoming.ReceivedAt;
                bool canActivate = await CanActivateAsync(order, isLate, innerCt);
                if (canActivate)
                {
                    await ActivateProductAsync(order, now, isLate, innerCt);
                    order.Status = OrderStatuses.Paid;
                    order.PaidAt = incoming.ReceivedAt;
                    Invoice invoice = await MakeReceiptAsync(order, payment, now, innerCt);
                    issuedInvoice = invoice;
                    sourceInvoice = await FinalizeSourceOrderAsync(order, now, innerCt);
                    _payments.AddNotification(new Notification
                    {
                        UserId = order.MemberId,
                        EventType = "PAYMENT_SUCCESS",
                        Title = "Thanh toán thành công",
                        Content = $"Đơn {order.OrderCode} đã thanh toán. Biên nhận {invoice.ReceiptNo}.",
                        Link = "/member/receipts",
                        CreatedAt = now
                    });
                }
                else
                {
                    order.Status = OrderStatuses.NeedsReview;
                    order.ReviewReason = "LATE_NO_SEAT";
                    CancelPendingProduct(order);
                    await AddReviewNotificationsAsync(order, "Đơn không còn đủ điều kiện để tự động hoàn tất.", now, innerCt);
                }
            }

            _payments.AddAuditLog(new AuditLog
            {
                Action = "PAYMENT_QR_RECEIVED",
                EntityType = "ORDER",
                EntityId = order.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = order.OrderCode,
                NewValues = JsonSerializer.Serialize(new { order.Status, payment.ProviderTxnId, payment.Amount, payment.IsDuplicate }, ScmsJsonOptions.Default),
                CreatedAt = now
            });
            try
            {
                await _unitOfWork.SaveChangesAsync(innerCt);
            }
            catch (DbUpdateException exception) when (exception is DbUpdateConcurrencyException ||
                exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "payments_provider_txn_id_key" })
            {
                _payments.ClearTracking();
                if (await HasRecordedIncomingAsync(order.Id, incoming, innerCt))
                {
                    issuedInvoice = null;
                    sourceInvoice = null;
                    return;
                }
                throw;
            }
        }, ct);

        if (issuedInvoice != null)
        {
            await QueueReceiptSafelyAsync(issuedInvoice.Id, ct);
        }

        if (sourceInvoice != null)
        {
            await QueueReceiptSafelyAsync(sourceInvoice.Id, ct);
        }
    }

    private async Task<bool> HasRecordedIncomingAsync(int orderId, IncomingPayment incoming, CancellationToken ct)
    {
        Payment? recorded = await _payments.GetPaymentByTransactionIdAsync(incoming.TransactionId, ct);
        if (recorded == null)
        {
            return false;
        }
        if (recorded.OrderId != orderId || recorded.Amount != incoming.Amount)
        {
            throw new ConflictException("Mã giao dịch đã được ghi nhận với đơn hoặc số tiền khác.");
        }
        return true;
    }

    private static bool CanCompleteDifference(Order order)
    {
        return (!order.SourceOrderId.HasValue || order.SourceOrder?.Status == OrderStatuses.NeedsReview) &&
            (!order.SourceEnrollmentId.HasValue ||
             order.SourceEnrollment?.Status is EnrollmentStatuses.AwaitingChoice or EnrollmentStatuses.PendingDecision);
    }

    private static bool HasActiveSessions(Class cls)
        => cls.Sessions.Any(s => s.Status != SessionStatuses.Cancelled);

    private async Task<bool> CanActivateAsync(Order order, bool isLate, CancellationToken ct)
    {
        if (order.OrderType == OrderTypes.ClassDifference && !CanCompleteDifference(order))
        {
            return false;
        }

        if (order.OrderType == OrderTypes.Membership)
        {
            return order.Membership != null &&
                (order.Membership.Status == MembershipStatuses.PendingPayment ||
                 (order.Status == OrderStatuses.Expired && order.Membership.Status == MembershipStatuses.Cancelled));
        }

        Enrollment? enrollment = order.Enrollment;
        if (enrollment == null || enrollment.Class.DeletedAt != null ||
            (enrollment.Status != EnrollmentStatuses.PendingPayment && enrollment.Status != EnrollmentStatuses.Expired))
        {
            return false;
        }

        // I03: Never activate enrollment for a class with zero non-cancelled sessions.
        if (!HasActiveSessions(enrollment.Class))
        {
            return false;
        }

        // I01 (FR-2.16) & J01: An already-reserved PENDING_PAYMENT seat may still be paid on time after the class transitions to ONGOING.
        if (!isLate && enrollment.Status == EnrollmentStatuses.PendingPayment)
        {
            return enrollment.Class.Status == ClassStatuses.Open || enrollment.Class.Status == ClassStatuses.Ongoing;
        }

        if (enrollment.Class.Status != ClassStatuses.Open)
        {
            return false;
        }

        Class? target = await _enrollments.GetClassForEnrollmentAsync(enrollment.ClassId, ct);
        if (target == null)
        {
            return false;
        }

        // P04: Exclude self and any sibling PENDING_PAYMENT transfer enrollments for the same cancelled source enrollment
        // because they will be cancelled/expired atomically when this difference order activates.
        HashSet<int> excludedIds = [enrollment.Id];
        if (order.OrderType == OrderTypes.ClassDifference && order.SourceEnrollmentId.HasValue)
        {
            List<Order> siblings = await _payments.GetOtherPendingDifferenceOrdersAsync(
                order.SourceEnrollmentId.Value, order.Id, ct);
            foreach (Order sibling in siblings)
            {
                if (sibling.EnrollmentId.HasValue)
                {
                    excludedIds.Add(sibling.EnrollmentId.Value);
                }
            }
        }

        return await GetClassConflictAsync(order.MemberId, target, ct, excludeEnrollmentIds: excludedIds) == null;
    }

    private static void CancelPendingProduct(Order order)
    {
        if (order.Membership?.Status == MembershipStatuses.PendingPayment)
        {
            order.Membership.Status = MembershipStatuses.Cancelled;
        }

        if (order.Enrollment?.Status == EnrollmentStatuses.PendingPayment)
        {
            order.Enrollment.Status = EnrollmentStatuses.Expired;
        }
    }

    private async Task<Invoice> MakeReceiptAsync(Order order, Payment payment, DateTime now, CancellationToken ct)
    {
        int id = await _payments.NextInvoiceIdAsync(ct);
        var invoice = new Invoice
        {
            Id = id,
            ReceiptNo = $"BN{ScheduleTimeHelper.ToVietnamDate(now).Year}-{id.ToString("D6", CultureInfo.InvariantCulture)}",
            Kind = "ORIGINAL",
            Order = order,
            Payment = payment,
            PayerName = order.Member.FullName,
            Content = GetOrderContent(order),
            Amount = payment.Amount,
            IssuedAt = now
        };
        _payments.AddInvoice(invoice);
        return invoice;
    }

    private async Task<Invoice?> FinalizeSourceOrderAsync(Order difference, DateTime now, CancellationToken ct)
    {
        if (difference.OrderType != OrderTypes.ClassDifference || !difference.SourceOrderId.HasValue)
        {
            return null;
        }

        Order? source = await _payments.GetOrderForUpdateAsync(difference.SourceOrderId.Value, ct);
        Payment? originalPayment = await _payments.GetFirstUnresolvedPaymentAsync(difference.SourceOrderId.Value, ct);
        if (source == null || originalPayment == null ||
            await _payments.HasOriginalInvoiceAsync(source.Id, ct))
        {
            return null;
        }

        source.Status = OrderStatuses.Resolved;
        source.Resolution = "TRANSFERRED";
        source.SourceEnrollment ??= source.Enrollment;
        source.Enrollment = difference.Enrollment;
        source.ResolvedAt = now;
        source.PaidAt = originalPayment.ReceivedAt;
        Invoice receipt = await MakeReceiptAsync(source, originalPayment, now, ct);
        receipt.Content = $"Chuyển học phí sang lớp {difference.Enrollment?.Class.Name}";
        return receipt;
    }

    private async Task QueueReceiptSafelyAsync(int invoiceId, CancellationToken ct)
    {
        try
        {
            await _receiptEmails.EnqueueAsync(invoiceId, ct);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            _logger.LogWarning(exception, "Could not enqueue receipt email for invoice {InvoiceId}", invoiceId);
        }
    }

    private async Task AddReviewNotificationsAsync(Order order, string content, DateTime now, CancellationToken ct)
    {
        foreach (int userId in await _payments.GetReviewStaffIdsAsync(ct))
        {
            _payments.AddNotification(new Notification
            {
                UserId = userId,
                EventType = "PAYMENT_REVIEW",
                Title = "Thanh toán cần xử lý",
                Content = $"{order.OrderCode}: {content}",
                Link = "/reception/needs-action",
                CreatedAt = now
            });
        }
    }

    public async Task<OrderDto> GetOrderAsync(int id, CancellationToken ct = default)
    {
        OrderReadModel? order = await _payments.GetOrderAsync(id, ct);
        if (order == null)
        {
            throw new NotFoundException($"Không tìm thấy đơn hàng với mã {id}.");
        }

        if (order.MemberId != _currentUser.UserId)
        {
            await EnsureAnyStaffPermissionAsync(["payment.cash", "payment.qr", "payment.resolve", "refund.record", "receipt.print", "membership.sell"], ct);
        }

        return OrderDto.From(order);
    }

    public async Task<PagedResult<TransactionHistoryDto>> GetTransactionHistoryAsync(
        int? memberId, string? keyword, string? status, string? method, DateOnly? fromDate, DateOnly? toDate,
        int? page, int? pageSize, CancellationToken ct)
    {
        if (_currentUser.RoleCode == RoleCodes.Member)
        {
            memberId = _currentUser.UserId;
        }
        else if (_currentUser.RoleCode != RoleCodes.Manager)
        {
            throw new ForbiddenException();
        }
        if (fromDate > toDate)
        {
            throw new BusinessException("Khoảng ngày không hợp lệ.");
        }
        if (keyword?.Length > 100 || method is not (null or "CASH" or "VIETQR") ||
            status is not (null or "DUPLICATE" or "REFUNDED" or OrderStatuses.Pending or OrderStatuses.Paid or
                OrderStatuses.Expired or OrderStatuses.Cancelled or OrderStatuses.NeedsReview or OrderStatuses.Resolved))
        {
            throw new BusinessException("Bộ lọc giao dịch không hợp lệ.");
        }

        DateTime? fromUtc = fromDate.HasValue ? ScheduleTimeHelper.VietnamDayStartUtc(fromDate.Value) : null;
        DateTime? toUtc = toDate.HasValue ? ScheduleTimeHelper.VietnamDayEndExclusiveUtc(toDate.Value) : null;
        var (safePage, safeSize) = PaginationParams.Normalize(page, pageSize);
        var (items, count) = await _payments.GetTransactionHistoryAsync(memberId, keyword, status, method, fromUtc, toUtc, safePage, safeSize, ct);
        return new PagedResult<TransactionHistoryDto>(items.Select(TransactionHistoryDto.From).ToList(), safePage, safeSize, count);
    }

    public async Task<PagedResult<OrderDto>> GetOrdersAsync(DateOnly? date, string? status,
        string? orderType, int? memberId, int? page, int? pageSize, CancellationToken ct = default)
    {
        if (_currentUser.RoleCode == RoleCodes.Member)
        {
            if (memberId.HasValue && memberId.Value != _currentUser.UserId)
            {
                throw new ForbiddenException();
            }

            memberId = _currentUser.UserId;
        }
        else
        {
            await EnsureAnyStaffPermissionAsync(["payment.cash", "payment.qr", "payment.resolve", "refund.record", "receipt.print", "membership.sell"], ct);
        }

        if (status != null && status is not (OrderStatuses.Pending or OrderStatuses.Paid or
            OrderStatuses.Expired or OrderStatuses.Cancelled or OrderStatuses.NeedsReview or OrderStatuses.Resolved))
        {
            throw new BusinessException("Trạng thái đơn không hợp lệ.");
        }

        if (orderType != null && orderType is not (OrderTypes.Membership or OrderTypes.Class or
            OrderTypes.ClassDifference))
        {
            throw new BusinessException("Loại đơn không hợp lệ.");
        }

        var (safePage, safeSize) = PaginationParams.Normalize(page, pageSize);
        DateTime? fromUtc = date.HasValue ? ScheduleTimeHelper.VietnamDayStartUtc(date.Value) : null;
        DateTime? toUtc = date.HasValue ? ScheduleTimeHelper.VietnamDayEndExclusiveUtc(date.Value) : null;
        var (items, count) = await _payments.GetOrdersAsync(memberId, fromUtc, toUtc,
            status, orderType, safePage, safeSize, ct);
        return new PagedResult<OrderDto>(items.Select(OrderDto.From).ToList(), safePage, safeSize, count);
    }

    public async Task<PagedResult<InvoiceDto>> GetInvoicesAsync(
        DateOnly? fromDate, DateOnly? toDate, int? memberId, string? keyword, int? page, int? pageSize,
        CancellationToken ct = default)
    {
        if (fromDate.HasValue && toDate.HasValue && fromDate > toDate)
        {
            throw new BusinessException("Từ ngày không được sau Đến ngày.");
        }

        if (keyword?.Length > 50)
        {
            throw new BusinessException("Từ khóa tối đa 50 ký tự.");
        }

        if (_currentUser.RoleCode == RoleCodes.Member)
        {
            if (memberId.HasValue && memberId.Value != _currentUser.UserId)
            {
                throw new ForbiddenException();
            }

            memberId = _currentUser.UserId;
        }
        else
        {
            await EnsureStaffPermissionAsync("receipt.print", ct);
        }

        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        DateTime? fromUtc = fromDate.HasValue ? ScheduleTimeHelper.VietnamDayStartUtc(fromDate.Value) : null;
        DateTime? toUtc = toDate.HasValue ? ScheduleTimeHelper.VietnamDayEndExclusiveUtc(toDate.Value) : null;
        var (items, totalCount) = await _payments.GetInvoicesAsync(
            memberId, fromUtc, toUtc, keyword, safePage, safePageSize, ct);
        return new PagedResult<InvoiceDto>(items.Select(InvoiceDto.From).ToList(), safePage, safePageSize, totalCount);
    }

    public async Task<InvoiceDetailDto> GetInvoiceAsync(int id, CancellationToken ct = default)
    {
        InvoiceReadModel? invoice = await _payments.GetInvoiceAsync(id, ct);
        if (invoice == null)
        {
            throw new NotFoundException($"Không tìm thấy biên nhận với mã {id}.");
        }

        if (invoice.MemberId != _currentUser.UserId)
        {
            await EnsureStaffPermissionAsync("receipt.print", ct);
        }

        int originalId = invoice.OriginalId ?? invoice.Id;
        IReadOnlyList<InvoiceReadModel> revisions = await _payments.GetInvoiceRevisionsAsync(originalId, ct);
        return new InvoiceDetailDto(InvoiceDto.From(invoice), revisions.Select(InvoiceDto.From).ToList(),
            revisions.Any(item => item.Kind == "VOID"));
    }

    public async Task<InvoiceDto> VoidInvoiceAsync(int id, VoidInvoiceRequest request,
        CancellationToken ct = default)
    {
        await EnsureStaffPermissionAsync("receipt.void", ct);
        ValidateReason(request.Reason);
        if (!request.Confirm)
        {
            throw new BusinessException("Cần xác nhận thao tác hủy biên nhận.");
        }

        Invoice original = await GetOriginalInvoiceForEditAsync(id, ct);
        if (await _payments.HasVoidInvoiceAsync(id, ct))
        {
            throw new ConflictException("Biên nhận đã được hủy trước đó.");
        }

        Invoice voidInvoice = await MakeRevisionAsync(original, "VOID", request.Reason.Trim(),
            original.PayerName, original.Content, ct);
        await _unitOfWork.SaveChangesAsync(ct);
        return InvoiceDto.From(voidInvoice, original.Order.Member.MemberProfile?.MemberCode ?? string.Empty);
    }

    public async Task<InvoiceDto> AdjustInvoiceAsync(int id, AdjustInvoiceRequest request,
        CancellationToken ct = default)
    {
        await EnsureStaffPermissionAsync("receipt.void", ct);
        ValidateReason(request.Reason);
        Invoice original = await GetOriginalInvoiceForEditAsync(id, ct);
        if (await _payments.HasVoidInvoiceAsync(id, ct))
        {
            throw new ConflictException("Biên nhận đã được hủy.");
        }

        string payer = string.IsNullOrWhiteSpace(request.PayerName) ? original.PayerName : request.PayerName.Trim();
        string content = string.IsNullOrWhiteSpace(request.Content) ? original.Content : request.Content.Trim();
        if (!string.IsNullOrWhiteSpace(request.PayerName) &&
            !System.Text.RegularExpressions.Regex.IsMatch(payer, @"\A[\p{L}\p{M} ]{2,100}\z"))
        {
            throw new BusinessException("Tên người nộp tiền phải từ 2 đến 100 ký tự, gồm chữ cái và khoảng trắng.");
        }
        if (payer.Length > 100 || content.Length > 150 ||
            (payer == original.PayerName && content == original.Content))
        {
            throw new BusinessException("Nội dung điều chỉnh không hợp lệ hoặc không thay đổi.");
        }

        Invoice revision = await MakeRevisionAsync(original, "ADJUSTMENT", request.Reason.Trim(),
            payer, content, ct);
        await _unitOfWork.SaveChangesAsync(ct);
        return InvoiceDto.From(revision, original.Order.Member.MemberProfile?.MemberCode ?? string.Empty);
    }

    public async Task<byte[]> GetInvoicePdfAsync(int id, CancellationToken ct = default)
    {
        InvoiceDetailDto detail = await GetInvoiceAsync(id, ct);
        return InvoicePdfRenderer.Render(detail);
    }

    public async Task<PagedResult<ReviewItemDto>> GetReviewItemsAsync(string? type, int? page,
        int? pageSize, CancellationToken ct = default)
    {
        await EnsureAnyStaffPermissionAsync(["payment.resolve", "refund.record"], ct);
        if (type != null && type is not ("ORDER" or "PAYMENT" or "ENROLLMENT"))
        {
            throw new BusinessException("Loại mục cần xử lý không hợp lệ.");
        }

        IReadOnlyList<ReviewItemRow> rows = await _payments.GetReviewItemsAsync(ct);
        if (type != null)
        {
            rows = rows.Where(row => row.Type == type).ToList();
        }

        var (safePage, safeSize) = PaginationParams.Normalize(page, pageSize);
        return new PagedResult<ReviewItemDto>(rows.Skip((safePage - 1) * safeSize)
            .Take(safeSize).Select(ReviewItemDto.From).ToList(), safePage, safeSize, rows.Count);
    }

    public async Task<ResolveOrderDto> ResolveOrderAsync(int id, ResolveOrderRequest request,
        CancellationToken ct = default)
    {
        await EnsureStaffPermissionAsync("payment.resolve", ct);
        if (request.Action is not ("ACCEPT" or "TRANSFER_CLASS") || request.Note?.Length > 2000)
        {
            throw new BusinessException("Cách xử lý hoặc ghi chú không hợp lệ.");
        }

        Order? order = await _payments.GetOrderForUpdateAsync(id, ct);
        if (order == null)
        {
            throw new NotFoundException($"Không tìm thấy đơn hàng với mã {id}.");
        }

        if (order.Status != OrderStatuses.NeedsReview)
        {
            throw new ConflictException("Mục này đã được xử lý.");
        }

        if (await _payments.HasPendingDifferenceAsync(id, ct))
        {
            throw new ConflictException("Đơn đang chờ thanh toán chênh lệch.");
        }

        Payment? payment = await _payments.GetFirstUnresolvedPaymentAsync(id, ct);
        if (payment == null)
        {
            throw new ConflictException("Đơn chưa có giao dịch thực nhận.");
        }

        DateTime now = DateTime.UtcNow;
        Invoice? issuedReceipt = null;
        Invoice? sourceInvoice = null;
        if (request.Action == "ACCEPT")
        {
            if (order.OrderType == OrderTypes.Membership)
            {
                await ActivateProductAsync(order, now, true, ct);
            }
            else
            {
                bool isDifference = order.OrderType == OrderTypes.ClassDifference;
                if (isDifference && !CanCompleteDifference(order))
                {
                    throw new ConflictException("Đơn hoặc đăng ký gốc không còn chờ chuyển lớp.");
                }
                Enrollment? transferSource = isDifference ? order.SourceEnrollment : null;
                Class target = await ValidateClassForResolutionAsync(order.MemberId,
                    order.Enrollment?.ClassId, ct);
                Enrollment? previous = order.Enrollment;
                var replacement = new Enrollment
                {
                    Class = target,
                    MemberId = order.MemberId,
                    Status = EnrollmentStatuses.Enrolled,
                    EnrolledAt = now,
                    CreatedBy = _currentUser.UserId,
                    CreatedAt = now
                };
                _enrollments.Add(replacement);
                order.SourceEnrollment ??= previous;
                order.Enrollment = replacement;
                target.UpdatedAt = now;
                if (transferSource != null)
                {
                    transferSource.Status = EnrollmentStatuses.Transferred;
                    transferSource.TransferredTo = replacement;
                }
                if (isDifference && order.SourceOrderId.HasValue)
                {
                    sourceInvoice = await FinalizeSourceOrderAsync(order, now, ct)
                        ?? throw new ConflictException("Không thể tất toán giao dịch của đơn gốc.");
                }
            }
            order.Resolution = "ACCEPTED";
            order.PaidAt = payment.ReceivedAt;
            issuedReceipt = await MakeReceiptAsync(order, payment, now, ct);
        }
        else
        {
            if (order.OrderType == OrderTypes.ClassDifference)
            {
                throw new BusinessException("Không thể chuyển lớp lần nữa từ đơn chênh lệch.");
            }
            if (order.OrderType == OrderTypes.Membership || !request.TargetClassId.HasValue)
            {
                throw new BusinessException("Cần chọn lớp đích cho đơn lớp.");
            }

            Class target = await ValidateClassForResolutionAsync(order.MemberId,
                request.TargetClassId.Value, ct);
            target.UpdatedAt = now;
            var replacement = new Enrollment
            {
                Class = target,
                MemberId = order.MemberId,
                CreatedBy = _currentUser.UserId,
                CreatedAt = now
            };
            _enrollments.Add(replacement);
            if (target.Price > payment.Amount)
            {
                string orderCode = await GenerateUniqueOrderCodeAsync(ct);
                int orderExpiryMinutes = await GetOrderExpiryMinutesAsync(ct);
                replacement.Status = EnrollmentStatuses.PendingPayment;
                var difference = new Order
                {
                    OrderCode = orderCode,
                    MemberId = order.MemberId,
                    Member = order.Member,
                    OrderType = OrderTypes.ClassDifference,
                    Enrollment = replacement,
                    SourceOrder = order,
                    Amount = target.Price - payment.Amount,
                    Status = OrderStatuses.Pending,
                    ExpiresAt = now.AddMinutes(orderExpiryMinutes),
                    CreatedBy = _currentUser.UserId,
                    CreatedAt = now
                };
                _enrollments.AddOrder(difference);
                order.ResolutionNote = "Chờ thanh toán chênh lệch để chuyển lớp.";
                order.ResolvedBy = _currentUser.UserId;
                _payments.AddAuditLog(new AuditLog
                {
                    ActorId = _currentUser.UserId,
                    Action = "PAYMENT_TRANSFER_PENDING",
                    EntityType = "ORDER",
                    EntityId = order.Id.ToString(CultureInfo.InvariantCulture),
                    EntityCode = order.OrderCode,
                    Reason = string.IsNullOrWhiteSpace(request.Note) ? order.ReviewReason : request.Note.Trim(),
                    NewValues = JsonSerializer.Serialize(new { difference.OrderCode, targetClassId = target.Id }, ScmsJsonOptions.Default),
                    CreatedAt = now
                });
                await _unitOfWork.SaveChangesAsync(ct);
                return new ResolveOrderDto(OrderDto.From(order), OrderDto.From(difference));
            }

            replacement.Status = EnrollmentStatuses.Enrolled;
            replacement.EnrolledAt = now;
            order.SourceEnrollment ??= order.Enrollment;
            order.Enrollment = replacement;
            order.Resolution = "TRANSFERRED";
            order.PaidAt = payment.ReceivedAt;
            Invoice invoice = await MakeReceiptAsync(order, payment, now, ct);
            invoice.Content = $"Học phí lớp {target.Name}";
            issuedReceipt = invoice;
        }

        order.Status = OrderStatuses.Resolved;
        order.ResolvedBy = _currentUser.UserId;
        order.ResolvedAt = now;
        order.ResolutionNote = request.Note?.Trim();
        _payments.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "PAYMENT_RESOLVE",
            EntityType = "ORDER",
            EntityId = order.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = order.OrderCode,
            Reason = string.IsNullOrWhiteSpace(request.Note) ? order.ReviewReason : request.Note.Trim(),
            NewValues = JsonSerializer.Serialize(new { order.Resolution, order.ResolutionNote }, ScmsJsonOptions.Default),
            CreatedAt = now
        });
        _payments.AddNotification(new Notification
        {
            UserId = order.MemberId,
            EventType = "PAYMENT_SUCCESS",
            Title = "Thanh toán đã xử lý",
            Content = $"Đơn {order.OrderCode} đã được xử lý và hoàn tất.",
            Link = "/member/receipts",
            CreatedAt = now
        });
        await _unitOfWork.SaveChangesAsync(ct);
        if (issuedReceipt != null)
        {
            await QueueReceiptSafelyAsync(issuedReceipt.Id, ct);
        }
        if (sourceInvoice != null)
        {
            await QueueReceiptSafelyAsync(sourceInvoice.Id, ct);
        }
        return new ResolveOrderDto(OrderDto.From(order), null);
    }

    public async Task<RefundDto> RecordRefundAsync(RefundRequest request, CancellationToken ct = default)
    {
        await EnsureStaffPermissionAsync("refund.record", ct);
        if (request.SourceId <= 0 || request.SourceType is not ("ORDER" or "PAYMENT" or "ENROLLMENT") ||
            request.Amount <= 0 || request.TransferDate == default ||
            request.TransferDate > ScheduleTimeHelper.TodayVietnam() ||
            string.IsNullOrWhiteSpace(request.ReferenceCode) || request.ReferenceCode.Trim().Length > 50 ||
            !request.ReferenceCode.Trim().All(char.IsLetterOrDigit) ||
            request.Note?.Length > 2000)
        {
            throw new BusinessException("Thông tin hoàn tiền không hợp lệ.");
        }

        long received;
        Order? order = null;
        Payment? duplicate = null;
        Enrollment? enrollment = null;
        if (request.SourceType == "ORDER")
        {
            order = await _payments.GetOrderForUpdateAsync(request.SourceId, ct);
            if (order == null)
            {
                throw new NotFoundException("Không tìm thấy đơn cần hoàn tiền.");
            }

            if (order.Status != OrderStatuses.NeedsReview)
            {
                throw new ConflictException("Đơn không còn cần xử lý.");
            }

            if (await _payments.HasPendingDifferenceAsync(order.Id, ct))
            {
                throw new ConflictException("Đơn đang chờ thanh toán chênh lệch.");
            }

            received = await _payments.GetReceivedAmountAsync(order.Id, ct);
        }
        else if (request.SourceType == "PAYMENT")
        {
            duplicate = await _payments.GetDuplicatePaymentForUpdateAsync(request.SourceId, ct);
            if (duplicate == null)
            {
                throw new NotFoundException("Không tìm thấy giao dịch trả trùng.");
            }

            if (duplicate.DuplicateResolvedAt != null)
            {
                throw new ConflictException("Giao dịch trả trùng đã được xử lý.");
            }

            received = duplicate.Amount;
        }
        else
        {
            enrollment = await _payments.GetAwaitingRefundEnrollmentForUpdateAsync(request.SourceId, ct);
            if (enrollment == null)
            {
                throw new NotFoundException("Không tìm thấy đăng ký chờ hoàn tiền.");
            }

            received = await _payments.GetEnrollmentReceivedAmountAsync(enrollment.Id, ct);
        }

        if (received <= 0 || request.Amount != received ||
            await _payments.GetRefundedAmountAsync(request.SourceType, request.SourceId, ct) != 0)
        {
            throw new BusinessException("Số tiền hoàn phải bằng toàn bộ khoản thực nhận chưa hoàn.");
        }

        DateTime now = DateTime.UtcNow;
        var refund = new RefundRecord
        {
            OrderId = order?.Id,
            PaymentId = duplicate?.Id,
            EnrollmentId = enrollment?.Id,
            Amount = request.Amount,
            TransferDate = request.TransferDate,
            ReferenceCode = request.ReferenceCode.Trim(),
            Note = request.Note?.Trim(),
            RecordedBy = _currentUser.UserId,
            CreatedAt = now
        };
        _payments.AddRefund(refund);
        if (order != null)
        {
            order.Status = OrderStatuses.Resolved;
            order.Resolution = "REFUNDED";
            order.ResolvedBy = _currentUser.UserId;
            order.ResolvedAt = now;
            order.ResolutionNote = request.Note?.Trim();
        }

        if (duplicate != null)
        {
            duplicate.DuplicateResolvedBy = _currentUser.UserId;
            duplicate.DuplicateResolvedAt = now;
        }

        if (enrollment != null)
        {
            enrollment.Status = EnrollmentStatuses.Refunded;
        }

        _payments.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "REFUND_RECORD",
            EntityType = request.SourceType,
            EntityId = request.SourceId.ToString(CultureInfo.InvariantCulture),
            Reason = string.IsNullOrWhiteSpace(refund.Note)
                ? order?.ReviewReason ?? (duplicate != null ? "DUPLICATE" : "CLASS_CANCELLED")
                : refund.Note,
            NewValues = JsonSerializer.Serialize(new
            {
                request.Amount,
                refund.ReferenceCode,
                request.TransferDate,
                refund.Note
            }, ScmsJsonOptions.Default),
            CreatedAt = now
        });
        await _unitOfWork.SaveChangesAsync(ct);
        return new RefundDto(refund.Id, request.SourceType, request.SourceId, refund.Amount,
            refund.TransferDate, refund.ReferenceCode, refund.RecordedBy, refund.CreatedAt);
    }

    public async Task<PagedResult<RefundHistoryItemDto>> GetRefundsAsync(
        DateOnly? fromDate, DateOnly? toDate, string? sourceType,
        int? page, int? pageSize, CancellationToken ct = default)
    {
        await EnsureStaffPermissionAsync("refund.record", ct);
        if (fromDate.HasValue && toDate.HasValue && fromDate.Value > toDate.Value)
        {
            throw new BusinessException("Ngày bắt đầu không được lớn hơn ngày kết thúc.");
        }

        if (!string.IsNullOrWhiteSpace(sourceType))
        {
            string norm = sourceType.Trim().ToUpperInvariant();
            if (norm is not ("ORDER" or "PAYMENT" or "ENROLLMENT"))
            {
                throw new BusinessException("Loại nguồn hoàn tiền chỉ nhận ORDER, PAYMENT hoặc ENROLLMENT.");
            }
        }

        var (normalizedPage, normalizedPageSize) = PaginationParams.Normalize(page, pageSize);
        var (items, totalCount) = await _payments.GetRefundsAsync(
            fromDate, toDate, sourceType, normalizedPage, normalizedPageSize, ct);
        return new PagedResult<RefundHistoryItemDto>(
            items.Select(RefundHistoryItemDto.From).ToList(),
            normalizedPage,
            normalizedPageSize,
            totalCount);
    }

    private async Task<int> GetOrderExpiryMinutesAsync(CancellationToken ct)
    {
        Dictionary<string, string> settings = await _accounts.GetSettingsAsync(ct);
        return settings.TryGetValue("payment.order_expiry_minutes", out string? raw) &&
               int.TryParse(raw, NumberStyles.None, CultureInfo.InvariantCulture, out int minutes) &&
               minutes >= 1
            ? minutes
            : 15;
    }

    private async Task<Class> ValidateClassForResolutionAsync(int memberId, int? classId,
        CancellationToken ct)
    {
        if (!classId.HasValue)
        {
            throw new ConflictException("Đơn không có đăng ký lớp.");
        }

        Class? target = await _enrollments.GetClassForEnrollmentAsync(classId.Value, ct);
        if (target == null || target.Status != ClassStatuses.Open)
        {
            throw new ConflictException("Lớp không còn mở đăng ký.");
        }

        string? conflict = await GetClassConflictAsync(memberId, target, ct);
        if (conflict != null)
        {
            throw new ConflictException(conflict);
        }
        return target;
    }

    private async Task<string?> GetClassConflictAsync(int memberId, Class target, CancellationToken ct, IReadOnlyCollection<int>? excludeEnrollmentIds = null)
    {
        // I02: Reject enrolling or transferring into a class with no active sessions or whose first session already started.
        DateTime? firstActiveStart = target.Sessions
            .Where(s => s.Status != SessionStatuses.Cancelled)
            .OrderBy(s => s.StartsAt)
            .Select(s => (DateTime?)s.StartsAt)
            .FirstOrDefault();
        if (!firstActiveStart.HasValue)
        {
            return "Lớp không còn buổi học nào khả dụng để đăng ký.";
        }
        if (firstActiveStart.Value <= DateTime.UtcNow)
        {
            return "Lớp đã bắt đầu buổi đầu tiên, không thể đăng ký mới.";
        }

        // An expired enrollment can already be tracked through the order and appear in this navigation.
        int reserved = target.Enrollments.Count(item =>
            (excludeEnrollmentIds == null || !excludeEnrollmentIds.Contains(item.Id)) &&
            item.Status is EnrollmentStatuses.PendingPayment or EnrollmentStatuses.Enrolled);
        if (reserved >= target.Capacity)
        {
            return "Lớp đã hết chỗ.";
        }
        IReadOnlyList<Enrollment> existing = (await _enrollments.GetMemberActiveEnrollmentsWithSessionsAsync(memberId, ct))
            .Where(item => excludeEnrollmentIds == null || !excludeEnrollmentIds.Contains(item.Id))
            .ToList();
        if (existing.Any(item => item.ClassId == target.Id))
        {
            return "Học viên đã có đăng ký ở lớp này.";
        }
        if (existing.Any(item => item.Class.Course.SportId == target.Course.SportId))
        {
            return "Học viên đã có lớp cùng môn đang hiệu lực.";
        }

        foreach (Session session in target.Sessions.Where(s => s.Status != SessionStatuses.Cancelled))
        {
            if (existing.Any(item => item.Class.Sessions.Any(another =>
                another.Status != SessionStatuses.Cancelled &&
                session.StartsAt < another.EndsAt && session.EndsAt > another.StartsAt)))
            {
                return "Lớp đích trùng lịch học hiện có.";
            }
        }

        return null;
    }

    private async Task<string> GenerateUniqueOrderCodeAsync(CancellationToken ct)
    {
        for (int attempt = 0; attempt < 10; attempt++)
        {
            string code = OrderCodeGenerator.Generate();
            if (!await _enrollments.OrderCodeExistsAsync(code, ct))
            {
                return code;
            }
        }

        throw new ConflictException("Không thể tạo mã đơn mới.");
    }

    private async Task EnsureAnyStaffPermissionAsync(string[] codes, CancellationToken ct)
    {
        if (_currentUser.RoleCode == RoleCodes.Manager)
        {
            return;
        }

        if (_currentUser.RoleCode != RoleCodes.Receptionist)
        {
            throw new ForbiddenException();
        }

        AccountIdentity? identity = await _accounts.GetIdentityAsync(_currentUser.UserId, ct);
        if (identity == null)
        {
            throw new ForbiddenException();
        }

        string[] permissions = await _accounts.GetPermissionsAsync(identity.RoleId, identity.RoleCode, ct);
        if (!codes.Any(code => permissions.Contains(code, StringComparer.Ordinal)))
        {
            throw new ForbiddenException();
        }
    }

    private async Task<Invoice> GetOriginalInvoiceForEditAsync(int id, CancellationToken ct)
    {
        Invoice? invoice = await _payments.GetInvoiceForUpdateAsync(id, ct);
        if (invoice == null)
        {
            throw new NotFoundException($"Không tìm thấy biên nhận với mã {id}.");
        }

        if (invoice.Kind != "ORIGINAL")
        {
            throw new ConflictException("Chỉ có thể hủy hoặc điều chỉnh biên nhận gốc.");
        }

        return invoice;
    }

    private async Task<Invoice> MakeRevisionAsync(Invoice original, string kind, string reason,
        string payer, string content, CancellationToken ct)
    {
        DateTime now = DateTime.UtcNow;
        int id = await _payments.NextInvoiceIdAsync(ct);
        var revision = new Invoice
        {
            Id = id,
            ReceiptNo = $"BN{ScheduleTimeHelper.ToVietnamDate(now).Year}-{id.ToString("D6", CultureInfo.InvariantCulture)}",
            Kind = kind,
            Order = original.Order,
            Payment = original.Payment,
            OriginalId = original.Id,
            PayerName = payer,
            Content = content,
            Amount = original.Amount,
            Reason = reason,
            IssuedBy = _currentUser.UserId,
            IssuedAt = now
        };
        _payments.AddInvoice(revision);
        _payments.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = kind == "VOID" ? "INVOICE_VOID" : "INVOICE_ADJUSTMENT",
            EntityType = "INVOICE",
            EntityId = original.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = original.ReceiptNo,
            Reason = reason,
            OldValues = JsonSerializer.Serialize(new { original.PayerName, original.Content }, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new
            {
                revision.ReceiptNo,
                revision.PayerName,
                revision.Content,
                revision.Reason
            }, ScmsJsonOptions.Default),
            CreatedAt = now
        });
        return revision;
    }

    private static void ValidateReason(string? reason)
    {
        if (string.IsNullOrWhiteSpace(reason) || reason.Trim().Length is < 5 or > 500)
        {
            throw new BusinessException("Lý do phải từ 5 đến 500 ký tự.");
        }
    }

    private async Task EnsureStaffPermissionAsync(string code, CancellationToken ct)
    {
        if (_currentUser.RoleCode == RoleCodes.Manager)
        {
            return;
        }

        if (_currentUser.RoleCode != RoleCodes.Receptionist)
        {
            throw new ForbiddenException();
        }

        AccountIdentity? identity = await _accounts.GetIdentityAsync(_currentUser.UserId, ct);
        if (identity == null)
        {
            throw new ForbiddenException();
        }

        string[] permissions = await _accounts.GetPermissionsAsync(identity.RoleId, identity.RoleCode, ct);
        if (!permissions.Contains(code, StringComparer.Ordinal))
        {
            throw new ForbiddenException();
        }
    }

    private async Task ActivateProductAsync(Order order, DateTime now, bool reopen, CancellationToken ct)
    {
        if (order.OrderType == OrderTypes.Membership)
        {
            SCMS.Domain.Entities.Membership? membership = order.Membership;
            if (membership == null || (membership.Status != MembershipStatuses.PendingPayment &&
                !(reopen && membership.Status == MembershipStatuses.Cancelled)))
            {
                throw new ConflictException("Gói của đơn không còn chờ thanh toán.");
            }

            DateOnly today = ScheduleTimeHelper.ToVietnamDate(now);
            DateOnly? lastEnd = await _payments.GetLastMembershipEndAsync(order.MemberId, membership.Id, ct);
            DateOnly earliestStart = lastEnd.HasValue && lastEnd.Value >= today ? lastEnd.Value.AddDays(1) : today;
            if (reopen || membership.StartDate < earliestStart)
            {
                membership.StartDate = earliestStart;
                membership.EndDate = earliestStart.AddDays(membership.DurationDays - 1);
            }

            membership.Status = membership.StartDate <= today
                ? MembershipStatuses.Active
                : MembershipStatuses.PendingStart;
            return;
        }

        Enrollment? enrollment = order.Enrollment;
        bool hasActiveSessions = enrollment != null && HasActiveSessions(enrollment.Class);
        bool canActivatePending = enrollment != null &&
            enrollment.Status == EnrollmentStatuses.PendingPayment &&
            hasActiveSessions &&
            (enrollment.Class.Status == ClassStatuses.Open || enrollment.Class.Status == ClassStatuses.Ongoing);
        bool canReopenExpired = reopen && enrollment != null &&
            enrollment.Status == EnrollmentStatuses.Expired &&
            hasActiveSessions &&
            enrollment.Class.Status == ClassStatuses.Open;

        if (enrollment == null || enrollment.Class.DeletedAt != null || (!canActivatePending && !canReopenExpired))
        {
            throw new ConflictException("Đăng ký lớp của đơn không còn chờ thanh toán.");
        }

        if (reopen)
        {
            enrollment.Class.UpdatedAt = now;
        }
        enrollment.Status = EnrollmentStatuses.Enrolled;
        enrollment.EnrolledAt = now;

        if (order.OrderType == OrderTypes.ClassDifference)
        {
            if (!CanCompleteDifference(order))
            {
                throw new ConflictException("Đơn hoặc đăng ký gốc không còn chờ chuyển lớp.");
            }

            if (order.SourceEnrollment != null)
            {
                order.SourceEnrollment.Status = EnrollmentStatuses.Transferred;
                order.SourceEnrollment.TransferredToId = enrollment.Id;
            }

            // P04: Cancel any sibling PENDING difference orders for the same source enrollment and release their seats.
            if (order.SourceEnrollmentId.HasValue)
            {
                List<Order> siblingOrders = await _payments.GetOtherPendingDifferenceOrdersAsync(
                    order.SourceEnrollmentId.Value, order.Id, ct);
                foreach (Order sibling in siblingOrders)
                {
                    sibling.Status = OrderStatuses.Cancelled;
                    if (sibling.Enrollment?.Status == EnrollmentStatuses.PendingPayment)
                    {
                        sibling.Enrollment.Status = EnrollmentStatuses.Expired;
                    }
                }
            }

            if (order.SourceOrder != null)
            {
                order.SourceOrder.Status = OrderStatuses.Resolved;
                order.SourceOrder.Resolution = "TRANSFERRED";
                order.SourceOrder.ResolvedAt = now;
            }
        }
    }

    private static string GetOrderContent(Order order)
    {
        if (order.OrderType == OrderTypes.Membership)
        {
            return $"Gói thành viên {order.Membership?.Plan.Name}";
        }

        return order.OrderType == OrderTypes.ClassDifference
            ? $"Chênh lệch học phí lớp {order.Enrollment?.Class.Name}"
            : $"Học phí lớp {order.Enrollment?.Class.Name}";
    }
}
