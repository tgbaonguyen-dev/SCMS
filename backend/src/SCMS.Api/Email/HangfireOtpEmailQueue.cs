using Hangfire;
using Microsoft.AspNetCore.DataProtection;
using SCMS.Business.Services.Identity;

namespace SCMS.Api.Email;

internal sealed class HangfireOtpEmailQueue : IOtpEmailQueue
{
    private readonly IBackgroundJobClient _jobs;
    private readonly IDataProtector _protector;

    public HangfireOtpEmailQueue(IBackgroundJobClient jobs, IDataProtectionProvider protection)
    {
        _jobs = jobs;
        _protector = protection.CreateProtector(OtpEmailJob.ProtectionPurpose);
    }

    public Task EnqueueAsync(long otpId, string email, string code, DateTime expiresAt, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();
        string encryptedCode = _protector.Protect(code);
        _jobs.Enqueue<OtpEmailJob>(job => job.DeliverAsync(otpId, encryptedCode, expiresAt, CancellationToken.None));
        return Task.CompletedTask;
    }
}
