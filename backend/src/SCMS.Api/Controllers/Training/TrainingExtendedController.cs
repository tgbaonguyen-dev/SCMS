using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Training.Extended;

namespace SCMS.Api.Controllers.Training;

[ApiController]
[Route("api")]
public class TrainingExtendedController : ControllerBase
{
    private readonly ITrainingExtendedService _extendedService;

    public TrainingExtendedController(ITrainingExtendedService extendedService)
    {
        _extendedService = extendedService;
    }

    // TODO: enforce message.send / class member / MANAGER once Identity/RBAC merges.
    [HttpGet("classes/{classId:int}/messages")]
    public async Task<ActionResult<PagedResult<CoachMessageDto>>> GetMessages(
        int classId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetClassMessagesAsync(classId, page, pageSize, ct));
    }

    // TODO: enforce message.send once Identity/RBAC merges.
    [HttpPost("classes/{classId:int}/messages")]
    public async Task<ActionResult<CoachMessageDto>> SendMessage(
        int classId,
        [FromBody] SendCoachMessageRequest request,
        CancellationToken ct)
    {
        CoachMessageDto sent = await _extendedService.SendClassMessageAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, sent);
    }

    // TODO: enforce MEMBER role once Identity/RBAC merges.
    [HttpPost("coach-messages/{id:int}/mark-read")]
    public async Task<IActionResult> MarkMessageRead(int id, CancellationToken ct)
    {
        await _extendedService.MarkMessageReadAsync(id, ct);
        return NoContent();
    }

    // TODO: enforce MEMBER role once Identity/RBAC merges.
    [HttpGet("members/me/classes/{classId:int}/training-summary")]
    public async Task<ActionResult<MemberClassTrainingSummaryDto>> GetMyTrainingSummary(
        int classId,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetMyClassTrainingSummaryAsync(classId, ct));
    }

    // TODO: enforce MEMBER role once Identity/RBAC merges.
    [HttpPost("classes/{classId:int}/reviews")]
    public async Task<ActionResult<ClassReviewDto>> CreateReview(
        int classId,
        [FromBody] CreateClassReviewRequest request,
        CancellationToken ct)
    {
        ClassReviewDto created = await _extendedService.CreateReviewAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // TODO: enforce MANAGER role once Identity/RBAC merges.
    [HttpGet("reviews")]
    public async Task<ActionResult<PagedResult<ClassReviewDto>>> GetReviews(
        [FromQuery] int? classId,
        [FromQuery] int? coachId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetReviewsAsync(classId, coachId, page, pageSize, ct));
    }

    // TODO: enforce review.view_own once Identity/RBAC merges.
    [HttpGet("coaches/me/reviews/summary")]
    public async Task<ActionResult<CoachReviewSummaryDto>> GetMyCoachReviewSummary(
        [FromQuery] int? classId,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetMyCoachReviewSummaryAsync(classId, ct));
    }

    // TODO: enforce MEMBER (own) / health.view / MANAGER once Identity/RBAC merges.
    [HttpGet("members/{memberId:int}/body-measurements")]
    public async Task<ActionResult<IReadOnlyList<BodyMeasurementDto>>> GetBodyMeasurements(
        int memberId,
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetBodyMeasurementsAsync(memberId, fromDate, toDate, ct));
    }

    // TODO: enforce MEMBER (own) / health.record once Identity/RBAC merges.
    [HttpPost("members/{memberId:int}/body-measurements")]
    public async Task<ActionResult<BodyMeasurementDto>> CreateBodyMeasurement(
        int memberId,
        [FromBody] SaveBodyMeasurementRequest request,
        CancellationToken ct)
    {
        BodyMeasurementDto created = await _extendedService.CreateBodyMeasurementAsync(memberId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // TODO: enforce recorder (within 24h) once Identity/RBAC merges.
    [HttpPut("body-measurements/{id:int}")]
    public async Task<ActionResult<BodyMeasurementDto>> UpdateBodyMeasurement(
        int id,
        [FromBody] SaveBodyMeasurementRequest request,
        CancellationToken ct)
    {
        return Ok(await _extendedService.UpdateBodyMeasurementAsync(id, request, ct));
    }

    // TODO: enforce recorder (within 24h) once Identity/RBAC merges.
    [HttpDelete("body-measurements/{id:int}")]
    public async Task<IActionResult> DeleteBodyMeasurement(int id, CancellationToken ct)
    {
        await _extendedService.DeleteBodyMeasurementAsync(id, ct);
        return NoContent();
    }
}
