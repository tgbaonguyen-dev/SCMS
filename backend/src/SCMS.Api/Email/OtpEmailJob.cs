using Hangfire;
using Microsoft.AspNetCore.DataProtection;
using SCMS.Business.Services.Identity;
using SCMS.Data.Repositories.Identity;

namespace SCMS.Api.Email;

public sealed class OtpEmailJob
{
    internal const string ProtectionPurpose = "SCMS.Identity.QueuedOtp.v1";

    private readonly OtpRepository _codes;
    private readonly IEmailSender _email;
    private readonly IDataProtector _protector;
    private readonly TimeProvider _clock;

    public OtpEmailJob(OtpRepository codes, IEmailSender email, IDataProtectionProvider protection, TimeProvider clock)
    {
        _codes = codes;
        _email = email;
        _protector = protection.CreateProtector(ProtectionPurpose);
        _clock = clock;
    }

    [AutomaticRetry(Attempts = 3, DelaysInSeconds = new[] { 10, 30, 60 })]
    public async Task DeliverAsync(long otpId, string encryptedCode, DateTime expiresAt, CancellationToken ct)
    {
        string? destination = await _codes.GetDeliverableEmailAsync(otpId, _clock.GetUtcNow().UtcDateTime, ct);
        if (destination is null)
        {
            return;
        }

        await _email.SendOtpAsync(destination, _protector.Unprotect(encryptedCode), expiresAt, ct);
    }
}
