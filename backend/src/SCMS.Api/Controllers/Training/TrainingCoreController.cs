using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Training.Core;

namespace SCMS.Api.Controllers.Training;

[ApiController]
[Route("api")]
public class TrainingCoreController : ControllerBase
{
    private readonly ITrainingCoreService _trainingService;

    public TrainingCoreController(ITrainingCoreService trainingService)
    {
        _trainingService = trainingService;
    }

    // TODO: enforce attendance.own / attendance.on_behalf / MANAGER once Identity/RBAC merges.
    [HttpGet("sessions/{sessionId:int}/attendances")]
    public async Task<ActionResult<SessionAttendanceResponse>> GetAttendances(int sessionId, CancellationToken ct)
    {
        return Ok(await _trainingService.GetSessionAttendancesAsync(sessionId, ct));
    }

    // TODO: enforce attendance.own / attendance.on_behalf / MANAGER once Identity/RBAC merges.
    [HttpPut("sessions/{sessionId:int}/attendances")]
    public async Task<ActionResult<SessionAttendanceResponse>> SaveAttendances(
        int sessionId,
        [FromBody] SaveAttendancesRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.SaveSessionAttendancesAsync(sessionId, request, ct));
    }

    // TODO: enforce attendance.own / MANAGER once Identity/RBAC merges.
    [HttpGet("sessions/{sessionId:int}/results")]
    public async Task<ActionResult<SessionResultsResponse>> GetResults(int sessionId, CancellationToken ct)
    {
        return Ok(await _trainingService.GetSessionResultsAsync(sessionId, ct));
    }

    // TODO: enforce attendance.own / MANAGER once Identity/RBAC merges.
    [HttpPut("sessions/{sessionId:int}/results")]
    public async Task<ActionResult<SessionResultsResponse>> SaveResults(
        int sessionId,
        [FromBody] SaveSessionResultsRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.SaveSessionResultsAsync(sessionId, request, ct));
    }

    // TODO: enforce plan.manage / class member / MANAGER once Identity/RBAC merges.
    [HttpGet("classes/{classId:int}/training-plans")]
    public async Task<ActionResult<IReadOnlyList<TrainingPlanDto>>> GetTrainingPlans(
        int classId,
        [FromQuery] int? memberId,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetTrainingPlansAsync(classId, memberId, ct));
    }

    // TODO: enforce plan.manage once Identity/RBAC merges.
    [HttpPost("classes/{classId:int}/training-plans")]
    public async Task<ActionResult<TrainingPlanDto>> CreateTrainingPlan(
        int classId,
        [FromBody] CreateTrainingPlanRequest request,
        CancellationToken ct)
    {
        TrainingPlanDto created = await _trainingService.CreateTrainingPlanAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // TODO: enforce plan.manage once Identity/RBAC merges.
    [HttpPut("training-plans/{id:int}")]
    public async Task<ActionResult<TrainingPlanDto>> UpdateTrainingPlan(
        int id,
        [FromBody] UpdateTrainingPlanRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.UpdateTrainingPlanAsync(id, request, ct));
    }

    // TODO: enforce plan.manage / relevant member / MANAGER once Identity/RBAC merges.
    [HttpGet("training-plans/{id:int}/versions")]
    public async Task<ActionResult<IReadOnlyList<TrainingPlanVersionDto>>> GetTrainingPlanVersions(
        int id,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetTrainingPlanVersionsAsync(id, ct));
    }

    // TODO: enforce progress.note / class member / MANAGER once Identity/RBAC merges.
    [HttpGet("classes/{classId:int}/progress-notes")]
    public async Task<ActionResult<PagedResult<ProgressNoteDto>>> GetProgressNotes(
        int classId,
        [FromQuery] int? memberId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetProgressNotesAsync(classId, memberId, page, pageSize, ct));
    }

    // TODO: enforce progress.note once Identity/RBAC merges.
    [HttpPost("classes/{classId:int}/progress-notes")]
    public async Task<ActionResult<ProgressNoteDto>> CreateProgressNote(
        int classId,
        [FromBody] CreateProgressNoteRequest request,
        CancellationToken ct)
    {
        ProgressNoteDto created = await _trainingService.CreateProgressNoteAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // TODO: enforce progress.note (author) once Identity/RBAC merges.
    [HttpPut("progress-notes/{id:int}")]
    public async Task<ActionResult<ProgressNoteDto>> UpdateProgressNote(
        int id,
        [FromBody] UpdateProgressNoteRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.UpdateProgressNoteAsync(id, request, ct));
    }

    // TODO: enforce progress.note (author) once Identity/RBAC merges.
    [HttpDelete("progress-notes/{id:int}")]
    public async Task<IActionResult> DeleteProgressNote(int id, CancellationToken ct)
    {
        await _trainingService.DeleteProgressNoteAsync(id, ct);
        return NoContent();
    }
}
