using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Training.Core;
using SCMS.Business.Services.Training.Extended;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.AI;

[ApiController]
[Authorize(Roles = RoleCodes.Coach + "," + RoleCodes.Manager)]
[Route("api/ai/recommendations")]
public class AiRecommendationsController : ControllerBase
{
    private readonly ITrainingExtendedService _extendedService;

    public AiRecommendationsController(ITrainingExtendedService extendedService)
    {
        _extendedService = extendedService;
    }

    // TODO: tighten Coach callers to [RequirePermission("ai.recommend")] once dynamic RBAC (UC13) merges.
    [HttpGet("quota")]
    public async Task<ActionResult<AiQuotaDto>> GetQuota(CancellationToken ct)
    {
        return Ok(await _extendedService.GetAiQuotaAsync(ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("ai.recommend")] once dynamic RBAC (UC13) merges.
    // FR-4.11: Manager is read-only on training/AI writes.
    [HttpPost]
    [Authorize(Roles = RoleCodes.Coach)]
    [EnableRateLimiting("ai")]
    public async Task<ActionResult<AiRecommendationDto>> Create(
        [FromBody] CreateAiRecommendationRequest request,
        CancellationToken ct)
    {
        AiRecommendationDto created = await _extendedService.CreateAiRecommendationAsync(request, ct);
        return StatusCode(StatusCodes.Status202Accepted, created);
    }

    // TODO: tighten Coach callers to [RequirePermission("ai.recommend")] once dynamic RBAC (UC13) merges.
    [HttpGet]
    public async Task<ActionResult<PagedResult<AiRecommendationDto>>> GetList(
        [FromQuery] int? classId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetAiRecommendationsAsync(classId, page, pageSize, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("ai.recommend")] once dynamic RBAC (UC13) merges.
    [HttpGet("{id:int}")]
    public async Task<ActionResult<AiRecommendationDto>> GetById(int id, CancellationToken ct)
    {
        return Ok(await _extendedService.GetAiRecommendationByIdAsync(id, ct));
    }

    // TODO: tighten Coach callers to [RequirePermission("ai.recommend")] + [RequirePermission("plan.manage")] once dynamic RBAC (UC13) merges.
    // FR-4.11: Manager is read-only on training plans.
    [HttpPost("{id:int}/apply")]
    [Authorize(Roles = RoleCodes.Coach)]
    public async Task<ActionResult<TrainingPlanDto>> Apply(
        int id,
        [FromBody] ApplyAiRecommendationRequest request,
        CancellationToken ct)
    {
        return Ok(await _extendedService.ApplyAiRecommendationAsync(id, request, ct));
    }
}
