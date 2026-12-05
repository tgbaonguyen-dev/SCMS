using FluentValidation;

namespace SCMS.Business.Services.Catalog.Closures;

public class UpdateHolidayClosureRequestValidator : AbstractValidator<UpdateHolidayClosureRequest>
{
    public UpdateHolidayClosureRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên ngày nghỉ lễ không được để trống.")
            .MaximumLength(150).WithMessage("Tên ngày nghỉ lễ không được vượt quá 150 ký tự.");

        RuleFor(x => x.EndDate)
            .GreaterThanOrEqualTo(x => x.StartDate)
            .WithMessage("Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.");
    }
}
