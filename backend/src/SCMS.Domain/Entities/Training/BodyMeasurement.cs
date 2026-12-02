using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class BodyMeasurement
{
    public int Id { get; set; }

    public int MemberId { get; set; }

    public DateOnly MeasuredOn { get; set; }

    public string? Method { get; set; }

    public decimal? WeightKg { get; set; }

    public decimal? HeightCm { get; set; }

    public decimal? Bmi { get; set; }

    public decimal? BodyFatPct { get; set; }

    public decimal? SkeletalMuscleKg { get; set; }

    public short? VisceralFatLevel { get; set; }

    public short? BmrKcal { get; set; }

    public decimal? WaistCm { get; set; }

    public decimal? HipCm { get; set; }

    public decimal? WaistHipRatio { get; set; }

    public decimal? ChestCm { get; set; }

    public decimal? ArmCm { get; set; }

    public decimal? ThighCm { get; set; }

    public short? RestingHr { get; set; }

    public short? BpSystolic { get; set; }

    public short? BpDiastolic { get; set; }

    public string? Note { get; set; }

    public int RecordedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? UpdatedAt { get; set; }

    public DateTime? DeletedAt { get; set; }

    public virtual User Member { get; set; } = null!;

    public virtual User RecordedByNavigation { get; set; } = null!;
}
