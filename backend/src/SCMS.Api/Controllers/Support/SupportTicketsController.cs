using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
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

    // TODO: tighten staff callers to [RequirePermission("ticket.handle")] once dynamic RBAC (UC13) merges.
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

    // TODO: tighten staff callers to [RequirePermission("ticket.handle")] once dynamic RBAC (UC13) merges.
    [HttpGet("{id:int}")]
    public async Task<ActionResult<SupportTicketDetailDto>> GetById(int id, CancellationToken ct)
    {
        SupportTicketDetailDto ticket = await _ticketService.GetByIdAsync(id, ct);
        return Ok(ticket);
    }

    // TODO: tighten Coach/staff callers to ticket.facility / ticket.handle once dynamic RBAC (UC13) merges.
    [HttpPost]
    public async Task<ActionResult<SupportTicketDetailDto>> Create(
        [FromBody] CreateSupportTicketRequest request,
        CancellationToken ct)
    {
        SupportTicketDetailDto created = await _ticketService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    // TODO: tighten staff callers to [RequirePermission("ticket.handle")] once dynamic RBAC (UC13) merges.
    [HttpPost("{id:int}/replies")]
    public async Task<ActionResult<SupportTicketReplyDto>> AddReply(
        int id,
        [FromBody] CreateTicketReplyRequest request,
        CancellationToken ct)
    {
        SupportTicketReplyDto reply = await _ticketService.AddReplyAsync(id, request, ct);
        return StatusCode(StatusCodes.Status201Created, reply);
    }

    // TODO: tighten to [RequirePermission("ticket.handle")] once dynamic RBAC (UC13) merges.
    [HttpPatch("{id:int}/status")]
    [Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Receptionist)]
    public async Task<ActionResult<SupportTicketDetailDto>> UpdateStatus(
        int id,
        [FromBody] UpdateTicketStatusRequest request,
        CancellationToken ct)
    {
        SupportTicketDetailDto updated = await _ticketService.UpdateStatusAsync(id, request, ct);
        return Ok(updated);
    }
}
