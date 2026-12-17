using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Api.Authentication;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Scheduling.Sessions;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Scheduling;

[ApiController]
[Authorize]
[Route("api/sessions")]
public class SessionsController : ControllerBase
{
    private readonly ISessionService _sessionService;

    public SessionsController(ISessionService sessionService)
    {
        _sessionService = sessionService;
    }

    [HttpPost]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<SessionCalendarItemDto>> Create(
        [FromBody] CreateSessionRequest request, CancellationToken ct)
    {
        return Ok(await _sessionService.CreateAsync(request, ct));
    }

    [HttpGet("shared-classes")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<List<int>>> GetSharedClasses([FromQuery] int classId, CancellationToken ct)
    {
        if (classId <= 0)
        {
            return BadRequest("Cần mã lớp hợp lệ để đối chiếu lịch học viên.");
        }
        return Ok(await _sessionService.GetSharedClassIdsAsync(classId, ct));
    }

    [HttpGet]
    [Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Coach + "," + RoleCodes.Receptionist)]
    public async Task<ActionResult<IReadOnlyList<SessionCalendarItemDto>>> GetCalendar(
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] int? roomId,
        [FromQuery] int? coachId,
        [FromQuery] int? classId,
        CancellationToken ct)
    {
        IReadOnlyList<SessionCalendarItemDto> sessions = await _sessionService.GetCalendarAsync(
            fromDate, toDate, roomId, coachId, classId, ct);
        return Ok(sessions);
    }

    [HttpPut("{id:int}/reschedule")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<SessionCalendarItemDto>> Reschedule(
        int id,
        [FromBody] RescheduleSessionRequest request,
        CancellationToken ct)
    {
        SessionCalendarItemDto updated = await _sessionService.RescheduleAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpPost("{id:int}/cancel")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<SessionCalendarItemDto>> Cancel(
        int id,
        [FromBody] CancelSessionRequest request,
        CancellationToken ct)
    {
        SessionCalendarItemDto cancelled = await _sessionService.CancelAsync(id, request, ct);
        return Ok(cancelled);
    }

    [HttpPost("{id:int}/substitute-coach")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<SessionCalendarItemDto>> SubstituteCoach(
        int id,
        [FromBody] SubstituteCoachRequest request,
        CancellationToken ct)
    {
        SessionCalendarItemDto updated = await _sessionService.SubstituteCoachAsync(id, request, ct);
        return Ok(updated);
    }
}
