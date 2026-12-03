using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Training.Core;

public class TrainingPlanVersionDto
{
    public int Id { get; init; }
    public int VersionNo { get; init; }
    public string Title { get; init; } = string.Empty;
    public string Content { get; init; } = string.Empty;
    public DateOnly EffectiveFrom { get; init; }
    public DateOnly EffectiveTo { get; init; }
    public int CreatedBy { get; init; }
    public DateTime CreatedAt { get; init; }

    public static TrainingPlanVersionDto From(TrainingPlanVersion v)
    {
        return new TrainingPlanVersionDto
        {
            Id = v.Id,
            VersionNo = v.VersionNo,
            Title = v.Title,
            Content = v.Content,
            EffectiveFrom = v.EffectiveFrom,
            EffectiveTo = v.EffectiveTo,
            CreatedBy = v.CreatedBy,
            CreatedAt = v.CreatedAt
        };
    }
}
