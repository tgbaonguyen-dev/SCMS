using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Classes;

public class CancelClassRequestValidator : AbstractValidator<CancelClassRequest>
{
    public CancelClassRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do hủy lớp.")
            .MaximumLength(1000).WithMessage("Lý do không được vượt quá 1.000 ký tự.");
    }
}
