using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Identity;

[ApiController]
[Route("api/staff")]
[Authorize(Roles = RoleCodes.Manager)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class StaffController : ControllerBase
{
    private readonly StaffManagementService _staff;

    public StaffController(StaffManagementService staff)
    {
        _staff = staff;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<StaffDirectoryItemDto>>> Search(
        string? roleCode, string? status, string? search, int? page, int? pageSize, CancellationToken ct)
    {
        return Ok(await _staff.SearchAsync(roleCode, status, search, page, pageSize, ct));
    }

    [HttpPost]
    [ProducesResponseType(StatusCodes.Status201Created)]
    public async Task<ActionResult<StaffTemporaryPasswordResponse>> Create(
        CreateStaffRequest request, CancellationToken ct)
    {
        var result = await _staff.CreateAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, result);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<StaffDirectoryItemDto>> Update(
        int id, UpdateStaffRequest request, CancellationToken ct)
    {
        return Ok(await _staff.UpdateAsync(id, request, ct));
    }

    [HttpPost("{id:int}/lock")]
    public async Task<ActionResult<StaffDirectoryItemDto>> Lock(
        int id, AccountReasonRequest request, CancellationToken ct)
    {
        return Ok(await _staff.LockAsync(id, request, ct));
    }

    [HttpPost("{id:int}/unlock")]
    public async Task<ActionResult<StaffDirectoryItemDto>> Unlock(
        int id, AccountOptionalReasonRequest? request, CancellationToken ct)
    {
        return Ok(await _staff.UnlockAsync(id, request, ct));
    }

    [HttpPost("{id:int}/reset-password")]
    public async Task<ActionResult<StaffTemporaryPasswordResponse>> ResetPassword(
        int id, CancellationToken ct)
    {
        return Ok(await _staff.ResetPasswordAsync(id, ct));
    }
}
