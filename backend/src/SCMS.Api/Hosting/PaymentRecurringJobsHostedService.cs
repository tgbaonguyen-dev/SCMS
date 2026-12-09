using Hangfire;
using SCMS.Api.Payments;
using SCMS.Business.Services.Payments;

namespace SCMS.Api.Hosting;

/// <summary>
/// Registers payment maintenance recurring jobs asynchronously after startup with bounded retry,
/// preventing startup crashes when PostgreSQL is briefly warming up during rolling deploys.
/// </summary>
internal sealed class PaymentRecurringJobsHostedService : BackgroundService
{
    private const int _maxAttempts = 5;
    private readonly IRecurringJobManager _recurringJobManager;
    private readonly ILogger<PaymentRecurringJobsHostedService> _logger;

    public PaymentRecurringJobsHostedService(
        IRecurringJobManager recurringJobManager,
        ILogger<PaymentRecurringJobsHostedService> logger)
    {
        _recurringJobManager = recurringJobManager;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        for (int attempt = 1; attempt <= _maxAttempts; attempt++)
        {
            try
            {
                _recurringJobManager.AddOrUpdate<PaymentMaintenanceService>(
                    "expire-payment-orders",
                    job => job.ExpirePendingOrdersAsync(CancellationToken.None),
                    Cron.Minutely);

                _recurringJobManager.AddOrUpdate<PaymentMaintenanceService>(
                    "cancel-expired-order-qr",
                    job => job.CancelExpiredQrAsync(CancellationToken.None),
                    Cron.Minutely);

                _recurringJobManager.AddOrUpdate<ScheduledReconciliation>(
                    "reconcile-payment-orders",
                    job => job.RunAsync(null!, CancellationToken.None),
                    Cron.Minutely);

                _logger.LogInformation("Registered payment recurring jobs with Hangfire.");
                return;
            }
            catch (Exception ex) when (attempt < _maxAttempts && !stoppingToken.IsCancellationRequested)
            {
                TimeSpan delay = TimeSpan.FromSeconds(attempt * 2);
                _logger.LogWarning(
                    ex,
                    "Failed to register payment recurring jobs on attempt {Attempt}/{MaxAttempts}. Retrying in {DelaySeconds}s.",
                    attempt,
                    _maxAttempts,
                    delay.TotalSeconds);

                try
                {
                    await Task.Delay(delay, stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    return;
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(
                    ex,
                    "Unable to register payment recurring jobs after {MaxAttempts} attempts.",
                    _maxAttempts);
                return;
            }
        }
    }
}
