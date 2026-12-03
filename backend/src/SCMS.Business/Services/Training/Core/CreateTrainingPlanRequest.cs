namespace SCMS.Business.Services.Training.Core;

public class CreateTrainingPlanRequest
{
    public string Scope { get; set; } = "CLASS";
    public int? MemberId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public DateOnly EffectiveDate { get; set; }
    public DateOnly? EffectiveTo { get; set; }
}
