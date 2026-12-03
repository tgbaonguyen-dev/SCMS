using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Training.Core;

public class TrainingPlanDto
{
    public int Id { get; init; }
    public int ClassId { get; init; }
    public string Scope { get; init; } = "CLASS";
    public int? MemberId { get; init; }
    public string? MemberName { get; init; }
    public int CurrentVersionNo { get; init; }
    public string Title { get; init; } = string.Empty;
    public string Content { get; init; } = string.Empty;
    public DateOnly EffectiveDate { get; init; }
    public DateOnly EffectiveTo { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }

    public static TrainingPlanDto From(TrainingPlan plan)
    {
        TrainingPlanVersion? latest = plan.TrainingPlanVersions
            .OrderByDescending(v => v.VersionNo)
            .FirstOrDefault();

        return new TrainingPlanDto
        {
            Id = plan.Id,
            ClassId = plan.ClassId,
            Scope = plan.MemberId.HasValue ? "MEMBER" : "CLASS",
            MemberId = plan.MemberId,
            MemberName = plan.Member?.FullName,
            CurrentVersionNo = latest?.VersionNo ?? 0,
            Title = latest?.Title ?? string.Empty,
            Content = latest?.Content ?? string.Empty,
            EffectiveDate = latest?.EffectiveFrom ?? default,
            EffectiveTo = latest?.EffectiveTo ?? default,
            CreatedAt = plan.CreatedAt,
            UpdatedAt = latest?.CreatedAt ?? plan.CreatedAt
        };
    }
}
