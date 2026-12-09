using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Audit;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Audit;

[ApiController]
[Authorize(Roles = RoleCodes.Manager)]
[Route("api/system-settings")]
public sealed class SystemSettingsController : ControllerBase
{
    private readonly SystemSettingsService _settings;

    public SystemSettingsController(SystemSettingsService settings)
    {
        _settings = settings;
    }

    [HttpPut]
    public async Task<ActionResult<List<SystemSettingDto>>> Update(UpdateSettingsRequest request, CancellationToken ct)
        => Ok(await _settings.UpdateAsync(request, ct));

    [HttpGet]
    public async Task<ActionResult<List<SystemSettingDto>>> Get(CancellationToken ct)
        => Ok(await _settings.ListAsync(ct));
}
