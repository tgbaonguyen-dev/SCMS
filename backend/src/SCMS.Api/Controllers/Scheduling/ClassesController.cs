using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Scheduling.Classes;

namespace SCMS.Api.Controllers.Scheduling;

[ApiController]
[Route("api/classes")]
public class ClassesController : ControllerBase
{
    private readonly IClassService _classService;

    public ClassesController(IClassService classService)
    {
        _classService = classService;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<ClassListItemDto>>> GetList(
        [FromQuery] int? sportId,
        [FromQuery] int? courseId,
        [FromQuery] int? coachId,
        [FromQuery] string? status,
        [FromQuery] string? search,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<ClassListItemDto> result = await _classService.GetListAsync(
            sportId, courseId, coachId, status, search, page, pageSize, ct);
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ClassDetailDto>> GetById(int id, CancellationToken ct)
    {
        ClassDetailDto detail = await _classService.GetByIdAsync(id, ct);
        return Ok(detail);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpGet("eligible-rooms")]
    public async Task<ActionResult<IReadOnlyList<EligibleRoomDto>>> GetEligibleRooms(
        [FromQuery] int courseId,
        [FromQuery] short maxStudents = 1,
        CancellationToken ct = default)
    {
        IReadOnlyList<EligibleRoomDto> rooms = await _classService.GetEligibleRoomsAsync(courseId, maxStudents, ct);
        return Ok(rooms);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost("preview-schedule")]
    public async Task<ActionResult<PreviewScheduleResponse>> PreviewSchedule(
        [FromBody] PreviewScheduleRequest request,
        CancellationToken ct)
    {
        PreviewScheduleResponse preview = await _classService.PreviewScheduleAsync(request, ct);
        return Ok(preview);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost]
    public async Task<ActionResult<ClassDetailDto>> Create([FromBody] CreateClassRequest request, CancellationToken ct)
    {
        ClassDetailDto created = await _classService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPut("{id:int}")]
    public async Task<ActionResult<ClassDetailDto>> Update(
        int id,
        [FromBody] UpdateClassRequest request,
        CancellationToken ct)
    {
        ClassDetailDto updated = await _classService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/open")]
    public async Task<ActionResult<ClassDetailDto>> Open(int id, CancellationToken ct)
    {
        ClassDetailDto opened = await _classService.OpenAsync(id, ct);
        return Ok(opened);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/change-coach")]
    public async Task<ActionResult<ClassDetailDto>> ChangeCoach(
        int id,
        [FromBody] ChangeClassCoachRequest request,
        CancellationToken ct)
    {
        ClassDetailDto updated = await _classService.ChangeCoachAsync(id, request, ct);
        return Ok(updated);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/cancel")]
    public async Task<ActionResult<ClassDetailDto>> Cancel(
        int id,
        [FromBody] CancelClassRequest request,
        CancellationToken ct)
    {
        ClassDetailDto cancelled = await _classService.CancelAsync(id, request, ct);
        return Ok(cancelled);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _classService.DeleteAsync(id, ct);
        return NoContent();
    }
}
