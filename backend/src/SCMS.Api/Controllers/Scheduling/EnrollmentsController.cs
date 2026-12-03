using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Scheduling.Enrollments;

namespace SCMS.Api.Controllers.Scheduling;

[ApiController]
[Route("api/enrollments")]
public class EnrollmentsController : ControllerBase
{
    private readonly IEnrollmentService _enrollmentService;

    public EnrollmentsController(IEnrollmentService enrollmentService)
    {
        _enrollmentService = enrollmentService;
    }

    // TODO: enforce MEMBER or enrollment.create permission once Identity/RBAC middleware is merged.
    [HttpPost]
    public async Task<ActionResult<EnrollmentResultDto>> Enroll(
        [FromBody] CreateEnrollmentRequest request,
        CancellationToken ct)
    {
        EnrollmentResultDto result = await _enrollmentService.EnrollAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, result);
    }

    // TODO: enforce owner or enrollment.cancel permission once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/cancel")]
    public async Task<ActionResult<EnrollmentResultDto>> Cancel(
        int id,
        [FromBody] CancelEnrollmentRequest? request,
        CancellationToken ct)
    {
        EnrollmentResultDto result = await _enrollmentService.CancelAsync(id, request ?? new CancelEnrollmentRequest(), ct);
        return Ok(result);
    }

    // TODO: enforce MEMBER role once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/cancelled-class-choice")]
    public async Task<ActionResult<EnrollmentResultDto>> ChooseCancelledClassOption(
        int id,
        [FromBody] CancelledClassChoiceRequest request,
        CancellationToken ct)
    {
        EnrollmentResultDto result = await _enrollmentService.ChooseCancelledClassOptionAsync(id, request, ct);
        return Ok(result);
    }
}
