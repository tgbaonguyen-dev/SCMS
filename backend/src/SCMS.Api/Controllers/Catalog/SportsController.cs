using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Sports;
using SCMS.Business.Services.Interfaces;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Catalog;

[ApiController]
[Authorize]
[Route("api/sports")]
public class SportsController : ControllerBase
{
    private readonly ISportService _sportService;

    public SportsController(ISportService sportService)
    {
        _sportService = sportService;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<SportDto>>> GetList(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<SportDto> result = await _sportService.GetListAsync(search, status, page, pageSize, ct);
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<SportDto>> GetById(int id, CancellationToken ct)
    {
        SportDto sport = await _sportService.GetByIdAsync(id, ct);
        return Ok(sport);
    }

    [HttpPost]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<SportDto>> Create([FromBody] CreateSportRequest request, CancellationToken ct)
    {
        SportDto created = await _sportService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<SportDto>> Update(int id, [FromBody] UpdateSportRequest request, CancellationToken ct)
    {
        SportDto updated = await _sportService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _sportService.DeleteAsync(id, ct);
        return NoContent();
    }
}
