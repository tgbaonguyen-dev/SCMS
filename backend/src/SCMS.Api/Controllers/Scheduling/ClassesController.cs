using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Scheduling;

[ApiController]
[Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Coach + "," + RoleCodes.Receptionist)]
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

    // Dynamic permissions (class.roster_all for Receptionist; injury.view / health.view masking for Coach) are enforced in ClassService.
    [HttpGet("{id:int}")]
    public async Task<ActionResult<ClassDetailDto>> GetById(int id, CancellationToken ct)
    {
        ClassDetailDto detail = await _classService.GetByIdAsync(id, ct);
        return Ok(detail);
    }

    [HttpGet("eligible-rooms")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<IReadOnlyList<EligibleRoomDto>>> GetEligibleRooms(
        [FromQuery] int courseId,
        [FromQuery] short maxStudents = 1,
        CancellationToken ct = default)
    {
        IReadOnlyList<EligibleRoomDto> rooms = await _classService.GetEligibleRoomsAsync(courseId, maxStudents, ct);
        return Ok(rooms);
    }

    [HttpPost("preview-schedule")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<PreviewScheduleResponse>> PreviewSchedule(
        [FromBody] PreviewScheduleRequest request,
        CancellationToken ct)
    {
        PreviewScheduleResponse preview = await _classService.PreviewScheduleAsync(request, ct);
        return Ok(preview);
    }

    [HttpPost]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClassDetailDto>> Create([FromBody] CreateClassRequest request, CancellationToken ct)
    {
        ClassDetailDto created = await _classService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClassDetailDto>> Update(
        int id,
        [FromBody] UpdateClassRequest request,
        CancellationToken ct)
    {
        ClassDetailDto updated = await _classService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpPost("{id:int}/open")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClassDetailDto>> Open(int id, CancellationToken ct)
    {
        ClassDetailDto opened = await _classService.OpenAsync(id, ct);
        return Ok(opened);
    }

    [HttpPost("{id:int}/change-coach")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClassDetailDto>> ChangeCoach(
        int id,
        [FromBody] ChangeClassCoachRequest request,
        CancellationToken ct)
    {
        ClassDetailDto updated = await _classService.ChangeCoachAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpPost("{id:int}/cancel")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClassDetailDto>> Cancel(
        int id,
        [FromBody] CancelClassRequest request,
        CancellationToken ct)
    {
        ClassDetailDto cancelled = await _classService.CancelAsync(id, request, ct);
        return Ok(cancelled);
    }

    [HttpPost("{id:int}/dismiss-low-enrollment")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClassDetailDto>> DismissLowEnrollment(int id, CancellationToken ct)
    {
        ClassDetailDto updated = await _classService.DismissLowEnrollmentAsync(id, ct);
        return Ok(updated);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _classService.DeleteAsync(id, ct);
        return NoContent();
    }
}
