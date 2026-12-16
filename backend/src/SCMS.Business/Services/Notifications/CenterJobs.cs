using System.Globalization;
using SCMS.Business.Common.Time;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Notifications;
using SCMS.Data.Repositories.Scheduling;

namespace SCMS.Business.Services.Notifications;

public sealed class CenterJobs
{
    private readonly ScheduledOperationsRepository _repository;
    private readonly IClassRepository _settings;
    private readonly IUnitOfWork _work;
    private readonly INotificationEmailQueue _email;
    private readonly TimeProvider _clock;

    public CenterJobs(ScheduledOperationsRepository repository, IClassRepository settings, IUnitOfWork work,
        INotificationEmailQueue email, TimeProvider clock)
    {
        _repository = repository;
        _settings = settings;
        _work = work;
        _email = email;
        _clock = clock;
    }

    public Task AdvanceClassesAsync(CancellationToken ct = default) =>
        _work.ExecuteInTransactionAsync(async token =>
        {
            await _work.AcquireAdvisoryLockAsync("schedule", token);
            await _repository.AdvanceClassesAsync(_clock.GetUtcNow().UtcDateTime, token);
        }, ct);

    public Task AdvanceMembershipsAsync(CancellationToken ct = default)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        return _work.ExecuteInTransactionAsync(token =>
            _repository.AdvanceMembershipsAsync(ScheduleTimeHelper.ToVietnamDate(now), now, token), ct);
    }

    public async Task CloseAttendanceAsync(CancellationToken ct = default)
    {
        string? text = await _repository.GetAttendanceCutoffAsync(ct);
        if (!TimeOnly.TryParseExact(text, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var cutoff))
            cutoff = new TimeOnly(23, 59);
        await _repository.CloseAttendanceAsync(_clock.GetUtcNow().UtcDateTime, cutoff, ct);
    }

    public Task ExpireChoicesAsync(CancellationToken ct = default) =>
        _repository.ExpireChoicesAsync(_clock.GetUtcNow().UtcDateTime, ct);

    public async Task RemindSessionsAsync(CancellationToken ct = default)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        int hours = await _settings.GetSettingIntAsync("class.session_reminder_hours", 2, ct);
        await _repository.RemindSessionsAsync(now, now.AddHours(hours), ct);
    }

    public async Task WarnLowEnrollmentAsync(CancellationToken ct = default)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        int hours = await _settings.GetSettingIntAsync("class.low_enrollment_alert_hours", 48, ct);
        await _repository.WarnLowEnrollmentAsync(now, now.AddHours(hours), ct);
    }

    public async Task InviteReviewsAsync(CancellationToken ct = default)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        int days = await _settings.GetSettingIntAsync("training.review_window_days", 14, ct);
        await _repository.InviteReviewsAsync(now, now.AddDays(-days), ct);
    }

    public async Task RemindMembershipsAsync(CancellationToken ct = default)
    {
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        int days = await _settings.GetSettingIntAsync("membership.expiry_reminder_days", 7, ct);
        DateOnly endDate = ScheduleTimeHelper.ToVietnamDate(now).AddDays(days);
        await _work.ExecuteInTransactionAsync(async token =>
        {
            var ids = await _repository.RemindMembershipsAsync(now, endDate, token);
            foreach (long id in ids) await _email.EnqueueAsync(id, token);
        }, ct);
    }
}
