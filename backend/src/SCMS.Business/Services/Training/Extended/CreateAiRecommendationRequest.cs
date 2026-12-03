namespace SCMS.Business.Services.Training.Extended;

public class CreateAiRecommendationRequest
{
    public int ClassId { get; set; }
    public string Scope { get; set; } = "CLASS";
    public int? MemberId { get; set; }
    public string? ExtraPrompt { get; set; }
}
