using SCMS.Business.Services.Identity;

namespace SCMS.Api.Email;

internal sealed class PickupOtpEmailQueue : IOtpEmailQueue
{
    private readonly IEmailSender _sender;

    public PickupOtpEmailQueue(IEmailSender sender)
    {
        _sender = sender;
    }

    public Task EnqueueAsync(long otpId, string email, string code, DateTime expiresAt, CancellationToken ct = default)
    {
        return _sender.SendOtpAsync(email, code, expiresAt, ct);
    }
}
