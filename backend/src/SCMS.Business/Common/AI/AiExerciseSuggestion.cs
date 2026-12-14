namespace SCMS.Business.Common.AI;

/// <summary>
/// One exercise item returned by the AI service for a coach to review.
/// </summary>
public class AiExerciseSuggestion
{
    public string Name { get; set; } = string.Empty;
    public string SetsReps { get; set; } = string.Empty;
    public string Difficulty { get; set; } = "Trung bình";
    public string Notes { get; set; } = string.Empty;
    public string SourceReference { get; set; } = string.Empty;
    public string TargetAudience { get; set; } = string.Empty;
    public string SuitabilityReason { get; set; } = string.Empty;
}
