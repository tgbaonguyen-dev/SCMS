using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.MembershipPlans;
namespace SCMS.Api.Controllers.Public;

[ApiController]
[AllowAnonymous]
[Route("api/public/membership-plans")]
public class PublicMembershipPlansController : ControllerBase
{
    private readonly IMembershipPlanService _membershipPlanService;

    public PublicMembershipPlansController(IMembershipPlanService membershipPlanService)
    {
        _membershipPlanService = membershipPlanService;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<PublicMembershipPlanDto>>> GetActivePlans(CancellationToken ct)
    {
        IReadOnlyList<PublicMembershipPlanDto> plans = await _membershipPlanService.GetPublicActiveAsync(ct);
        return Ok(plans);
    }
}
