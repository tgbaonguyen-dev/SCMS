using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.MembershipPlans;
namespace SCMS.Api.Controllers.Membership;

[ApiController]
[Route("api/membership-plans")]
public class MembershipPlansController : ControllerBase
{
    private readonly IMembershipPlanService _membershipPlanService;

    public MembershipPlansController(IMembershipPlanService membershipPlanService)
    {
        _membershipPlanService = membershipPlanService;
    }

    // TODO: enforce MANAGER or membership.sell permission once Identity/RBAC middleware is merged.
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

    [HttpGet("{id:int}")]
    public async Task<ActionResult<MembershipPlanDto>> GetById(int id, CancellationToken ct)
    {
        MembershipPlanDto plan = await _membershipPlanService.GetByIdAsync(id, ct);
        return Ok(plan);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost]
    public async Task<ActionResult<MembershipPlanDto>> Create(
        [FromBody] CreateMembershipPlanRequest request,
        CancellationToken ct)
    {
        MembershipPlanDto created = await _membershipPlanService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPut("{id:int}")]
    public async Task<ActionResult<MembershipPlanDto>> Update(
        int id,
        [FromBody] UpdateMembershipPlanRequest request,
        CancellationToken ct)
    {
        MembershipPlanDto updated = await _membershipPlanService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _membershipPlanService.DeleteAsync(id, ct);
        return NoContent();
    }
}
