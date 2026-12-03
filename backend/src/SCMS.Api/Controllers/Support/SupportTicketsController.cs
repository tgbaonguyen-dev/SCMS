using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Support;

namespace SCMS.Api.Controllers.Support;

[ApiController]
[Route("api/support-tickets")]
public class SupportTicketsController : ControllerBase
{
    private readonly ISupportTicketService _ticketService;

    public SupportTicketsController(ISupportTicketService ticketService)
    {
        _ticketService = ticketService;
    }

    // TODO: enforce MEMBER (own) or ticket.handle permission once Identity/RBAC middleware is merged.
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

    // TODO: enforce owner or ticket.handle permission once Identity/RBAC middleware is merged.
    [HttpGet("{id:int}")]
    public async Task<ActionResult<SupportTicketDetailDto>> GetById(int id, CancellationToken ct)
    {
        SupportTicketDetailDto ticket = await _ticketService.GetByIdAsync(id, ct);
        return Ok(ticket);
    }

    // TODO: enforce MEMBER / ticket.facility / ticket.handle once Identity/RBAC middleware is merged.
    [HttpPost]
    public async Task<ActionResult<SupportTicketDetailDto>> Create(
        [FromBody] CreateSupportTicketRequest request,
        CancellationToken ct)
    {
        SupportTicketDetailDto created = await _ticketService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    // TODO: enforce owner or ticket.handle once Identity/RBAC middleware is merged.
    [HttpPost("{id:int}/replies")]
    public async Task<ActionResult<SupportTicketReplyDto>> AddReply(
        int id,
        [FromBody] CreateTicketReplyRequest request,
        CancellationToken ct)
    {
        SupportTicketReplyDto reply = await _ticketService.AddReplyAsync(id, request, ct);
        return StatusCode(StatusCodes.Status201Created, reply);
    }

    // TODO: enforce ticket.handle permission once Identity/RBAC middleware is merged.
    [HttpPatch("{id:int}/status")]
    public async Task<ActionResult<SupportTicketDetailDto>> UpdateStatus(
        int id,
        [FromBody] UpdateTicketStatusRequest request,
        CancellationToken ct)
    {
        SupportTicketDetailDto updated = await _ticketService.UpdateStatusAsync(id, request, ct);
        return Ok(updated);
    }
}
