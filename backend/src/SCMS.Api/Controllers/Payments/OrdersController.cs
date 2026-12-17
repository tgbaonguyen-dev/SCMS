using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Api.Authentication;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Payments;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Payments;

[ApiController]
[Authorize]
[Route("api/orders")]
public class OrdersController : ControllerBase
{
    private readonly IPaymentService _payments;

    public OrdersController(IPaymentService payments)
    {
        _payments = payments;
    }

    [HttpGet]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<SCMS.Business.Common.Pagination.PagedResult<OrderDto>>> GetList(
        [FromQuery] DateOnly? date, [FromQuery] string? status,
        [FromQuery] string? orderType, [FromQuery] int? memberId, [FromQuery] string? keyword,
        [FromQuery] int? page, [FromQuery] int? pageSize, CancellationToken ct)
        => Ok(await _payments.GetOrdersAsync(date, status, orderType, memberId, keyword, page, pageSize, ct));

    [HttpGet("{id:int}")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<OrderDto>> GetById(int id, CancellationToken ct)
    {
        OrderDto order = await _payments.GetOrderAsync(id, ct);
        return Ok(order);
    }

    [HttpPost("{id:int}/cash")]
    [Authorize(Roles = RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<CashPaymentResultDto>> PayCash(
        int id, [FromBody] CashPaymentRequest request, CancellationToken ct)
    {
        CashPaymentResultDto result = await _payments.PayCashAsync(id, request, ct);
        return Ok(result);
    }

    [HttpPost("{id:int}/cancel")]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Manager)]
    public async Task<IActionResult> CancelMembershipOrder(int id, CancellationToken ct)
    {
        await _payments.CancelMembershipOrderAsync(id, ct);
        return NoContent();
    }

    [HttpPost("{id:int}/qr")]
    [EnableRateLimiting(AuthRegistration.PaymentQrLimit)]
    [Authorize(Roles = RoleCodes.Member + "," + RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<OrderQrDto>> CreateQr(int id, CancellationToken ct)
    {
        OrderQrDto result = await _payments.CreateQrAsync(id, ct);
        return Ok(result);
    }
}
