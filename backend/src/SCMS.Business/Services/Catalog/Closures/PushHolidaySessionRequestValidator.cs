using FluentValidation;

namespace SCMS.Business.Services.Catalog.Closures;

public class PushHolidaySessionRequestValidator : AbstractValidator<PushHolidaySessionRequest>
{
    public PushHolidaySessionRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Khi bật Khẩn cấp, lý do là bắt buộc.")
            .MinimumLength(5).WithMessage("Vui lòng nhập lý do từ 5 đến 500 ký tự.")
            .MaximumLength(500).WithMessage("Vui lòng nhập lý do từ 5 đến 500 ký tự.")
            .When(x => x.IsEmergency);

        RuleFor(x => x.Reason)
            .MaximumLength(500).WithMessage("Lý do không được vượt quá 500 ký tự.")
            .When(x => !x.IsEmergency && x.Reason != null);
    }
}
