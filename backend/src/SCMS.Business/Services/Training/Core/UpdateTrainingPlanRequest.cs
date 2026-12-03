namespace SCMS.Business.Services.Training.Core;

public class UpdateTrainingPlanRequest
{
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public DateOnly EffectiveDate { get; set; }
    public DateOnly? EffectiveTo { get; set; }
    public string? ChangeNote { get; set; }
}
