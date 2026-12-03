using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Notifications;

namespace SCMS.Api.Controllers.Notifications;

[ApiController]
[Route("api/notifications")]
public class NotificationsController : ControllerBase
{
    private readonly INotificationService _notificationService;

    public NotificationsController(INotificationService notificationService)
    {
        _notificationService = notificationService;
    }

    // TODO: enforce [Authorize] once Identity/JWT middleware is merged.
    [HttpGet("me")]
    public async Task<ActionResult<NotificationPagedResponse>> GetMyNotifications(
        [FromQuery] bool unreadOnly = false,
        [FromQuery] int? page = null,
        [FromQuery] int? pageSize = null,
        CancellationToken ct = default)
    {
        return Ok(await _notificationService.GetMyNotificationsAsync(unreadOnly, page, pageSize, ct));
    }

    // TODO: enforce [Authorize] once Identity/JWT middleware is merged.
    [HttpPatch("{id:long}/read")]
    public async Task<IActionResult> MarkRead(long id, CancellationToken ct)
    {
        await _notificationService.MarkReadAsync(id, ct);
        return NoContent();
    }

    // TODO: enforce [Authorize] once Identity/JWT middleware is merged.
    [HttpPost("me/read-all")]
    public async Task<IActionResult> MarkAllRead(CancellationToken ct)
    {
        await _notificationService.MarkAllReadAsync(ct);
        return NoContent();
    }
}
