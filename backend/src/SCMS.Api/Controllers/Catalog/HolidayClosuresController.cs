using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Catalog.Closures;
using SCMS.Business.Services.Interfaces;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Catalog;

[ApiController]
[Authorize]
[Route("api/holiday-closures")]
public class HolidayClosuresController : ControllerBase
{
    private readonly IHolidayClosureService _holidayService;

    public HolidayClosuresController(IHolidayClosureService holidayService)
    {
        _holidayService = holidayService;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<HolidayClosureDto>>> GetByYear(
        [FromQuery] int? year,
        CancellationToken ct)
    {
        IReadOnlyList<HolidayClosureDto> items = await _holidayService.GetByYearAsync(year, ct);
        return Ok(items);
    }

    [HttpPost("preview-conflicts")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClosureConflictPreviewDto>> PreviewConflicts(
        [FromBody] PreviewHolidayClosureConflictsRequest request,
        CancellationToken ct)
    {
        ClosureConflictPreviewDto preview = await _holidayService.PreviewConflictsAsync(request, ct);
        return Ok(preview);
    }

    [HttpPost]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<HolidayClosureDto>> Create(
        [FromBody] CreateHolidayClosureRequest request,
        CancellationToken ct)
    {
        HolidayClosureDto created = await _holidayService.CreateAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<HolidayClosureDto>> Update(
        int id,
        [FromBody] UpdateHolidayClosureRequest request,
        CancellationToken ct)
    {
        HolidayClosureDto updated = await _holidayService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpGet("{id:int}/affected-sessions")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<ClosureConflictPreviewDto>> GetAffectedSessions(int id, CancellationToken ct)
    {
        ClosureConflictPreviewDto affected = await _holidayService.GetAffectedSessionsAsync(id, ct);
        return Ok(affected);
    }

    [HttpPost("{id:int}/sessions/{sessionId:int}/push-to-end")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<AffectedSessionDto>> PushSessionToEnd(
        int id,
        int sessionId,
        [FromBody] PushHolidaySessionRequest request,
        CancellationToken ct)
    {
        AffectedSessionDto moved = await _holidayService.PushSessionToEndAsync(id, sessionId, request, ct);
        return Ok(moved);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _holidayService.DeleteAsync(id, ct);
        return NoContent();
    }
}
