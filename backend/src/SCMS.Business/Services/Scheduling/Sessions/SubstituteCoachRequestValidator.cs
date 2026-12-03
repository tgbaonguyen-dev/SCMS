using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Sessions;

public class SubstituteCoachRequestValidator : AbstractValidator<SubstituteCoachRequest>
{
    public SubstituteCoachRequestValidator()
    {
        RuleFor(x => x.SubstituteCoachId).GreaterThan(0).WithMessage("Mã huấn luyện viên dạy thay không hợp lệ.");
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do gán dạy thay.")
            .MaximumLength(1000).WithMessage("Lý do không được vượt quá 1.000 ký tự.");
    }
}
