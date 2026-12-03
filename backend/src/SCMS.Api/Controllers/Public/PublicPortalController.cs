using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Public;

namespace SCMS.Api.Controllers.Public;

[ApiController]
[AllowAnonymous]
[Route("api/public")]
public class PublicPortalController : ControllerBase
{
    private readonly IPublicPortalService _publicPortalService;

    public PublicPortalController(IPublicPortalService publicPortalService)
    {
        _publicPortalService = publicPortalService;
    }

    [HttpGet("landing")]
    public async Task<ActionResult<PublicLandingDto>> GetLanding(CancellationToken ct)
    {
        return Ok(await _publicPortalService.GetLandingAsync(ct));
    }

    [HttpGet("classes")]
    public async Task<ActionResult<PagedResult<PublicClassListItemDto>>> GetOpenClasses(
        [FromQuery] int? sportId,
        [FromQuery] int? courseId,
        [FromQuery] string? level,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _publicPortalService.GetOpenClassesAsync(
            sportId, courseId, level, fromDate, toDate, page, pageSize, ct));
    }

    [HttpGet("classes/{id:int}")]
    public async Task<ActionResult<PublicClassDetailDto>> GetClassDetail(int id, CancellationToken ct)
    {
        return Ok(await _publicPortalService.GetClassDetailAsync(id, ct));
    }

    [HttpGet("coaches")]
    public async Task<ActionResult<PagedResult<PublicCoachDto>>> GetCoaches(
        [FromQuery] int? sportId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _publicPortalService.GetCoachesAsync(sportId, page, pageSize, ct));
    }

    [HttpGet("coaches/{id:int}")]
    public async Task<ActionResult<PublicCoachDetailDto>> GetCoachDetail(int id, CancellationToken ct)
    {
        return Ok(await _publicPortalService.GetCoachDetailAsync(id, ct));
    }

    [HttpGet("opening-hours")]
    public async Task<ActionResult<IReadOnlyList<OpeningHourDto>>> GetOpeningHours(CancellationToken ct)
    {
        return Ok(await _publicPortalService.GetOpeningHoursAsync(ct));
    }
}
