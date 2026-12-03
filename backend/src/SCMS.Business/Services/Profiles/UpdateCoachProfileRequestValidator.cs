using FluentValidation;

namespace SCMS.Business.Services.Profiles;

public class UpdateCoachProfileRequestValidator : AbstractValidator<UpdateCoachProfileRequest>
{
    public UpdateCoachProfileRequestValidator()
    {
        RuleFor(x => x.Bio)
            .MaximumLength(3000).WithMessage("Giới thiệu không được vượt quá 3.000 ký tự.")
            .When(x => x.Bio != null);

        RuleFor(x => x.YearsExperience)
            .InclusiveBetween((short)0, (short)60)
            .WithMessage("Số năm kinh nghiệm phải từ 0 đến 60.")
            .When(x => x.YearsExperience.HasValue);

        RuleFor(x => x.Specialties)
            .MaximumLength(500).WithMessage("Chuyên môn không được vượt quá 500 ký tự.")
            .When(x => x.Specialties != null);
    }
}
