using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Scheduling.Enrollments;
using SCMS.Business.Services.Scheduling.Sessions;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Scheduling;

[ApiController]
[Authorize]
[Route("api")]
public class PersonalSchedulesController : ControllerBase
{
    private readonly IEnrollmentService _enrollmentService;

    public PersonalSchedulesController(IEnrollmentService enrollmentService)
    {
        _enrollmentService = enrollmentService;
    }

    [HttpGet("members/me/dashboard")]
    [Authorize(Roles = RoleCodes.Member)]
    public async Task<ActionResult<MemberDashboardDto>> GetMemberDashboard(CancellationToken ct)
    {
        MemberDashboardDto dashboard = await _enrollmentService.GetMyDashboardAsync(ct);
        return Ok(dashboard);
    }

    [HttpGet("members/me/schedule")]
    [Authorize(Roles = RoleCodes.Member)]
    public async Task<ActionResult<MemberScheduleResponse>> GetMemberSchedule(
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        CancellationToken ct)
    {
        MemberScheduleResponse schedule = await _enrollmentService.GetMyScheduleAsync(fromDate, toDate, ct);
        return Ok(schedule);
    }

    [HttpGet("coaches/me/schedule")]
    [Authorize(Roles = RoleCodes.Coach)]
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
