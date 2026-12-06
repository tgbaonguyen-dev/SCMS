using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.Memberships;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Membership;

[ApiController]
[Authorize]
[Route("api/memberships")]
public class MembershipsController : ControllerBase
{
    private readonly IMembershipService _membershipService;

    public MembershipsController(IMembershipService membershipService)
    {
        _membershipService = membershipService;
    }

    [HttpGet("me")]
    [Authorize(Roles = RoleCodes.Member)]
    public async Task<ActionResult<MemberMembershipsResponse>> GetMyMemberships(CancellationToken ct)
    {
        MemberMembershipsResponse result = await _membershipService.GetMyMembershipsAsync(ct);
        return Ok(result);
    }

    // TODO: tighten non-member callers to [RequirePermission("membership.sell")] once dynamic RBAC (UC13) merges.
    [HttpPost("preview")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<MembershipPreviewDto>> Preview(
        [FromBody] PreviewMembershipRequest request,
        CancellationToken ct)
    {
        MembershipPreviewDto preview = await _membershipService.PreviewAsync(request, ct);
        return Ok(preview);
    }

    // TODO: tighten non-member callers to [RequirePermission("membership.sell")] once dynamic RBAC (UC13) merges.
    [HttpPost("purchase")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<PurchaseMembershipResultDto>> Purchase(
        [FromBody] PurchaseMembershipRequest request,
        CancellationToken ct)
    {
        PurchaseMembershipResultDto result = await _membershipService.PurchaseAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, result);
    }

    // TODO: tighten to [RequirePermission("membership.adjust")] once dynamic RBAC (UC13) merges.
    // SRS defaults membership.adjust OFF for Receptionist, so keep Manager-only until dynamic RBAC is active.
    [HttpPost("{id:int}/adjust-days")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<MembershipItemDto>> AdjustDays(
        int id,
        [FromBody] AdjustMembershipDaysRequest request,
        CancellationToken ct)
    {
        MembershipItemDto updated = await _membershipService.AdjustDaysAsync(id, request, ct);
        return Ok(updated);
    }
}
