using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Training.Core;
using SCMS.Business.Services.Training.Extended;

namespace SCMS.Api.Controllers.AI;

[ApiController]
[Route("api/ai/recommendations")]
public class AiRecommendationsController : ControllerBase
{
    private readonly ITrainingExtendedService _extendedService;

    public AiRecommendationsController(ITrainingExtendedService extendedService)
    {
        _extendedService = extendedService;
    }

    // TODO: enforce ai.recommend once Identity/RBAC merges.
    [HttpGet("quota")]
    public async Task<ActionResult<AiQuotaDto>> GetQuota(CancellationToken ct)
    {
        return Ok(await _extendedService.GetAiQuotaAsync(ct));
    }

    // TODO: enforce ai.recommend once Identity/RBAC merges.
    [HttpPost]
    [EnableRateLimiting("ai")]
    public async Task<ActionResult<AiRecommendationDto>> Create(
        [FromBody] CreateAiRecommendationRequest request,
        CancellationToken ct)
    {
        AiRecommendationDto created = await _extendedService.CreateAiRecommendationAsync(request, ct);
        return StatusCode(StatusCodes.Status202Accepted, created);
    }

    // TODO: enforce ai.recommend once Identity/RBAC merges.
    [HttpGet]
    public async Task<ActionResult<PagedResult<AiRecommendationDto>>> GetList(
        [FromQuery] int? classId,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        return Ok(await _extendedService.GetAiRecommendationsAsync(classId, page, pageSize, ct));
    }

    // TODO: enforce ai.recommend (owner) once Identity/RBAC merges.
    [HttpGet("{id:int}")]
    public async Task<ActionResult<AiRecommendationDto>> GetById(int id, CancellationToken ct)
    {
        return Ok(await _extendedService.GetAiRecommendationByIdAsync(id, ct));
    }

    // TODO: enforce ai.recommend + plan.manage once Identity/RBAC merges.
    [HttpPost("{id:int}/apply")]
    public async Task<ActionResult<TrainingPlanDto>> Apply(
        int id,
        [FromBody] ApplyAiRecommendationRequest request,
        CancellationToken ct)
    {
        return Ok(await _extendedService.ApplyAiRecommendationAsync(id, request, ct));
    }
}
