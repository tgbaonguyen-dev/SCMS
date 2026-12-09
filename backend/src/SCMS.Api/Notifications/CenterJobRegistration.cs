using Hangfire;
using SCMS.Business.Services.Notifications;

namespace SCMS.Api.Notifications;

internal static class CenterJobRegistration
{
    public static void RegisterCenterJobs(this WebApplication app)
    {
        bool enabled = app.Configuration.GetValue<bool?>("CenterJobs:Enabled") ?? !app.Environment.IsDevelopment();
        var recurring = app.Services.GetService<IRecurringJobManager>();
        if (!enabled)
        {
            if (recurring != null)
            {
                foreach (string id in new[] { "advance-classes", "advance-memberships", "remind-memberships",
                    "remind-sessions", "warn-low-enrollment", "expire-class-choices", "invite-class-reviews", "close-attendance" })
                    recurring.RemoveIfExists(id);
            }
            return;
        }

        var jobs = app.Services.GetRequiredService<IRecurringJobManager>();
        var local = new RecurringJobOptions { TimeZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh") };
        jobs.AddOrUpdate<CenterJobs>("advance-classes", j => j.AdvanceClassesAsync(CancellationToken.None), Cron.Minutely, local);
        jobs.AddOrUpdate<CenterJobs>("advance-memberships", j => j.AdvanceMembershipsAsync(CancellationToken.None), "5 0 * * *", local);
        jobs.AddOrUpdate<CenterJobs>("remind-memberships", j => j.RemindMembershipsAsync(CancellationToken.None), "0 8 * * *", local);
        jobs.AddOrUpdate<CenterJobs>("remind-sessions", j => j.RemindSessionsAsync(CancellationToken.None), "*/5 * * * *", local);
        jobs.AddOrUpdate<CenterJobs>("warn-low-enrollment", j => j.WarnLowEnrollmentAsync(CancellationToken.None), Cron.Hourly, local);
        jobs.AddOrUpdate<CenterJobs>("expire-class-choices", j => j.ExpireChoicesAsync(CancellationToken.None), Cron.Daily, local);
        jobs.AddOrUpdate<CenterJobs>("invite-class-reviews", j => j.InviteReviewsAsync(CancellationToken.None), Cron.Daily, local);
        jobs.AddOrUpdate<CenterJobs>("close-attendance", j => j.CloseAttendanceAsync(CancellationToken.None), Cron.Minutely, local);
    }
}
