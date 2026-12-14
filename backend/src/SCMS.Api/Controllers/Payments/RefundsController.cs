using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Payments;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Payments;

[ApiController]
[Authorize(Roles = RoleCodes.Receptionist + "," + RoleCodes.Manager)]
[Route("api/refunds")]
public sealed class RefundsController : ControllerBase
{
    private readonly IPaymentService _payments;

    public RefundsController(IPaymentService payments)
    {
        _payments = payments;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<RefundHistoryItemDto>>> GetAll(
        [FromQuery] DateOnly? fromDate,
        [FromQuery] DateOnly? toDate,
        [FromQuery] string? sourceType,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _payments.GetRefundsAsync(fromDate, toDate, sourceType, page, pageSize, ct));
    }

    [HttpPost]
    public async Task<ActionResult<RefundDto>> Create([FromBody] RefundRequest request,
        CancellationToken ct)
    {
        RefundDto refund = await _payments.RecordRefundAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, refund);
    }
}
