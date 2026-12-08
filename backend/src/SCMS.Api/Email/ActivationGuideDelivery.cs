using Hangfire;
using SCMS.Business.Services.Identity;
using SCMS.Data.Repositories.Identity;

namespace SCMS.Api.Email;

public sealed class ActivationGuideDelivery : IActivationGuideDelivery
{
    private readonly IEmailSender _email;
    private readonly AccountRepository _accounts;
    private readonly ILogger<ActivationGuideDelivery> _logger;
    private readonly IBackgroundJobClient? _jobs;

    public ActivationGuideDelivery(IEmailSender email, AccountRepository accounts, ILogger<ActivationGuideDelivery> logger,
        IBackgroundJobClient? jobs = null)
    {
        _email = email;
        _accounts = accounts;
        _logger = logger;
        _jobs = jobs;
    }

    public async Task SendAsync(int memberId, string email, CancellationToken ct)
    {
        try
        {
            await _email.SendActivationGuideAsync(email, ct);
            return;
        }
        catch (EmailDeliveryException)
        {
            _logger.LogWarning("Could not deliver activation guide for member {MemberId}", memberId);
        }

        if (_jobs != null)
        {
            try
            {
                _jobs.Enqueue<ActivationGuideDelivery>(job => job.RetryAsync(memberId, CancellationToken.None));
                return;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Could not queue activation guide for member {MemberId}", memberId);
            }
        }

        throw new AuthException(503, "ACTIVATION_GUIDE_UNAVAILABLE",
            "Đã tạo tài khoản nhưng chưa thể gửi thư hướng dẫn. Học viên có thể tự kích hoạt trên trang Kinetra.");
    }

    [AutomaticRetry(Attempts = 5)]
    public async Task RetryAsync(int memberId, CancellationToken ct)
    {
        string? email = await _accounts.GetPendingActivationEmailAsync(memberId, ct);
        if (email != null)
        {
            await _email.SendActivationGuideAsync(email, ct);
        }
    }
}
