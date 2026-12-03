using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.MembershipPlans;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Membership;

[ApiController]
[Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Receptionist)]
[Route("api/membership-plans")]
public class MembershipPlansController : ControllerBase
{
    private readonly IMembershipPlanService _membershipPlanService;

    public MembershipPlansController(IMembershipPlanService membershipPlanService)
    {
        _membershipPlanService = membershipPlanService;
    }

    // TODO: tighten to [RequirePermission("membership.sell")] once dynamic RBAC (UC13) merges.
    [HttpGet]
    public async Task<ActionResult<PagedResult<MembershipPlanDto>>> GetList(
        [FromQuery] string? search,
        [FromQuery] bool includeInactive = false,
        [FromQuery] int? page = null,
        [FromQuery] int? pageSize = null,
        CancellationToken ct = default)
    {
        PagedResult<MembershipPlanDto> result = await _membershipPlanService.GetListAsync(
            search, includeInactive, page, pageSize, ct);
        return Ok(result);
    }

    // TODO: tighten to [RequirePermission("membership.sell")] once dynamic RBAC (UC13) merges.
    [HttpGet("{id:int}")]
    public async Task<ActionResult<MembershipPlanDto>> GetById(int id, CancellationToken ct)
    {
        MembershipPlanDto plan = await _membershipPlanService.GetByIdAsync(id, ct);
        return Ok(plan);
    }

    [HttpPost]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<MembershipPlanDto>> Create(
        [FromBody] CreateMembershipPlanRequest request,
        CancellationToken ct)
    {
        MembershipPlanDto created = await _membershipPlanService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<MembershipPlanDto>> Update(
        int id,
        [FromBody] UpdateMembershipPlanRequest request,
        CancellationToken ct)
    {
        MembershipPlanDto updated = await _membershipPlanService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _membershipPlanService.DeleteAsync(id, ct);
        return NoContent();
    }
}
