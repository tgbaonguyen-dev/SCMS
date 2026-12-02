using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Scheduling.Sessions;

namespace SCMS.Api.Controllers.Scheduling;

[ApiController]
[Route("api/sessions")]
public class SessionsController : ControllerBase
{
    private readonly ISessionService _sessionService;

    public SessionsController(ISessionService sessionService)
    {
        _sessionService = sessionService;
    }

    // TODO: enforce schedule.view_all or MANAGER once Identity/RBAC middleware is merged.
    [HttpGet]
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

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPut("{id:int}/reschedule")]
    public async Task<ActionResult<SessionCalendarItemDto>> Reschedule(
        int id,
        [FromBody] RescheduleSessionRequest request,
        CancellationToken ct)
    {
        SessionCalendarItemDto updated = await _sessionService.RescheduleAsync(id, request, ct);
        return Ok(updated);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/cancel")]
    public async Task<ActionResult<SessionCalendarItemDto>> Cancel(
        int id,
        [FromBody] CancelSessionRequest request,
        CancellationToken ct)
    {
        SessionCalendarItemDto cancelled = await _sessionService.CancelAsync(id, request, ct);
        return Ok(cancelled);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/substitute-coach")]
    public async Task<ActionResult<SessionCalendarItemDto>> SubstituteCoach(
        int id,
        [FromBody] SubstituteCoachRequest request,
        CancellationToken ct)
    {
        SessionCalendarItemDto updated = await _sessionService.SubstituteCoachAsync(id, request, ct);
        return Ok(updated);
    }
}
