using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Api.Authentication;
using SCMS.Business.Services.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Identity;

[ApiController]
[Route("api/users/me/change-email")]
[Authorize(Roles = RoleCodes.Member)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class UserEmailController : ControllerBase
{
    private readonly ChangeEmailService _changeEmail;

    public UserEmailController(ChangeEmailService changeEmail)
    {
        _changeEmail = changeEmail;
    }

    [HttpPost("send-otp")]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<SendOtpResponse>> SendOtp(
        SendChangeEmailOtpRequest request, CancellationToken ct)
    {
        return Ok(await _changeEmail.SendSelfOtpAsync(request, ct));
    }

    [HttpPost("confirm")]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<AuthMessageResponse>> Confirm(
        ConfirmChangeEmailRequest request, CancellationToken ct)
    {
        return Ok(await _changeEmail.ConfirmSelfAsync(request, ct));
    }
}
