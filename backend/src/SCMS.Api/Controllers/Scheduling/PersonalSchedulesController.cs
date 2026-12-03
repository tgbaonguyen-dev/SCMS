using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Scheduling.Enrollments;
using SCMS.Business.Services.Scheduling.Sessions;

namespace SCMS.Api.Controllers.Scheduling;

[ApiController]
[Route("api")]
public class PersonalSchedulesController : ControllerBase
{
    private readonly IEnrollmentService _enrollmentService;

    public PersonalSchedulesController(IEnrollmentService enrollmentService)
    {
        _enrollmentService = enrollmentService;
    }

    // TODO: enforce MEMBER role once Identity/RBAC middleware is merged.
    [HttpGet("members/me/dashboard")]
    public async Task<ActionResult<MemberDashboardDto>> GetMemberDashboard(CancellationToken ct)
    {
        MemberDashboardDto dashboard = await _enrollmentService.GetMyDashboardAsync(ct);
        return Ok(dashboard);
    }

    // TODO: enforce MEMBER role once Identity/RBAC middleware is merged.
    [HttpGet("members/me/schedule")]
    public async Task<ActionResult<MemberScheduleResponse>> GetMemberSchedule(
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        CancellationToken ct)
    {
        MemberScheduleResponse schedule = await _enrollmentService.GetMyScheduleAsync(fromDate, toDate, ct);
        return Ok(schedule);
    }

    // TODO: enforce COACH role once Identity/RBAC middleware is merged.
    [HttpGet("coaches/me/schedule")]
    public async Task<ActionResult<IReadOnlyList<SessionCalendarItemDto>>> GetCoachSchedule(
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        CancellationToken ct)
    {
        IReadOnlyList<SessionCalendarItemDto> schedule = await _enrollmentService.GetMyCoachScheduleAsync(
            fromDate, toDate, ct);
        return Ok(schedule);
    }
}
