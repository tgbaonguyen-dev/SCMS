using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Classes;

public class ChangeClassCoachRequestValidator : AbstractValidator<ChangeClassCoachRequest>
{
    public ChangeClassCoachRequestValidator()
    {
        RuleFor(x => x.NewCoachId).GreaterThan(0).WithMessage("Mã huấn luyện viên mới không hợp lệ.");
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do đổi huấn luyện viên.")
            .MaximumLength(1000).WithMessage("Lý do không được vượt quá 1.000 ký tự.");
    }
}
