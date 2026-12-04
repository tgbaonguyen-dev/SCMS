using FluentValidation;
using SCMS.Business.Common.Time;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Training.Extended;

public class SaveBodyMeasurementRequestValidator : AbstractValidator<SaveBodyMeasurementRequest>
{
    public SaveBodyMeasurementRequestValidator()
    {
        RuleFor(x => x.MeasuredOn)
            .Must(date => date <= ScheduleTimeHelper.TodayVietnam())
            .WithMessage("Ngày đo chỉ số không được nằm trong tương lai.")
            .When(x => x.MeasuredOn != default);

        RuleFor(x => x.Method)
            .Must(m => MeasurementMethods.IsValid(m!.Trim().ToUpperInvariant()))
            .WithMessage("Phương pháp đo chỉ nhận SCALE, BODY_COMPOSITION, TAPE hoặc OTHER.")
            .When(x => !string.IsNullOrWhiteSpace(x.Method));

        RuleFor(x => x.WeightKg).InclusiveBetween(20m, 300m).When(x => x.WeightKg.HasValue);
        RuleFor(x => x.HeightCm).InclusiveBetween(100m, 250m).When(x => x.HeightCm.HasValue);
        RuleFor(x => x.BodyFatPct).InclusiveBetween(3m, 70m).When(x => x.BodyFatPct.HasValue);
        RuleFor(x => x.SkeletalMuscleKg).InclusiveBetween(5m, 100m).When(x => x.SkeletalMuscleKg.HasValue);
        RuleFor(x => x.VisceralFatLevel).InclusiveBetween((short)1, (short)30).When(x => x.VisceralFatLevel.HasValue);
        RuleFor(x => x.BmrKcal).InclusiveBetween((short)500, (short)5000).When(x => x.BmrKcal.HasValue);
        RuleFor(x => x.WaistCm).InclusiveBetween(40m, 200m).When(x => x.WaistCm.HasValue);
        RuleFor(x => x.HipCm).InclusiveBetween(50m, 200m).When(x => x.HipCm.HasValue);
        RuleFor(x => x.ChestCm).InclusiveBetween(50m, 200m).When(x => x.ChestCm.HasValue);
        RuleFor(x => x.ArmCm).InclusiveBetween(10m, 80m).When(x => x.ArmCm.HasValue);
        RuleFor(x => x.ThighCm).InclusiveBetween(20m, 120m).When(x => x.ThighCm.HasValue);
        RuleFor(x => x.RestingHr).InclusiveBetween((short)30, (short)220).When(x => x.RestingHr.HasValue);
        RuleFor(x => x.BpSystolic).InclusiveBetween((short)60, (short)260).When(x => x.BpSystolic.HasValue);
        RuleFor(x => x.BpDiastolic).InclusiveBetween((short)30, (short)160).When(x => x.BpDiastolic.HasValue);

        RuleFor(x => x)
            .Must(x => x.BpSystolic.HasValue == x.BpDiastolic.HasValue)
            .WithMessage("Huyết áp tâm thu (bpSystolic) và tâm trương (bpDiastolic) phải nhập thành cặp.");

        RuleFor(x => x)
            .Must(x => x.BpDiastolic!.Value < x.BpSystolic!.Value)
            .WithMessage("Huyết áp tâm trương (bpDiastolic) phải nhỏ hơn huyết áp tâm thu (bpSystolic).")
            .When(x => x.BpSystolic.HasValue && x.BpDiastolic.HasValue);

        RuleFor(x => x)
            .Must(HasAtLeastOneMetric)
            .WithMessage("Phải nhập ít nhất một chỉ số cơ thể.");
    }

    private static bool HasAtLeastOneMetric(SaveBodyMeasurementRequest r)
    {
        return r.WeightKg.HasValue || r.HeightCm.HasValue || r.BodyFatPct.HasValue ||
               r.SkeletalMuscleKg.HasValue || r.VisceralFatLevel.HasValue || r.BmrKcal.HasValue ||
               r.WaistCm.HasValue || r.HipCm.HasValue || r.ChestCm.HasValue || r.ArmCm.HasValue ||
               r.ThighCm.HasValue || r.RestingHr.HasValue || r.BpSystolic.HasValue;
    }
}
