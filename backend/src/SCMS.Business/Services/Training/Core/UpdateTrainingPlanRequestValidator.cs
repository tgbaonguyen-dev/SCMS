using FluentValidation;

namespace SCMS.Business.Services.Training.Core;

// UC44 data: title 1-150, content up to 10,000, effective-to not before effective-from.
public class UpdateTrainingPlanRequestValidator : AbstractValidator<UpdateTrainingPlanRequest>
{
    public UpdateTrainingPlanRequestValidator()
    {
        RuleFor(x => x.Title)
            .Must(t => !string.IsNullOrWhiteSpace(t)).WithMessage("Tiêu đề kế hoạch không được để trống.")
            .MaximumLength(150).WithMessage("Tiêu đề không được vượt quá 150 ký tự.");

        RuleFor(x => x.Content)
            .Must(c => !string.IsNullOrWhiteSpace(c)).WithMessage("Nội dung kế hoạch không được để trống.")
            .MaximumLength(10000).WithMessage("Nội dung không được vượt quá 10.000 ký tự.");

        RuleFor(x => x.EffectiveDate)
            .NotEqual(default(DateOnly)).WithMessage("Vui lòng chọn ngày bắt đầu hiệu lực.");

        RuleFor(x => x.EffectiveTo)
            .GreaterThanOrEqualTo(x => x.EffectiveDate)
            .WithMessage("Ngày kết thúc hiệu lực phải lớn hơn hoặc bằng ngày bắt đầu.")
            .When(x => x.EffectiveTo.HasValue);
    }
}
