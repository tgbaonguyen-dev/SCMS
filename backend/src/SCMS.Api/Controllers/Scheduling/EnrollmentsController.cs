using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Scheduling.Enrollments;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Scheduling;

[ApiController]
[Authorize]
[Route("api/enrollments")]
public class EnrollmentsController : ControllerBase
{
    private readonly IEnrollmentService _enrollmentService;

    public EnrollmentsController(IEnrollmentService enrollmentService)
    {
        _enrollmentService = enrollmentService;
    }

    // TODO: tighten non-member callers to [RequirePermission("enrollment.create")] once dynamic RBAC (UC13) merges.
    [HttpPost]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<EnrollmentResultDto>> Enroll(
        [FromBody] CreateEnrollmentRequest request,
        CancellationToken ct)
    {
        EnrollmentResultDto result = await _enrollmentService.EnrollAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, result);
    }

    // TODO: tighten non-member callers to [RequirePermission("enrollment.cancel")] once dynamic RBAC (UC13) merges.
    [HttpPost("{id:int}/cancel")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<EnrollmentResultDto>> Cancel(
        int id,
        [FromBody] CancelEnrollmentRequest? request,
        CancellationToken ct)
    {
        EnrollmentResultDto result = await _enrollmentService.CancelAsync(id, request ?? new CancelEnrollmentRequest(), ct);
        return Ok(result);
    }

    [HttpPost("{id:int}/cancelled-class-choice")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Manager + "," + RoleCodes.Receptionist)]
    public async Task<ActionResult<EnrollmentResultDto>> ChooseCancelledClassOption(
        int id,
        [FromBody] CancelledClassChoiceRequest request,
        CancellationToken ct)
    {
        EnrollmentResultDto result = await _enrollmentService.ChooseCancelledClassOptionAsync(id, request, ct);
        return Ok(result);
    }
}
