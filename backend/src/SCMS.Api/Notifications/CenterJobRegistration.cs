using Hangfire;
using SCMS.Business.Services.Notifications;

namespace SCMS.Api.Notifications;

/// <summary>
/// Registers (or removes) center recurring jobs asynchronously after startup with bounded retry,
/// preventing startup crashes when PostgreSQL is briefly warming up during rolling deploys.
/// </summary>
internal sealed class CenterRecurringJobsHostedService : BackgroundService
{
    private const int _maxAttempts = 5;
    private static readonly string[] _jobIds =
    [
        "advance-classes", "advance-memberships", "remind-memberships",
        "remind-sessions", "warn-low-enrollment", "expire-class-choices",
        "invite-class-reviews", "close-attendance"
    ];

    private readonly IServiceProvider _services;
    private readonly IConfiguration _configuration;
    private readonly IHostEnvironment _environment;
    private readonly ILogger<CenterRecurringJobsHostedService> _logger;

    public CenterRecurringJobsHostedService(
        IServiceProvider services,
        IConfiguration configuration,
        IHostEnvironment environment,
        ILogger<CenterRecurringJobsHostedService> logger)
    {
        _services = services;
        _configuration = configuration;
        _environment = environment;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        bool enabled = _configuration.GetValue<bool?>("CenterJobs:Enabled") ?? !_environment.IsDevelopment();
        for (int attempt = 1; attempt <= _maxAttempts; attempt++)
        {
            try
            {
                IRecurringJobManager? recurring = _services.GetService<IRecurringJobManager>();
                if (recurring == null)
                {
                    return;
                }

                if (!enabled)
                {
                    foreach (string id in _jobIds)
                    {
                        recurring.RemoveIfExists(id);
                    }

                    return;
                }

                var local = new RecurringJobOptions { TimeZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh") };
                recurring.AddOrUpdate<CenterJobs>("advance-classes", j => j.AdvanceClassesAsync(CancellationToken.None), Cron.Minutely, local);
                recurring.AddOrUpdate<CenterJobs>("advance-memberships", j => j.AdvanceMembershipsAsync(CancellationToken.None), "5 0 * * *", local);
                recurring.AddOrUpdate<CenterJobs>("remind-memberships", j => j.RemindMembershipsAsync(CancellationToken.None), "0 8 * * *", local);
                recurring.AddOrUpdate<CenterJobs>("remind-sessions", j => j.RemindSessionsAsync(CancellationToken.None), "*/5 * * * *", local);
                recurring.AddOrUpdate<CenterJobs>("warn-low-enrollment", j => j.WarnLowEnrollmentAsync(CancellationToken.None), Cron.Hourly, local);
                recurring.AddOrUpdate<CenterJobs>("expire-class-choices", j => j.ExpireChoicesAsync(CancellationToken.None), Cron.Daily, local);
                recurring.AddOrUpdate<CenterJobs>("invite-class-reviews", j => j.InviteReviewsAsync(CancellationToken.None), Cron.Daily, local);
                recurring.AddOrUpdate<CenterJobs>("close-attendance", j => j.CloseAttendanceAsync(CancellationToken.None), Cron.Minutely, local);
                _logger.LogInformation("Registered center recurring jobs with Hangfire.");
                return;
            }
            catch (Exception ex) when (attempt < _maxAttempts && !stoppingToken.IsCancellationRequested)
            {
                TimeSpan delay = TimeSpan.FromSeconds(attempt * 2);
                _logger.LogWarning(
                    ex,
                    "Failed to register center recurring jobs on attempt {Attempt}/{MaxAttempts}. Retrying in {DelaySeconds}s.",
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
                    "Unable to register center recurring jobs after {MaxAttempts} attempts.",
                    _maxAttempts);
                return;
            }
        }
    }
}
