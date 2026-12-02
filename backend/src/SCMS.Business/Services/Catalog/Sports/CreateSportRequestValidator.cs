using FluentValidation;

namespace SCMS.Business.Services.Catalog.Sports;

public class CreateSportRequestValidator : AbstractValidator<CreateSportRequest>
{
    public CreateSportRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên môn học không được để trống.")
            .MaximumLength(150).WithMessage("Tên môn học không được vượt quá 150 ký tự.");

        RuleFor(x => x.Description)
            .MaximumLength(2000).WithMessage("Mô tả không được vượt quá 2.000 ký tự.")
            .When(x => x.Description != null);

        RuleFor(x => x.ImageUrl)
            .MaximumLength(1000).WithMessage("Đường dẫn ảnh không được vượt quá 1.000 ký tự.")
            .When(x => x.ImageUrl != null);
    }
}
