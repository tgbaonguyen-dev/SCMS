using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Api.Authentication;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Identity;

namespace SCMS.Api.Controllers.Identity;

[ApiController]
[Route("api/members")]
[Authorize(Roles = "MANAGER,RECEPTIONIST")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class DeskMembersController : ControllerBase
{
    private readonly DeskMemberService _members;
    private readonly ChangeEmailService _changeEmail;

    public DeskMembersController(DeskMemberService members, ChangeEmailService changeEmail)
    {
        _members = members;
        _changeEmail = changeEmail;
    }

    [HttpGet]
    [RequirePermission("member.view")]
    public async Task<ActionResult<PagedResult<DeskMemberDto>>> Search(string? search,
        string? membershipStatus, int? classId, string? status, int? page, int? pageSize, CancellationToken ct)
    {
        return Ok(await _members.SearchAsync(search, membershipStatus, classId, status, page, pageSize, ct));
    }

    [HttpGet("{id:int}")]
    [RequirePermission("member.view")]
    public async Task<ActionResult<ManagedMemberDetailDto>> GetDetail(int id, CancellationToken ct)
    {
        return Ok(await _members.GetDetailAsync(id, ct));
    }

    [HttpPost("register-on-behalf")]
    [RequirePermission("member.register")]
    public async Task<ActionResult<DeskMemberDto>> Register(RegisterDeskMemberRequest request, CancellationToken ct)
    {
        var member = await _members.RegisterAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, member);
    }

    [HttpPut("{id:int}")]
    [RequirePermission("member.edit")]
    public async Task<ActionResult<ManagedMemberDetailDto>> Update(
        int id, UpdateManagedMemberRequest request, CancellationToken ct)
    {
        return Ok(await _members.UpdateAsync(id, request, ct));
    }

    [HttpPost("{id:int}/lock")]
    [RequirePermission("member.lock")]
    public async Task<ActionResult<DeskMemberDto>> Lock(
        int id, AccountReasonRequest request, CancellationToken ct)
    {
        return Ok(await _members.LockAsync(id, request, ct));
    }

    [HttpPost("{id:int}/unlock")]
    [RequirePermission("member.lock")]
    public async Task<ActionResult<DeskMemberDto>> Unlock(
        int id, AccountReasonRequest request, CancellationToken ct)
    {
        return Ok(await _members.UnlockAsync(id, request, ct));
    }

    [HttpPost("{id:int}/change-email/send-otp")]
    [RequirePermission("member.change_email")]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<SendOtpResponse>> SendChangeEmailOtp(
        int id, DeskSendChangeEmailOtpRequest request, CancellationToken ct)
    {
        return Ok(await _changeEmail.SendOnBehalfOtpAsync(id, request, ct));
    }

    [HttpPost("{id:int}/change-email/confirm")]
    [RequirePermission("member.change_email")]
    [EnableRateLimiting(AuthRegistration.OtpLimit)]
    public async Task<ActionResult<DeskMemberDto>> ConfirmChangeEmail(
        int id, ConfirmChangeEmailRequest request, CancellationToken ct)
    {
        return Ok(await _changeEmail.ConfirmOnBehalfAsync(id, request, ct));
    }
}
