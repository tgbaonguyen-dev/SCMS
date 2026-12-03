using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.Memberships;

namespace SCMS.Api.Controllers.Membership;

[ApiController]
[Route("api/memberships")]
public class MembershipsController : ControllerBase
{
    private readonly IMembershipService _membershipService;

    public MembershipsController(IMembershipService membershipService)
    {
        _membershipService = membershipService;
    }

    // TODO: enforce MEMBER role once Identity/RBAC middleware is merged.
    [HttpGet("me")]
    public async Task<ActionResult<MemberMembershipsResponse>> GetMyMemberships(CancellationToken ct)
    {
        MemberMembershipsResponse result = await _membershipService.GetMyMembershipsAsync(ct);
        return Ok(result);
    }

    // TODO: enforce MEMBER or membership.sell permission once Identity/RBAC middleware is merged.
    [HttpPost("preview")]
    public async Task<ActionResult<MembershipPreviewDto>> Preview(
        [FromBody] PreviewMembershipRequest request,
        CancellationToken ct)
    {
        MembershipPreviewDto preview = await _membershipService.PreviewAsync(request, ct);
        return Ok(preview);
    }

    // TODO: enforce MEMBER or membership.sell permission once Identity/RBAC middleware is merged.
    [HttpPost("purchase")]
    public async Task<ActionResult<PurchaseMembershipResultDto>> Purchase(
        [FromBody] PurchaseMembershipRequest request,
        CancellationToken ct)
    {
        PurchaseMembershipResultDto result = await _membershipService.PurchaseAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, result);
    }

    // TODO: enforce membership.adjust permission once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/adjust-days")]
    public async Task<ActionResult<MembershipItemDto>> AdjustDays(
        int id,
        [FromBody] AdjustMembershipDaysRequest request,
        CancellationToken ct)
    {
        MembershipItemDto updated = await _membershipService.AdjustDaysAsync(id, request, ct);
        return Ok(updated);
    }
}
