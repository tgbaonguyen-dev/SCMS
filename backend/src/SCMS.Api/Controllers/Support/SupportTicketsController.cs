using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Api.Authentication;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Support;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Support;

[ApiController]
[Authorize]
[Route("api/support-tickets")]
public class SupportTicketsController : ControllerBase
{
    private readonly ISupportTicketService _ticketService;

    public SupportTicketsController(ISupportTicketService ticketService)
    {
        _ticketService = ticketService;
    }

    // Dynamic permissions (ticket.handle / ticket.facility) for staff callers are enforced in SupportTicketService.
    [HttpGet]
    public async Task<ActionResult<PagedResult<SupportTicketListItemDto>>> GetList(
        [FromQuery] string? status,
        [FromQuery] string? category,
        [FromQuery] int? memberId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<SupportTicketListItemDto> result = await _ticketService.GetListAsync(
            status, category, memberId, page, pageSize, ct);
        return Ok(result);
    }

    [HttpGet("changes")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<ActionResult<Guid>> GetChanges([FromQuery] Guid? since, CancellationToken ct)
    {
        return Ok(await _ticketService.WaitForChangesAsync(since, ct));
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<SupportTicketDetailDto>> GetById(int id, CancellationToken ct)
    {
        SupportTicketDetailDto ticket = await _ticketService.GetByIdAsync(id, ct);
        return Ok(ticket);
    }

    [HttpPost]
    public async Task<ActionResult<SupportTicketDetailDto>> Create(
        [FromBody] CreateSupportTicketRequest request,
        CancellationToken ct)
    {
        SupportTicketDetailDto created = await _ticketService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPost("{id:int}/replies")]
    public async Task<ActionResult<SupportTicketReplyDto>> AddReply(
        int id,
        [FromBody] CreateTicketReplyRequest request,
        CancellationToken ct)
    {
        SupportTicketReplyDto reply = await _ticketService.AddReplyAsync(id, request, ct);
        return StatusCode(StatusCodes.Status201Created, reply);
    }

    [HttpPatch("{id:int}/status")]
    [Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Receptionist)]
    [RequirePermission("ticket.handle")]
    public async Task<ActionResult<SupportTicketDetailDto>> UpdateStatus(
        int id,
        [FromBody] UpdateTicketStatusRequest request,
        CancellationToken ct)
    {
        SupportTicketDetailDto updated = await _ticketService.UpdateStatusAsync(id, request, ct);
        return Ok(updated);
    }
}
