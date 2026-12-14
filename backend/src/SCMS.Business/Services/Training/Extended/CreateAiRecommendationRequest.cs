namespace SCMS.Business.Services.Training.Extended;

public class CreateAiRecommendationRequest
{
    public int ClassId { get; set; }
    public string Scope { get; set; } = "CLASS";
    public int? MemberId { get; set; }
    public string? ExtraPrompt { get; set; }
    public string? TargetLevel { get; set; }
    public string? AgeGroup { get; set; }
    public string? TimeSlot { get; set; }
    public string? SessionFocus { get; set; }
    public int? ExerciseCount { get; set; }
}
