using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Audit;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Audit;

[ApiController]
[Authorize(Roles = RoleCodes.Manager)]
[Route("api/audit-logs")]
public sealed class AuditLogsController : ControllerBase
{
    private readonly AuditLogService _logs;

    public AuditLogsController(AuditLogService logs)
    {
        _logs = logs;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<AuditLogDto>>> Get([FromQuery] AuditSearchRequest filter, CancellationToken ct)
        => Ok(await _logs.SearchAsync(filter, ct));
}
