using FluentValidation;

namespace SCMS.Business.Services.Profiles;

public class UpdateMemberProfileRequestValidator : AbstractValidator<UpdateMemberProfileRequest>
{
    public UpdateMemberProfileRequestValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("Họ tên không được để trống.")
            .MaximumLength(150).WithMessage("Họ tên không được vượt quá 150 ký tự.");

        RuleFor(x => x.Gender)
            .Must(g =>
            {
                string norm = g!.Trim().ToUpperInvariant();
                return norm == "MALE" || norm == "FEMALE" || norm == "OTHER";
            })
            .WithMessage("Giới tính chỉ nhận MALE, FEMALE hoặc OTHER.")
            .When(x => !string.IsNullOrWhiteSpace(x.Gender));

        RuleFor(x => x.Phone)
            .MaximumLength(20).WithMessage("Số điện thoại không được vượt quá 20 ký tự.")
            .When(x => x.Phone != null);

        RuleFor(x => x.HealthDeclaration)
            .Must(list => list!.Count == 9)
            .WithMessage("Khai báo sức khỏe PAR-Q+ phải gồm đúng 9 câu trả lời.")
            .When(x => x.HealthDeclaration != null);
    }
}
