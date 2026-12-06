using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Api.Authentication;
using SCMS.Business.Services.Identity;

namespace SCMS.Api.Controllers.Identity;

[ApiController]
[Route("api/auth")]
[Authorize]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AuthController : ControllerBase
{
    private readonly AuthService _auth;
    private readonly EmailOtpService _otp;

    public AuthController(AuthService auth, EmailOtpService otp)
    {
        _auth = auth;
        _otp = otp;
    }

    [HttpPost("register/send-otp")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<SendOtpResponse>> SendRegistrationOtp(RegisterSendOtpRequest request, CancellationToken ct)
    {
        return Ok(await _otp.SendRegistrationAsync(request, ct));
    }

    [HttpPost("register/verify-otp")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<VerifyOtpResponse>> VerifyRegistrationOtp(VerifyOtpRequest request, CancellationToken ct)
    {
        return Ok(await _otp.VerifyAsync(request, OtpPurpose.Register, ct));
    }

    [HttpPost("register/complete")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.LoginLimit)]
    [ProducesResponseType(StatusCodes.Status201Created)]
    public async Task<ActionResult<AuthSessionDto>> Register(RegisterCompleteRequest request, CancellationToken ct)
    {
        return CreatedAtAction(nameof(Me), await _auth.RegisterAsync(request, GetDeviceInfo(), ct));
    }

    [HttpPost("activate/send-otp")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<SendOtpResponse>> SendActivationOtp(SendOtpRequest request, CancellationToken ct)
    {
        return Ok(await _otp.SendAsync(request, OtpPurpose.Activate, ct));
    }

    [HttpPost("activate/verify-otp")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<VerifyOtpResponse>> VerifyActivationOtp(VerifyOtpRequest request, CancellationToken ct)
    {
        return Ok(await _otp.VerifyAsync(request, OtpPurpose.Activate, ct));
    }

    [HttpPost("activate/complete")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.LoginLimit)]
    public async Task<ActionResult<AuthSessionDto>> Activate(ActivateAccountRequest request, CancellationToken ct)
    {
        return Ok(await _auth.ActivateAsync(request, GetDeviceInfo(), ct));
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.LoginLimit)]
    public async Task<ActionResult<AuthSessionDto>> Login(LoginRequest request, CancellationToken ct)
    {
        return Ok(await _auth.LoginAsync(request, GetDeviceInfo(), ct));
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.LoginLimit)]
    public async Task<ActionResult<RefreshResponse>> Refresh(RefreshRequest request, CancellationToken ct)
    {
        return Ok(await _auth.RefreshAsync(request, GetDeviceInfo(), ct));
    }

    [HttpPost("logout")]
    [AllowTemporaryPassword(AllowRevokedSession = true)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout(RefreshRequest request, CancellationToken ct)
    {
        var identity = AuthRequestIdentity.Read(User);
        await _auth.LogoutAsync(identity.UserId, identity.SessionId, identity.SessionVersion, request, ct);
        return NoContent();
    }

    [HttpPost("forgot-password/send-otp")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<SendOtpResponse>> SendResetOtp(SendOtpRequest request, CancellationToken ct)
    {
        return Ok(await _otp.SendAsync(request, OtpPurpose.ResetPassword, ct));
    }

    [HttpPost("forgot-password/verify-otp")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<VerifyOtpResponse>> VerifyResetOtp(VerifyOtpRequest request, CancellationToken ct)
    {
        return Ok(await _otp.VerifyAsync(request, OtpPurpose.ResetPassword, ct));
    }

    [HttpPost("forgot-password/reset")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.LoginLimit)]
    public async Task<ActionResult<AuthMessageResponse>> ResetPassword(ResetPasswordRequest request, CancellationToken ct)
    {
        return Ok(await _auth.ResetPasswordAsync(request, ct));
    }

    [HttpPost("change-password")]
    [AllowTemporaryPassword]
    [EnableRateLimiting(AuthRegistration.ChangePasswordLimit)]
    public async Task<ActionResult<AuthMessageResponse>> ChangePassword(ChangePasswordRequest request, CancellationToken ct)
    {
        var identity = AuthRequestIdentity.Read(User);
        return Ok(await _auth.ChangePasswordAsync(identity.UserId, identity.SessionId, identity.SessionVersion, request, ct));
    }

    [HttpGet("me")]
    public async Task<ActionResult<AuthUserDto>> Me(CancellationToken ct)
    {
        return Ok(await _auth.GetMeAsync(AuthRequestIdentity.Read(User).UserId, ct));
    }

    private string? GetDeviceInfo()
    {
        string agent = Request.Headers.UserAgent.ToString();
        if (string.IsNullOrWhiteSpace(agent))
        {
            return null;
        }

        return agent.Length > 512 ? agent[..512] : agent;
    }
}
