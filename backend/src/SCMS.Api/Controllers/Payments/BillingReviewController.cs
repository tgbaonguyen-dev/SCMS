using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Payments;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Payments;

[ApiController]
[Authorize(Roles = RoleCodes.Receptionist + "," + RoleCodes.Manager)]
[Route("api/billing/needs-action")]
public sealed class BillingReviewController : ControllerBase
{
    private readonly IPaymentService _payments;

    public BillingReviewController(IPaymentService payments)
    {
        _payments = payments;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<ReviewItemDto>>> GetList(
        [FromQuery] string? type, [FromQuery] int? page, [FromQuery] int? pageSize, CancellationToken ct)
        => Ok(await _payments.GetReviewItemsAsync(type, page, pageSize, ct));

    [HttpPost("{id:int}/resolve")]
    public async Task<ActionResult<ResolveOrderDto>> Resolve(int id, [FromBody] ResolveOrderRequest request,
        CancellationToken ct)
        => Ok(await _payments.ResolveOrderAsync(id, request, ct));
}
