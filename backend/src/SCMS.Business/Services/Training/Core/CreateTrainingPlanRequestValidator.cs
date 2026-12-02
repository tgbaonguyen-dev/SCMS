using FluentValidation;

namespace SCMS.Business.Services.Training.Core;

public class CreateTrainingPlanRequestValidator : AbstractValidator<CreateTrainingPlanRequest>
{
    public CreateTrainingPlanRequestValidator()
    {
        RuleFor(x => x.Scope)
            .NotEmpty()
            .Must(s =>
            {
                string norm = s!.Trim().ToUpperInvariant();
                return norm == "CLASS" || norm == "MEMBER";
            })
            .WithMessage("Phạm vi kế hoạch chỉ nhận CLASS hoặc MEMBER.");

        RuleFor(x => x.MemberId)
            .NotNull().GreaterThan(0)
            .WithMessage("Kế hoạch cá nhân (MEMBER) bắt buộc chọn học viên.")
            .When(x => !string.IsNullOrWhiteSpace(x.Scope) &&
                       x.Scope.Trim().Equals("MEMBER", StringComparison.OrdinalIgnoreCase));

        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("Tiêu đề kế hoạch không được để trống.")
            .MaximumLength(200).WithMessage("Tiêu đề không được vượt quá 200 ký tự.");

        RuleFor(x => x.Content)
            .NotEmpty().WithMessage("Nội dung kế hoạch không được để trống.")
            .MaximumLength(15000).WithMessage("Nội dung không được vượt quá 15.000 ký tự.");
    }
}
