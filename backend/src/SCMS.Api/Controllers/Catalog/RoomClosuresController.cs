using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Closures;
using SCMS.Business.Services.Interfaces;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Catalog;

[ApiController]
[Authorize]
[Route("api/room-closures")]
public class RoomClosuresController : ControllerBase
{
    private readonly IRoomClosureService _closureService;

    public RoomClosuresController(IRoomClosureService closureService)
    {
        _closureService = closureService;
    }

    [HttpGet]
    [Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Receptionist + "," + RoleCodes.Coach)]
    public async Task<ActionResult<PagedResult<RoomClosureDto>>> GetList(
        [FromQuery] int? roomId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<RoomClosureDto> result = await _closureService.GetListAsync(
            roomId, fromDate, toDate, page, pageSize, ct);
        return Ok(result);
    }

    [HttpPost("preview-conflicts")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClosureConflictPreviewDto>> PreviewConflicts(
        [FromBody] PreviewRoomClosureConflictsRequest request,
        CancellationToken ct)
    {
        ClosureConflictPreviewDto preview = await _closureService.PreviewConflictsAsync(request, ct);
        return Ok(preview);
    }

    [HttpPost]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<RoomClosureDto>> Create(
        [FromBody] CreateRoomClosureRequest request,
        CancellationToken ct)
    {
        RoomClosureDto created = await _closureService.CreateAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<RoomClosureDto>> Update(
        int id,
        [FromBody] UpdateRoomClosureRequest request,
        CancellationToken ct)
    {
        RoomClosureDto updated = await _closureService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpGet("{id:int}/affected-sessions")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClosureConflictPreviewDto>> GetAffectedSessions(int id, CancellationToken ct)
    {
        ClosureConflictPreviewDto affected = await _closureService.GetAffectedSessionsAsync(id, ct);
        return Ok(affected);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<IActionResult> Cancel(int id, CancellationToken ct)
    {
        await _closureService.CancelAsync(id, ct);
        return NoContent();
    }
}
