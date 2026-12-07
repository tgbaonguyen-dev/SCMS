using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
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

    [HttpGet("lookup")]
    public async Task<ActionResult<PagedResult<DeskMemberDto>>> Search(string? search, int? page, int? pageSize, CancellationToken ct)
    {
        return Ok(await _members.SearchAsync(search, page, pageSize, ct));
    }

    [HttpPost("register-on-behalf")]
    [Authorize(Roles = "RECEPTIONIST")]
    public async Task<ActionResult<DeskMemberDto>> Register(RegisterDeskMemberRequest request, CancellationToken ct)
    {
        var member = await _members.RegisterAsync(request, ct);
        return StatusCode(StatusCodes.Status201Created, member);
    }
}
