using Hangfire.Server;
using SCMS.Business.Services.Payments;

namespace SCMS.Api.Payments;

public sealed class ScheduledReconciliation
{
    private readonly PaymentMaintenanceService _payments;

    public ScheduledReconciliation(PaymentMaintenanceService payments)
    {
        _payments = payments;
    }

    public Task RunAsync(PerformContext context, CancellationToken ct) =>
        _payments.ReconcileScheduledAsync(new DateTimeOffset(context.BackgroundJob.CreatedAt.ToUniversalTime()), ct);
}
