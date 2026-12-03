using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Courses;

using SCMS.Business.Services.Interfaces;
namespace SCMS.Api.Controllers.Catalog;

[ApiController]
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

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost]
    public async Task<ActionResult<CourseDto>> Create([FromBody] CreateCourseRequest request, CancellationToken ct)
    {
        CourseDto created = await _courseService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPut("{id:int}")]
    public async Task<ActionResult<CourseDto>> Update(int id, [FromBody] UpdateCourseRequest request, CancellationToken ct)
    {
        CourseDto updated = await _courseService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/discontinue")]
    public async Task<ActionResult<CourseDto>> Discontinue(int id, CancellationToken ct)
    {
        CourseDto updated = await _courseService.DiscontinueAsync(id, ct);
        return Ok(updated);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _courseService.DeleteAsync(id, ct);
        return NoContent();
    }
}
