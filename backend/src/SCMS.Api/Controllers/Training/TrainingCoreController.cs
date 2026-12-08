using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Api.Authentication;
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

    [HttpGet("sessions/{sessionId:int}/attendances")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    [RequirePermission("attendance.own", "attendance.on_behalf")]
    public async Task<ActionResult<SessionAttendanceResponse>> GetAttendances(int sessionId, CancellationToken ct)
    {
        return Ok(await _trainingService.GetSessionAttendancesAsync(sessionId, ct));
    }

    [HttpPut("sessions/{sessionId:int}/attendances")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    [RequirePermission("attendance.own", "attendance.on_behalf")]
    public async Task<ActionResult<SessionAttendanceResponse>> SaveAttendances(
        int sessionId,
        [FromBody] SaveAttendancesRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.SaveSessionAttendancesAsync(sessionId, request, ct));
    }

    [HttpGet("sessions/{sessionId:int}/results")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Manager)]
    [RequirePermission("attendance.own")]
    public async Task<ActionResult<SessionResultsResponse>> GetResults(int sessionId, CancellationToken ct)
    {
        return Ok(await _trainingService.GetSessionResultsAsync(sessionId, ct));
    }

    [HttpPut("sessions/{sessionId:int}/results")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Manager)]
    [RequirePermission("attendance.own")]
    public async Task<ActionResult<SessionResultsResponse>> SaveResults(
        int sessionId,
        [FromBody] SaveSessionResultsRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.SaveSessionResultsAsync(sessionId, request, ct));
    }

    [HttpGet("classes/{classId:int}/training-plans")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    [RequirePermission("plan.manage", AllowMember = true)]
    public async Task<ActionResult<IReadOnlyList<TrainingPlanDto>>> GetTrainingPlans(
        int classId,
        [FromQuery] int? memberId,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetTrainingPlansAsync(classId, memberId, ct));
    }

    // FR-4.11: only Coach writes training plans; Manager has read-only oversight.
    [HttpPost("classes/{classId:int}/training-plans")]
    [Authorize(Roles = RoleCodes.Coach)]
    [RequirePermission("plan.manage")]
    public async Task<ActionResult<TrainingPlanDto>> CreateTrainingPlan(
        int classId,
        [FromBody] CreateTrainingPlanRequest request,
        CancellationToken ct)
    {
        TrainingPlanDto created = await _trainingService.CreateTrainingPlanAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    // FR-4.11: only Coach updates training plans; Manager has read-only oversight.
    [HttpPut("training-plans/{id:int}")]
    [Authorize(Roles = RoleCodes.Coach)]
    [RequirePermission("plan.manage")]
    public async Task<ActionResult<TrainingPlanDto>> UpdateTrainingPlan(
        int id,
        [FromBody] UpdateTrainingPlanRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.UpdateTrainingPlanAsync(id, request, ct));
    }

    // FR-4.11: only Coach deletes training plans; Manager has read-only oversight.
    [HttpDelete("training-plans/{id:int}")]
    [Authorize(Roles = RoleCodes.Coach)]
    [RequirePermission("plan.manage")]
    public async Task<IActionResult> DeleteTrainingPlan(int id, CancellationToken ct)
    {
        await _trainingService.DeleteTrainingPlanAsync(id, ct);
        return NoContent();
    }

    [HttpGet("training-plans/{id:int}/versions")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    [RequirePermission("plan.manage", AllowMember = true)]
    public async Task<ActionResult<IReadOnlyList<TrainingPlanVersionDto>>> GetTrainingPlanVersions(
        int id,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetTrainingPlanVersionsAsync(id, ct));
    }

    [HttpGet("classes/{classId:int}/progress-notes")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Coach + "," + RoleCodes.Manager)]
    [RequirePermission("progress.note", AllowMember = true)]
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
    [HttpPost("classes/{classId:int}/progress-notes")]
    [Authorize(Roles = RoleCodes.Coach)]
    [RequirePermission("progress.note")]
    public async Task<ActionResult<ProgressNoteDto>> CreateProgressNote(
        int classId,
        [FromBody] CreateProgressNoteRequest request,
        CancellationToken ct)
    {
        ProgressNoteDto created = await _trainingService.CreateProgressNoteAsync(classId, request, ct);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPut("progress-notes/{id:int}")]
    [Authorize(Roles = RoleCodes.Coach)]
    [RequirePermission("progress.note")]
    public async Task<ActionResult<ProgressNoteDto>> UpdateProgressNote(
        int id,
        [FromBody] UpdateProgressNoteRequest request,
        CancellationToken ct)
    {
        return Ok(await _trainingService.UpdateProgressNoteAsync(id, request, ct));
    }

    [HttpDelete("progress-notes/{id:int}")]
    [Authorize(Roles = RoleCodes.Coach)]
    [RequirePermission("progress.note")]
    public async Task<IActionResult> DeleteProgressNote(int id, CancellationToken ct)
    {
        await _trainingService.DeleteProgressNoteAsync(id, ct);
        return NoContent();
    }

    // UC45 step 1: coach opens one member of the class (InjuryNote and PAR-Q+ fields are masked in service per injury.view / health.view).
    [HttpGet("classes/{classId:int}/members/{memberId:int}")]
    [Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Manager)]
    [RequirePermission("progress.note", "health.view", "injury.view")]
    public async Task<ActionResult<ClassMemberProfileDto>> GetClassMemberProfile(
        int classId,
        int memberId,
        CancellationToken ct)
    {
        return Ok(await _trainingService.GetClassMemberProfileAsync(classId, memberId, ct));
    }
}
