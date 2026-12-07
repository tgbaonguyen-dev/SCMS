using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Payments;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Payments;

[ApiController]
[Authorize]
[Route("api/invoices")]
public class InvoicesController : ControllerBase
{
    private readonly IPaymentService _payments;

    public InvoicesController(IPaymentService payments)
    {
        _payments = payments;
    }

    [HttpGet]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<PagedResult<InvoiceDto>>> GetList(
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] int? memberId,
        [FromQuery] string? keyword,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<InvoiceDto> result = await _payments.GetInvoicesAsync(
            fromDate, toDate, memberId, keyword, page, pageSize, ct);
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<InvoiceDetailDto>> GetById(int id, CancellationToken ct)
        => Ok(await _payments.GetInvoiceAsync(id, ct));

    [HttpGet("{id:int}/pdf")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<IActionResult> GetPdf(int id, CancellationToken ct)
    {
        byte[] pdf = await _payments.GetInvoicePdfAsync(id, ct);
        return File(pdf, "application/pdf", $"receipt-{id}.pdf");
    }

    [HttpPost("{id:int}/void")]
    [Authorize(Roles = RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<InvoiceDto>> Void(int id, [FromBody] VoidInvoiceRequest request,
        CancellationToken ct)
    {
        InvoiceDto invoice = await _payments.VoidInvoiceAsync(id, request, ct);
        return CreatedAtAction(nameof(GetById), new { id = invoice.Id }, invoice);
    }

    [HttpPost("{id:int}/adjust")]
    [Authorize(Roles = RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<InvoiceDto>> Adjust(int id, [FromBody] AdjustInvoiceRequest request,
        CancellationToken ct)
    {
        InvoiceDto invoice = await _payments.AdjustInvoiceAsync(id, request, ct);
        return CreatedAtAction(nameof(GetById), new { id = invoice.Id }, invoice);
    }
}
