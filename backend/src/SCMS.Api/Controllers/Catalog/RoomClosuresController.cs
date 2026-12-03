using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Closures;
using SCMS.Business.Services.Interfaces;

namespace SCMS.Api.Controllers.Catalog;

[ApiController]
[Route("api/room-closures")]
public class RoomClosuresController : ControllerBase
{
    private readonly IRoomClosureService _roomClosureService;

    public RoomClosuresController(IRoomClosureService roomClosureService)
    {
        _roomClosureService = roomClosureService;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<RoomClosureDto>>> GetList(
        [FromQuery] int? roomId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<RoomClosureDto> result = await _roomClosureService.GetListAsync(
            roomId, fromDate, toDate, page, pageSize, ct);
        return Ok(result);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost("preview-conflicts")]
    public async Task<ActionResult<ClosureConflictPreviewDto>> PreviewConflicts(
        [FromBody] PreviewRoomClosureConflictsRequest request,
        CancellationToken ct)
    {
        ClosureConflictPreviewDto preview = await _roomClosureService.PreviewConflictsAsync(request, ct);
        return Ok(preview);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost]
    public async Task<ActionResult<RoomClosureDto>> Create(
        [FromBody] CreateRoomClosureRequest request,
        CancellationToken ct)
    {
        RoomClosureDto created = await _roomClosureService.CreateAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Cancel(int id, CancellationToken ct)
    {
        await _roomClosureService.CancelAsync(id, ct);
        return NoContent();
    }
}
