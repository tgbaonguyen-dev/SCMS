using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Audit;
using SCMS.Data.Repositories.Payments;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Payments;

public sealed class PaymentMaintenanceService
{
    private readonly IPaymentRepository _payments;
    private readonly SystemSettingsRepository _settings;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IPaymentGateway _gateway;
    private readonly PaymentService _paymentService;
    private readonly ILogger<PaymentMaintenanceService> _logger;

    public PaymentMaintenanceService(IPaymentRepository payments, IUnitOfWork unitOfWork,
        IPaymentGateway gateway, PaymentService paymentService,
        ILogger<PaymentMaintenanceService> logger, SystemSettingsRepository settings)
    {
        _payments = payments;
        _settings = settings;
        _unitOfWork = unitOfWork;
        _gateway = gateway;
        _paymentService = paymentService;
        _logger = logger;
    }

    public async Task ExpirePendingOrdersAsync(CancellationToken ct = default)
    {
        DateTime now = DateTime.UtcNow;
        int lastId = 0;
        while (true)
        {
            var ids = await _payments.GetExpiredPendingOrderIdsAsync(now, lastId, ct);
            if (ids.Count == 0) return;
            foreach (int id in ids) await ExpireOrderAsync(id, now, ct);
            lastId = ids[^1];
            _payments.ClearTracking();
        }
    }

    private async Task ExpireOrderAsync(int id, DateTime now, CancellationToken ct)
    {
        Order? order = await _payments.GetOrderForUpdateAsync(id, ct);
        if (order == null || order.Status != OrderStatuses.Pending || order.ExpiresAt > now)
        {
            return;
        }

        order.Status = OrderStatuses.Expired;
        order.QrCancelPending = order.ProviderRef != null;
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
        }
        catch (DbUpdateConcurrencyException exception)
        {
            _payments.ClearTracking();
            _logger.LogInformation(exception, "Order {OrderId} changed during expiry", id);
        }
    }

    public async Task CancelExpiredQrAsync(CancellationToken ct = default)
    {
        int lastId = 0;
        while (true)
        {
            var ids = await _payments.GetPendingQrCancellationIdsAsync(lastId, ct);
            if (ids.Count == 0) return;
            foreach (int id in ids)
            {
                try
                {
                    await _unitOfWork.ExecuteInTransactionAsync(async token =>
                    {
                        await _unitOfWork.AcquireAdvisoryLockAsync($"expired-qr:{id}", token);
                        var order = await _payments.GetPendingQrCancellationAsync(id, token);
                        if (order == null) return;
                        if ((order.Status == OrderStatuses.Expired || order.Status == OrderStatuses.Cancelled) &&
                            order.ProviderRef != null)
                        {
                            await _gateway.CancelQrAsync(order.ProviderRef, token);
                        }
                        await _payments.ClearPendingQrCancellationAsync(id, token);
                    }, ct);
                }
                catch (Exception exception) when (exception is HttpRequestException ||
                    (exception is OperationCanceledException && !ct.IsCancellationRequested))
                {
                    _logger.LogWarning(exception, "Will retry cancellation of expired QR for order {OrderId}", id);
                }
            }
            lastId = ids[^1];
        }
    }

    public async Task ReconcileOrdersAsync(CancellationToken ct = default)
    {
        await ReconcileOrdersAsync(await ReadIntervalAsync(ct), ct);
    }

    public async Task ReconcileScheduledAsync(DateTimeOffset enqueuedAt, CancellationToken ct)
    {
        int interval = await ReadIntervalAsync(ct);
        // UTC minute slots also support intervals such as 7 or 59 across hour boundaries.
        if ((enqueuedAt.ToUnixTimeSeconds() / 60) % interval == 0)
            await ReconcileOrdersAsync(interval, ct);
    }

    private async Task<int> ReadIntervalAsync(CancellationToken ct)
    {
        string? value = await _settings.GetValueAsync("payment.reconcile_interval_minutes", ct);
        return int.TryParse(value, out int minutes) && minutes is >= 1 and <= 60 ? minutes : 5;
    }

    private async Task ReconcileOrdersAsync(int interval, CancellationToken ct)
    {
        DateTime now = DateTime.UtcNow;
        IReadOnlyList<int> ids = await _payments.GetReconciliationOrderIdsAsync(now, now.AddMinutes(-interval), ct);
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
