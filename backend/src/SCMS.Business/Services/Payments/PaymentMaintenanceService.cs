using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Payments;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Payments;

public sealed class PaymentMaintenanceService
{
    private readonly IPaymentRepository _payments;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IPaymentGateway _gateway;
    private readonly PaymentService _paymentService;
    private readonly ILogger<PaymentMaintenanceService> _logger;

    public PaymentMaintenanceService(IPaymentRepository payments, IUnitOfWork unitOfWork,
        IPaymentGateway gateway, PaymentService paymentService,
        ILogger<PaymentMaintenanceService> logger)
    {
        _payments = payments;
        _unitOfWork = unitOfWork;
        _gateway = gateway;
        _paymentService = paymentService;
        _logger = logger;
    }

    public async Task ExpirePendingOrdersAsync(CancellationToken ct = default)
    {
        DateTime now = DateTime.UtcNow;
        IReadOnlyList<int> ids = await _payments.GetExpiredPendingOrderIdsAsync(now, ct);
        foreach (int id in ids)
        {
            Order? order = await _payments.GetOrderForUpdateAsync(id, ct);
            if (order == null || order.Status != OrderStatuses.Pending || order.ExpiresAt > now)
            {
                continue;
            }

            order.Status = OrderStatuses.Expired;
            if (order.Membership?.Status == MembershipStatuses.PendingPayment)
            {
                order.Membership.Status = MembershipStatuses.Cancelled;
            }

            if (order.Enrollment?.Status == EnrollmentStatuses.PendingPayment)
            {
                order.Enrollment.Status = EnrollmentStatuses.Expired;
                order.Enrollment.Class.UpdatedAt = now;
            }

            try
            {
                await _unitOfWork.SaveChangesAsync(ct);
                if (order.ProviderRef != null)
                {
                    await _gateway.CancelQrAsync(order.ProviderRef, ct);
                }
            }
            catch (DbUpdateConcurrencyException exception)
            {
                _payments.ClearTracking();
                _logger.LogInformation(exception, "Order {OrderId} changed during expiry", id);
            }
            catch (Exception exception) when (exception is HttpRequestException ||
                (exception is OperationCanceledException && !ct.IsCancellationRequested))
            {
                _logger.LogWarning(exception, "Could not cancel expired QR for order {OrderId}", id);
            }
        }
    }

    public async Task ReconcileOrdersAsync(CancellationToken ct = default)
    {
        DateTime now = DateTime.UtcNow;
        IReadOnlyList<int> ids = await _payments.GetReconciliationOrderIdsAsync(now, now.AddMinutes(-5), ct);
        foreach (int id in ids)
        {
            try
            {
                OrderReadModel? candidate = await _payments.GetOrderAsync(id, ct);
                if (candidate?.ProviderRef == null)
                {
                    continue;
                }
                var incoming = await _gateway.GetPaymentsAsync(candidate.ProviderRef, ct);
                foreach (IncomingPayment payment in incoming)
                {
                    await _paymentService.RecordIncomingAsync(payment, ct);
                    _payments.ClearTracking();
                }

                Order? order = await _payments.GetOrderForUpdateAsync(id, ct);
                if (order == null || order.ProviderRef != candidate.ProviderRef)
                {
                    continue;
                }
                order.ReconciledAt = DateTime.UtcNow;
                await _unitOfWork.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException exception)
            {
                _logger.LogInformation(exception, "Order {OrderId} changed during reconciliation", id);
            }
            catch (Exception exception) when (exception is HttpRequestException ||
                (exception is OperationCanceledException && !ct.IsCancellationRequested))
            {
                _logger.LogWarning(exception, "Could not reconcile order {OrderId}", id);
            }
            finally
            {
                _payments.ClearTracking();
            }
        }
    }
}
