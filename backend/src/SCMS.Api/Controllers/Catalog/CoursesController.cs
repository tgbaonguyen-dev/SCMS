using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Courses;
using SCMS.Business.Services.Interfaces;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Catalog;

[ApiController]
[Authorize]
[Route("api/courses")]
public class CoursesController : ControllerBase
{
    private readonly ICourseService _courseService;

    public CoursesController(ICourseService courseService)
    {
        _courseService = courseService;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<CourseDto>>> GetList(
        [FromQuery] string? search,
        [FromQuery] int? sportId,
        [FromQuery] string? status,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<CourseDto> result = await _courseService.GetListAsync(
            search, sportId, status, page, pageSize, ct);
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<CourseDto>> GetById(int id, CancellationToken ct)
    {
        CourseDto course = await _courseService.GetByIdAsync(id, ct);
        return Ok(course);
    }

    [HttpPost]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<CourseDto>> Create([FromBody] CreateCourseRequest request, CancellationToken ct)
    {
        CourseDto created = await _courseService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<CourseDto>> Update(int id, [FromBody] UpdateCourseRequest request, CancellationToken ct)
    {
        CourseDto updated = await _courseService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpPost("{id:int}/discontinue")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<CourseDto>> Discontinue(int id, CancellationToken ct)
    {
        CourseDto updated = await _courseService.DiscontinueAsync(id, ct);
        return Ok(updated);
    }

    [HttpPost("{id:int}/reopen")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<CourseDto>> Reopen(int id, CancellationToken ct)
    {
        CourseDto updated = await _courseService.ReopenAsync(id, ct);
        return Ok(updated);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _courseService.DeleteAsync(id, ct);
        return NoContent();
    }
}
