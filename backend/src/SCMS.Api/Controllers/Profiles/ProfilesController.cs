using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Profiles;

namespace SCMS.Api.Controllers.Profiles;

[ApiController]
[Route("api")]
public class ProfilesController : ControllerBase
{
    private readonly IProfileService _profileService;

    public ProfilesController(IProfileService profileService)
    {
        _profileService = profileService;
    }

    // TODO: enforce MEMBER role once Identity/RBAC middleware is merged.
    [HttpGet("members/me/profile")]
    public async Task<ActionResult<MemberProfileDto>> GetMyMemberProfile(CancellationToken ct)
    {
        return Ok(await _profileService.GetMyMemberProfileAsync(ct));
    }

    // TODO: enforce MEMBER role once Identity/RBAC middleware is merged.
    [HttpPut("members/me/profile")]
    public async Task<ActionResult<MemberProfileDto>> UpdateMyMemberProfile(
        [FromBody] UpdateMemberProfileRequest request,
        CancellationToken ct)
    {
        return Ok(await _profileService.UpdateMyMemberProfileAsync(request, ct));
    }

    // TODO: enforce coach_profile.edit_own permission once Identity/RBAC middleware is merged.
    [HttpGet("coaches/me/profile")]
    public async Task<ActionResult<CoachProfileDto>> GetMyCoachProfile(CancellationToken ct)
    {
        return Ok(await _profileService.GetMyCoachProfileAsync(ct));
    }

    // TODO: enforce coach_profile.edit_own or MANAGER once Identity/RBAC middleware is merged.
    [HttpPut("coaches/{id:int}/profile")]
    public async Task<ActionResult<CoachProfileDto>> UpdateCoachProfile(
        int id,
        [FromBody] UpdateCoachProfileRequest request,
        CancellationToken ct)
    {
        return Ok(await _profileService.UpdateCoachProfileAsync(id, request, ct));
    }
}
