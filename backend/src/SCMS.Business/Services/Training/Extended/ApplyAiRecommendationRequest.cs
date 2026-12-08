using SCMS.Business.Common.AI;

namespace SCMS.Business.Services.Training.Extended;

public class ApplyAiRecommendationRequest
{
    public List<AiExerciseSuggestion> SelectedExercises { get; set; } = [];
    public int? TargetPlanId { get; set; }
    public string Title { get; set; } = string.Empty;
    public DateOnly EffectiveDate { get; set; }
    public DateOnly? EffectiveTo { get; set; }
}
