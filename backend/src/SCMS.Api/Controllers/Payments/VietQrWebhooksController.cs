using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Api.Authentication;
using SCMS.Business.Services.Interfaces;

namespace SCMS.Api.Controllers.Payments;

[ApiController]
[Route("api/webhooks/vietqr")]
public sealed class VietQrWebhooksController : ControllerBase
{
    private readonly IPaymentService _payments;

    public VietQrWebhooksController(IPaymentService payments)
    {
        _payments = payments;
    }

    [HttpPost]
    [AllowAnonymous]
    [EnableRateLimiting(AuthRegistration.PaymentWebhookLimit)]
    public async Task<IActionResult> Receive([FromBody] JsonElement payload, CancellationToken ct)
    {
        bool valid = await _payments.HandleWebhookAsync(payload, ct);
        return valid ? Ok(new { success = true }) : BadRequest(new { success = false });
    }
}
