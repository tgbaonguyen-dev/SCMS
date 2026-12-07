using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Classes;

public class CancelClassRequestValidator : AbstractValidator<CancelClassRequest>
{
    public CancelClassRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do hủy lớp.")
            .Must(r => !string.IsNullOrWhiteSpace(r) && r.Trim().Length >= 5 && r.Trim().Length <= 500)
            .WithMessage("Lý do hủy lớp phải từ 5 đến 500 ký tự.");
    }
}
