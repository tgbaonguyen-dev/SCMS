using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Api.Authentication;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Identity;

namespace SCMS.Api.Controllers.Identity;

[ApiController]
[Route("api/members")]
[Authorize(Roles = "MANAGER,RECEPTIONIST")]
public sealed class DeskMembersController : ControllerBase
{
    private readonly DeskMemberService _members;

    public DeskMembersController(DeskMemberService members)
    {
        _members = members;
    }

    [HttpGet]
    [ReceptionPermission("member.view")]
    public async Task<ActionResult<PagedResult<DeskMemberDto>>> Search(string? search,
        string? membershipStatus, int? classId, string? status, int? page, int? pageSize, CancellationToken ct)
    {
        return Ok(await _members.SearchAsync(search, membershipStatus, classId, status, page, pageSize, ct));
    }

    [HttpPost("register-on-behalf")]
    [ReceptionPermission("member.register")]
    public async Task<ActionResult<DeskMemberDto>> Register(RegisterDeskMemberRequest request, CancellationToken ct)
    {
        var member = await _members.RegisterAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, member);
    }
}
