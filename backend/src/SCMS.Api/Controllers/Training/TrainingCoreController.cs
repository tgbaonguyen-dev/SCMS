using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Training.Core;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Training;

[ApiController]
[Authorize]
[Route("api")]
public class TrainingCoreController : ControllerBase
{
    private readonly ITrainingCoreService _trainingService;

    public TrainingCoreController(ITrainingCoreService trainingService)
    {
        _trainingService = trainingService;
    }

    // TODO: tighten to attendance.own / attendance.on_behalf once dynamic RBAC (UC13) merges.
    [HttpGet("sessions/{sessionId:int}/attendances")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<SessionAttendanceResponse>> GetAttendances(int sessionId, CancellationToken ct)
    {
        return Ok(await _trainingService.GetSessionAttendancesAsync(sessionId, ct));
    }

    // TODO: tighten to attendance.own / attendance.on_behalf once dynamic RBAC (UC13) merges.
    [HttpPut("sessions/{sessionId:int}/attendances")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<SessionAttendanceResponse>> SaveAttendances(
        int sessionId,
        [FromBody] SaveAttendancesRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.SaveSessionAttendancesAsync(sessionId, request, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("attendance.own")] once dynamic RBAC (UC13) merges.
    [HttpGet("sessions/{sessionId:int}/results")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<SessionResultsResponse>> GetResults(int sessionId, CancellationToken ct)
    {
        return Ok(await _trainingService.GetSessionResultsAsync(sessionId, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("attendance.own")] once dynamic RBAC (UC13) merges.
    [HttpPut("sessions/{sessionId:int}/results")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<SessionResultsResponse>> SaveResults(
        int sessionId,
        [FromBody] SaveSessionResultsRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.SaveSessionResultsAsync(sessionId, request, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("plan.manage")] once dynamic RBAC (UC13) merges.
    [HttpGet("classes/{classId:int}/training-plans")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<IReadOnlyList<TrainingPlanDto>>> GetTrainingPlans(
        int classId,
        [FromQuery] int? memberId,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetTrainingPlansAsync(classId, memberId, ct));
    }

    // FR-4.11: only Coach writes training plans; Manager has read-only oversight.
    // TODO: tighten Coach callers to [RequirePermission("plan.manage")] once dynamic RBAC (UC13) merges.
    [HttpPost("classes/{classId:int}/training-plans")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<ActionResult<TrainingPlanDto>> CreateTrainingPlan(
        int classId,
        [FromBody] CreateTrainingPlanRequest request,
        CancellationToken ct)
    {
        TrainingPlanDto created = await _trainingService.CreateTrainingPlanAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // FR-4.11: only Coach updates training plans; Manager has read-only oversight.
    // TODO: tighten Coach callers to [RequirePermission("plan.manage")] once dynamic RBAC (UC13) merges.
    [HttpPut("training-plans/{id:int}")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<ActionResult<TrainingPlanDto>> UpdateTrainingPlan(
        int id,
        [FromBody] UpdateTrainingPlanRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.UpdateTrainingPlanAsync(id, request, ct));
    }

    // FR-4.11: only Coach deletes training plans; Manager has read-only oversight.
    // TODO: tighten Coach callers to [RequirePermission("plan.manage")] once dynamic RBAC (UC13) merges.
    [HttpDelete("training-plans/{id:int}")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<IActionResult> DeleteTrainingPlan(int id, CancellationToken ct)
    {
        await _trainingService.DeleteTrainingPlanAsync(id, ct);
        return NoContent();
    }

    // TODO: tighten Coach callers to [RequirePermission("plan.manage")] once dynamic RBAC (UC13) merges.
    [HttpGet("training-plans/{id:int}/versions")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<IReadOnlyList<TrainingPlanVersionDto>>> GetTrainingPlanVersions(
        int id,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetTrainingPlanVersionsAsync(id, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("progress.note")] once dynamic RBAC (UC13) merges.
    [HttpGet("classes/{classId:int}/progress-notes")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<PagedResult<ProgressNoteDto>>> GetProgressNotes(
        int classId,
        [FromQuery] int? memberId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetProgressNotesAsync(classId, memberId, page, pageSize, ct));
    }

    // FR-4.11: only Coach creates/edits/deletes progress notes; Manager has read-only oversight.
    // TODO: tighten Coach callers to [RequirePermission("progress.note")] once dynamic RBAC (UC13) merges.
    [HttpPost("classes/{classId:int}/progress-notes")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<ActionResult<ProgressNoteDto>> CreateProgressNote(
        int classId,
        [FromBody] CreateProgressNoteRequest request,
        CancellationToken ct)
    {
        ProgressNoteDto created = await _trainingService.CreateProgressNoteAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // TODO: tighten Coach callers to [RequirePermission("progress.note")] once dynamic RBAC (UC13) merges.
    [HttpPut("progress-notes/{id:int}")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<ActionResult<ProgressNoteDto>> UpdateProgressNote(
        int id,
        [FromBody] UpdateProgressNoteRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.UpdateProgressNoteAsync(id, request, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("progress.note")] once dynamic RBAC (UC13) merges.
    [HttpDelete("progress-notes/{id:int}")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<IActionResult> DeleteProgressNote(int id, CancellationToken ct)
    {
        await _trainingService.DeleteProgressNoteAsync(id, ct);
        return NoContent();
    }

    // UC45 step 1: coach opens one member of the class (basic info, training goal, health warning).
    // TODO: tighten Coach callers to [RequirePermission("progress.note")] once dynamic RBAC (UC13) merges.
    [HttpGet("classes/{classId:int}/members/{memberId:int}")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Manager)]
    public async Task<ActionResult<ClassMemberProfileDto>> GetClassMemberProfile(
        int classId,
        int memberId,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetClassMemberProfileAsync(classId, memberId, ct));
    }
}
