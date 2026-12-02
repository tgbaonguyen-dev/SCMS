namespace SCMS.Business.Services.Identity;

public interface IOtpEmailQueue
{
    Task EnqueueAsync(long otpId, string email, string code, DateTime expiresAt, CancellationToken ct = default);
}
