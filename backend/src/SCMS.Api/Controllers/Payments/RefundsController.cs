using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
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

    [HttpPost]
    public async Task<ActionResult<RefundDto>> Create([FromBody] RefundRequest request,
        CancellationToken ct)
    {
        RefundDto refund = await _payments.RecordRefundAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, refund);
    }
}
