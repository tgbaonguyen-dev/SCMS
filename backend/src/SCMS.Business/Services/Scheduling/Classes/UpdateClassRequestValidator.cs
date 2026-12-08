using FluentValidation;

namespace SCMS.Business.Services.Scheduling.Classes;

public class UpdateClassRequestValidator : AbstractValidator<UpdateClassRequest>
{
    public UpdateClassRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên lớp không được để trống.")
            .MaximumLength(150).WithMessage("Tên lớp không được vượt quá 150 ký tự.")
            .When(x => x.Name != null);

        RuleFor(x => x.Price)
            .GreaterThanOrEqualTo(0L).WithMessage("Học phí lớp không được âm.")
            .When(x => x.Price.HasValue);

        RuleFor(x => x.MaxStudents)
            .InclusiveBetween((short)1, (short)500)
            .WithMessage("Sĩ số tối đa phải từ 1 đến 500.")
            .When(x => x.MaxStudents.HasValue);
    }
}
