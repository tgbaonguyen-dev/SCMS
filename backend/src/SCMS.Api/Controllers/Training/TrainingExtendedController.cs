using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Training.Extended;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Training;

[ApiController]
[Authorize]
[Route("api")]
public class TrainingExtendedController : ControllerBase
{
    private readonly ITrainingExtendedService _extendedService;

    public TrainingExtendedController(ITrainingExtendedService extendedService)
    {
        _extendedService = extendedService;
    }

    // TODO: tighten Coach callers to [RequirePermission("message.send")] once dynamic RBAC (UC13) merges.
    [HttpGet("classes/{classId:int}/messages")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<PagedResult<CoachMessageDto>>> GetMessages(
        int classId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetClassMessagesAsync(classId, page, pageSize, ct));
    }

    // FR-4.11: only Coach sends class messages; Manager has read-only oversight.
    // TODO: tighten Coach callers to [RequirePermission("message.send")] (+ message.email) once dynamic RBAC (UC13) merges.
    [HttpPost("classes/{classId:int}/messages")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<ActionResult<CoachMessageDto>> SendMessage(
        int classId,
        [FromBody] SendCoachMessageRequest request,
        CancellationToken ct)
    {
        CoachMessageDto sent = await _extendedService.SendClassMessageAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, sent);
    }

    [HttpPost("coach-messages/{id:int}/mark-read")]
    [Authorize(Roles = RoleCodes.Member)]
    public async Task<IActionResult> MarkMessageRead(int id, CancellationToken ct)
    {
        await _extendedService.MarkMessageReadAsync(id, ct);
        return NoContent();
    }

    [HttpGet("members/me/classes/{classId:int}/training-summary")]
    [Authorize(Roles = RoleCodes.Member)]
    public async Task<ActionResult<MemberClassTrainingSummaryDto>> GetMyTrainingSummary(
        int classId,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetMyClassTrainingSummaryAsync(classId, ct));
    }

    [HttpPost("classes/{classId:int}/reviews")]
    [Authorize(Roles = RoleCodes.Member)]
    public async Task<ActionResult<ClassReviewDto>> CreateReview(
        int classId,
        [FromBody] CreateClassReviewRequest request,
        CancellationToken ct)
    {
        ClassReviewDto created = await _extendedService.CreateReviewAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpGet("reviews")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<PagedResult<ClassReviewDto>>> GetReviews(
        [FromQuery] int? classId,
        [FromQuery] int? coachId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetReviewsAsync(classId, coachId, page, pageSize, ct));
    }

    // TODO: tighten to [RequirePermission("review.view_own")] once dynamic RBAC (UC13) merges.
    [HttpGet("coaches/me/reviews/summary")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<ActionResult<CoachReviewSummaryDto>> GetMyCoachReviewSummary(
        [FromQuery] int? classId,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetMyCoachReviewSummaryAsync(classId, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("health.view")] once dynamic RBAC (UC13) merges.
    [HttpGet("members/{memberId:int}/body-measurements")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<IReadOnlyList<BodyMeasurementDto>>> GetBodyMeasurements(
        int memberId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetBodyMeasurementsAsync(memberId, fromDate, toDate, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("health.record")] once dynamic RBAC (UC13) merges.
    [HttpPost("members/{memberId:int}/body-measurements")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<BodyMeasurementDto>> CreateBodyMeasurement(
        int memberId,
        [FromBody] SaveBodyMeasurementRequest request,
        CancellationToken ct)
    {
        BodyMeasurementDto created = await _extendedService.CreateBodyMeasurementAsync(memberId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // TODO: tighten Coach callers to [RequirePermission("health.record")] once dynamic RBAC (UC13) merges.
    [HttpPut("body-measurements/{id:int}")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<BodyMeasurementDto>> UpdateBodyMeasurement(
        int id,
        [FromBody] SaveBodyMeasurementRequest request,
        CancellationToken ct)
    {
        return Ok(await _extendedService.UpdateBodyMeasurementAsync(id, request, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("health.record")] once dynamic RBAC (UC13) merges.
    [HttpDelete("body-measurements/{id:int}")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<IActionResult> DeleteBodyMeasurement(int id, CancellationToken ct)
    {
        await _extendedService.DeleteBodyMeasurementAsync(id, ct);
        return NoContent();
    }
}
