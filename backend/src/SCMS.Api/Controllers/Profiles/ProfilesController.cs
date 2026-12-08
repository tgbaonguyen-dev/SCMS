using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Profiles;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Profiles;

[ApiController]
[Authorize]
[Route("api")]
public class ProfilesController : ControllerBase
{
    private readonly IProfileService _profileService;

    public ProfilesController(IProfileService profileService)
    {
        _profileService = profileService;
    }

    [HttpGet("members/me/profile")]
    [Authorize(Roles = RoleCodes.Member)]
    public async Task<ActionResult<MemberProfileDto>> GetMyMemberProfile(CancellationToken ct)
    {
        return Ok(await _profileService.GetMyMemberProfileAsync(ct));
    }

    [HttpPut("members/me/profile")]
    [Authorize(Roles = RoleCodes.Member)]
    public async Task<ActionResult<MemberProfileDto>> UpdateMyMemberProfile(
        [FromBody] UpdateMemberProfileRequest request,
        CancellationToken ct)
    {
        return Ok(await _profileService.UpdateMyMemberProfileAsync(request, ct));
    }

    // TODO: tighten to [RequirePermission("coach_profile.edit_own")] once dynamic RBAC (UC13) merges.
    [HttpGet("coaches/me/profile")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<ActionResult<CoachProfileDto>> GetMyCoachProfile(CancellationToken ct)
    {
        return Ok(await _profileService.GetMyCoachProfileAsync(ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("coach_profile.edit_own")] once dynamic RBAC (UC13) merges.
    [HttpPut("coaches/{id:int}/profile")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<CoachProfileDto>> UpdateCoachProfile(
        int id,
        [FromBody] UpdateCoachProfileRequest request,
        CancellationToken ct)
    {
        return Ok(await _profileService.UpdateCoachProfileAsync(id, request, ct));
    }
}
