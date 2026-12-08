using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Training.Extended;

public class BodyMeasurementDto
{
    public int Id { get; init; }
    public int MemberId { get; init; }
    public DateOnly MeasuredOn { get; init; }
    public string? Method { get; init; }
    public decimal? WeightKg { get; init; }
    public decimal? HeightCm { get; init; }
    public decimal? Bmi { get; init; }
    public decimal? BodyFatPct { get; init; }
    public decimal? SkeletalMuscleKg { get; init; }
    public short? VisceralFatLevel { get; init; }
    public short? BmrKcal { get; init; }
    public decimal? WaistCm { get; init; }
    public decimal? HipCm { get; init; }
    public decimal? WaistHipRatio { get; init; }
    public decimal? ChestCm { get; init; }
    public decimal? ArmCm { get; init; }
    public decimal? ThighCm { get; init; }
    public short? RestingHr { get; init; }
    public short? BpSystolic { get; init; }
    public short? BpDiastolic { get; init; }
    public string? Note { get; init; }
    public int RecordedBy { get; init; }
    public bool CanEdit { get; init; }
    public DateTime CreatedAt { get; init; }

    public static BodyMeasurementDto From(BodyMeasurement b, int currentUserId, DateTime utcNow)
    {
        return new BodyMeasurementDto
        {
            Id = b.Id,
            MemberId = b.MemberId,
            MeasuredOn = b.MeasuredOn,
            Method = b.Method,
            WeightKg = b.WeightKg,
            HeightCm = b.HeightCm,
            Bmi = b.Bmi,
            BodyFatPct = b.BodyFatPct,
            SkeletalMuscleKg = b.SkeletalMuscleKg,
            VisceralFatLevel = b.VisceralFatLevel,
            BmrKcal = b.BmrKcal,
            WaistCm = b.WaistCm,
            HipCm = b.HipCm,
            WaistHipRatio = b.WaistHipRatio,
            ChestCm = b.ChestCm,
            ArmCm = b.ArmCm,
            ThighCm = b.ThighCm,
            RestingHr = b.RestingHr,
            BpSystolic = b.BpSystolic,
            BpDiastolic = b.BpDiastolic,
            Note = b.Note,
            RecordedBy = b.RecordedBy,
            CanEdit = b.RecordedBy == currentUserId && utcNow <= b.CreatedAt.AddHours(24),
            CreatedAt = b.CreatedAt
        };
    }
}
