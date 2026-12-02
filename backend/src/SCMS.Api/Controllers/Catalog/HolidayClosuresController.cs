using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Catalog.Closures;
using SCMS.Business.Services.Interfaces;

namespace SCMS.Api.Controllers.Catalog;

[ApiController]
[Route("api/holiday-closures")]
public class HolidayClosuresController : ControllerBase
{
    private readonly IHolidayClosureService _holidayClosureService;

    public HolidayClosuresController(IHolidayClosureService holidayClosureService)
    {
        _holidayClosureService = holidayClosureService;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<HolidayClosureDto>>> GetByYear(
        [FromQuery] int? year,
        CancellationToken ct)
    {
        IReadOnlyList<HolidayClosureDto> items = await _holidayClosureService.GetByYearAsync(year, ct);
        return Ok(items);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost("preview-conflicts")]
    public async Task<ActionResult<ClosureConflictPreviewDto>> PreviewConflicts(
        [FromBody] PreviewHolidayClosureConflictsRequest request,
        CancellationToken ct)
    {
        ClosureConflictPreviewDto preview = await _holidayClosureService.PreviewConflictsAsync(request, ct);
        return Ok(preview);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost]
    public async Task<ActionResult<HolidayClosureDto>> Create(
        [FromBody] CreateHolidayClosureRequest request,
        CancellationToken ct)
    {
        HolidayClosureDto created = await _holidayClosureService.CreateAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _holidayClosureService.DeleteAsync(id, ct);
        return NoContent();
    }
}
