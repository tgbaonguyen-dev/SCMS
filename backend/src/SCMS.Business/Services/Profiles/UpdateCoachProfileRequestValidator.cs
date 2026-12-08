using FluentValidation;

namespace SCMS.Business.Services.Profiles;

public class UpdateCoachProfileRequestValidator : AbstractValidator<UpdateCoachProfileRequest>
{
    public UpdateCoachProfileRequestValidator()
    {
        RuleFor(x => x.AvatarUrl)
            .MaximumLength(500).WithMessage("Đường dẫn ảnh đại diện không được vượt quá 500 ký tự.")
            .Must(UpdateMemberProfileRequestValidator.IsSafeImageUrl)
            .WithMessage("Đường dẫn ảnh đại diện không hợp lệ (chỉ chấp nhận ảnh tải lên hoặc URL https://).")
            .When(x => !string.IsNullOrWhiteSpace(x.AvatarUrl));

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

        RuleFor(x => x.Certifications)
            .Must(list => list!.Count <= 20)
            .WithMessage("Danh sách chứng chỉ không được vượt quá 20 mục.")
            .When(x => x.Certifications != null);

        RuleForEach(x => x.Certifications)
            .MaximumLength(150).WithMessage("Mỗi chứng chỉ không được vượt quá 150 ký tự.")
            .When(x => x.Certifications != null);
    }
}
