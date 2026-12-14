using FluentValidation;
using SCMS.Business.Common.Time;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Training.Extended;

public class SaveBodyMeasurementRequestValidator : AbstractValidator<SaveBodyMeasurementRequest>
{
    public SaveBodyMeasurementRequestValidator()
    {
        RuleFor(x => x.MeasuredOn)
            .Must(date => date >= ScheduleTimeHelper.MinSupportedDate && date <= ScheduleTimeHelper.TodayVietnam())
            .WithMessage("Ngày đo chỉ số là bắt buộc, không được ở tương lai và phải nằm trong phạm vi hợp lệ.");

        RuleFor(x => x.Method)
            .Must(m => MeasurementMethods.IsValid(m!.Trim().ToUpperInvariant()))
            .WithMessage("Phương pháp đo không hợp lệ.")
            .When(x => !string.IsNullOrWhiteSpace(x.Method));

        RuleFor(x => x.WeightKg).InclusiveBetween(20m, 300m)
            .WithMessage("Cân nặng phải từ 20 đến 300 kg.")
            .Must(HasAtMostOneDecimal).WithMessage("Cân nặng chỉ được nhập tối đa 1 chữ số thập phân.")
            .When(x => x.WeightKg.HasValue);
        RuleFor(x => x.HeightCm).InclusiveBetween(100m, 250m)
            .WithMessage("Chiều cao phải từ 100 đến 250 cm.")
            .Must(HasAtMostOneDecimal).WithMessage("Chiều cao chỉ được nhập tối đa 1 chữ số thập phân.")
            .When(x => x.HeightCm.HasValue);
        RuleFor(x => x.BodyFatPct).InclusiveBetween(3m, 70m)
            .WithMessage("Tỷ lệ mỡ cơ thể phải từ 3 đến 70%.")
            .Must(HasAtMostOneDecimal).WithMessage("Tỷ lệ mỡ cơ thể chỉ được nhập tối đa 1 chữ số thập phân.")
            .When(x => x.BodyFatPct.HasValue);
        RuleFor(x => x.SkeletalMuscleKg).InclusiveBetween(5m, 100m)
            .WithMessage("Khối lượng cơ xương phải từ 5 đến 100 kg.")
            .Must(HasAtMostOneDecimal).WithMessage("Khối lượng cơ xương chỉ được nhập tối đa 1 chữ số thập phân.")
            .When(x => x.SkeletalMuscleKg.HasValue);
        RuleFor(x => x.VisceralFatLevel).InclusiveBetween((short)1, (short)30)
            .WithMessage("Chỉ số mỡ nội tạng phải từ 1 đến 30.").When(x => x.VisceralFatLevel.HasValue);
        RuleFor(x => x.BmrKcal).InclusiveBetween((short)500, (short)5000)
            .WithMessage("Chỉ số BMR phải từ 500 đến 5.000 kcal.").When(x => x.BmrKcal.HasValue);
        RuleFor(x => x.WaistCm).InclusiveBetween(40m, 200m)
            .WithMessage("Vòng eo phải từ 40 đến 200 cm.")
            .Must(HasAtMostOneDecimal).WithMessage("Vòng eo chỉ được nhập tối đa 1 chữ số thập phân.")
            .When(x => x.WaistCm.HasValue);
        RuleFor(x => x.HipCm).InclusiveBetween(50m, 200m)
            .WithMessage("Vòng hông phải từ 50 đến 200 cm.")
            .Must(HasAtMostOneDecimal).WithMessage("Vòng hông chỉ được nhập tối đa 1 chữ số thập phân.")
            .When(x => x.HipCm.HasValue);
        RuleFor(x => x.ChestCm).InclusiveBetween(50m, 200m)
            .WithMessage("Vòng ngực phải từ 50 đến 200 cm.")
            .Must(HasAtMostOneDecimal).WithMessage("Vòng ngực chỉ được nhập tối đa 1 chữ số thập phân.")
            .When(x => x.ChestCm.HasValue);
        RuleFor(x => x.ArmCm).InclusiveBetween(10m, 80m)
            .WithMessage("Vòng bắp tay phải từ 10 đến 80 cm.")
            .Must(HasAtMostOneDecimal).WithMessage("Vòng bắp tay chỉ được nhập tối đa 1 chữ số thập phân.")
            .When(x => x.ArmCm.HasValue);
        RuleFor(x => x.ThighCm).InclusiveBetween(20m, 120m)
            .WithMessage("Vòng đùi phải từ 20 đến 120 cm.")
            .Must(HasAtMostOneDecimal).WithMessage("Vòng đùi chỉ được nhập tối đa 1 chữ số thập phân.")
            .When(x => x.ThighCm.HasValue);
        RuleFor(x => x.RestingHr).InclusiveBetween((short)30, (short)220)
            .WithMessage("Nhịp tim nghỉ phải từ 30 đến 220 nhịp/phút.").When(x => x.RestingHr.HasValue);
        RuleFor(x => x.BpSystolic).InclusiveBetween((short)60, (short)260)
            .WithMessage("Huyết áp tâm thu phải từ 60 đến 260 mmHg.").When(x => x.BpSystolic.HasValue);
        RuleFor(x => x.BpDiastolic).InclusiveBetween((short)30, (short)160)
            .WithMessage("Huyết áp tâm trương phải từ 30 đến 160 mmHg.").When(x => x.BpDiastolic.HasValue);

        RuleFor(x => x.Note)
            .MaximumLength(500).WithMessage("Ghi chú không được vượt quá 500 ký tự.")
            .When(x => x.Note != null);

        RuleFor(x => x)
            .Must(x => x.BpSystolic.HasValue == x.BpDiastolic.HasValue)
            .WithMessage("Huyết áp tâm thu và tâm trương phải nhập thành cặp.");

        RuleFor(x => x)
            .Must(x => x.BpDiastolic!.Value < x.BpSystolic!.Value)
            .WithMessage("Huyết áp tâm trương phải nhỏ hơn huyết áp tâm thu.")
            .When(x => x.BpSystolic.HasValue && x.BpDiastolic.HasValue);

        RuleFor(x => x)
            .Must(HasAtLeastOneMetric)
            .WithMessage("Phải nhập ít nhất một chỉ số cơ thể.");
    }

    private static bool HasAtMostOneDecimal(decimal? value)
    {
        return !value.HasValue || decimal.Round(value.Value, 1) == value.Value;
    }

    private static bool HasAtLeastOneMetric(SaveBodyMeasurementRequest r)
    {
        return r.WeightKg.HasValue || r.HeightCm.HasValue || r.BodyFatPct.HasValue ||
               r.SkeletalMuscleKg.HasValue || r.VisceralFatLevel.HasValue || r.BmrKcal.HasValue ||
               r.WaistCm.HasValue || r.HipCm.HasValue || r.ChestCm.HasValue || r.ArmCm.HasValue ||
               r.ThighCm.HasValue || r.RestingHr.HasValue || r.BpSystolic.HasValue;
    }
}
