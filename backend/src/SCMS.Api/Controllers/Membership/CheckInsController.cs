using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.CheckIns;

namespace SCMS.Api.Controllers.Membership;

[ApiController]
[Route("api/check-ins")]
public class CheckInsController : ControllerBase
{
    private readonly ICheckInService _checkInService;

    public CheckInsController(ICheckInService checkInService)
    {
        _checkInService = checkInService;
    }

    // TODO: enforce checkin.create permission once Identity/RBAC middleware is merged.
    [HttpPost]
    public async Task<ActionResult<CheckInResultDto>> Create(
        [FromBody] CreateCheckInRequest request,
        CancellationToken ct)
    {
        CheckInResultDto result = await _checkInService.CreateAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, result);
    }

    // TODO: enforce member.view permission once Identity/RBAC middleware is merged.
    [HttpGet]
    public async Task<ActionResult<PagedResult<CheckInListItemDto>>> GetList(
        [FromQuery] int? memberId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<CheckInListItemDto> result = await _checkInService.GetListAsync(
            memberId, fromDate, toDate, page, pageSize, ct);
        return Ok(result);
    }
}
