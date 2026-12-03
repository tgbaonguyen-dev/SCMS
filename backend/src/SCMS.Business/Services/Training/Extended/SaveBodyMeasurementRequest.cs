namespace SCMS.Business.Services.Training.Extended;

public class SaveBodyMeasurementRequest
{
    public DateOnly MeasuredOn { get; set; }
    public string? Method { get; set; }
    public decimal? WeightKg { get; set; }
    public decimal? HeightCm { get; set; }
    public decimal? BodyFatPct { get; set; }
    public decimal? SkeletalMuscleKg { get; set; }
    public short? VisceralFatLevel { get; set; }
    public short? BmrKcal { get; set; }
    public decimal? WaistCm { get; set; }
    public decimal? HipCm { get; set; }
    public decimal? ChestCm { get; set; }
    public decimal? ArmCm { get; set; }
    public decimal? ThighCm { get; set; }
    public short? RestingHr { get; set; }
    public short? BpSystolic { get; set; }
    public short? BpDiastolic { get; set; }
    public string? Note { get; set; }
}
