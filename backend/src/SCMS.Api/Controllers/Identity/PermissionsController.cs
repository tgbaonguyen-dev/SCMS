using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Identity;

[ApiController]
[Authorize(Roles = RoleCodes.Manager)]
[Route("api/permissions")]
public class PermissionsController : ControllerBase
{
    private readonly RolePermissionService _permissions;

    public PermissionsController(RolePermissionService permissions)
    {
        _permissions = permissions;
    }

    [HttpGet("matrix")]
    public Task<List<PermissionMatrixRow>> GetMatrix(CancellationToken ct)
        => _permissions.GetMatrixAsync(ct);

    [HttpPut("roles/{roleCode}")]
    public Task<RolePermissionResult> Update(string roleCode, UpdateRolePermissionsRequest request, CancellationToken ct)
        => _permissions.UpdateAsync(roleCode, request, ct);

    [HttpPost("roles/{roleCode}/reset-defaults")]
    public Task<RolePermissionResult> Reset(string roleCode, CancellationToken ct)
        => _permissions.ResetAsync(roleCode, ct);
}
