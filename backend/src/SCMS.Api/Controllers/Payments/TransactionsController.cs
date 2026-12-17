using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Payments;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Payments;

[ApiController]
[Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Member)]
[Route("api/transactions")]
public class TransactionsController : ControllerBase
{
    private readonly IPaymentService _payments;

    public TransactionsController(IPaymentService payments)
    {
        _payments = payments;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<TransactionHistoryDto>>> GetHistory(
        [FromQuery] int? memberId, [FromQuery] string? keyword, [FromQuery] string? status,
        [FromQuery] string? method, [FromQuery] DateOnly? fromDate, [FromQuery] DateOnly? toDate,
        [FromQuery] int? page, [FromQuery] int? pageSize,
        [FromQuery] string? sortBy, [FromQuery] string? sortDir, CancellationToken ct)
    {
        return Ok(await _payments.GetTransactionHistoryAsync(memberId, keyword, status, method, fromDate, toDate, page, pageSize, sortBy, sortDir, ct));
    }
}
