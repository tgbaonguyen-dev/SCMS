namespace SCMS.Business.Common.AI;

/// <summary>
/// Latest body measurement allowed in AI context (UC50, FR-5.2). Vitals (heart rate, blood pressure) are never included.
/// </summary>
public class AiBodyMetrics
{
    public decimal? WeightKg { get; set; }
    public decimal? HeightCm { get; set; }
    public decimal? Bmi { get; set; }
    public decimal? BodyFatPct { get; set; }
    public decimal? SkeletalMuscleKg { get; set; }
    public decimal? WaistCm { get; set; }
}
