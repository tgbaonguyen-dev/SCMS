using System.Text.RegularExpressions;
using FluentValidation;
using SCMS.Business.Common.Time;

namespace SCMS.Business.Services.Profiles;

public class UpdateMemberProfileRequestValidator : AbstractValidator<UpdateMemberProfileRequest>
{
    private static readonly Regex _vietnamPhoneRegex = new Regex("^0\\d{9}$", RegexOptions.Compiled);

    public UpdateMemberProfileRequestValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("Họ tên không được để trống.")
            .MaximumLength(150).WithMessage("Họ tên không được vượt quá 150 ký tự.");

        RuleFor(x => x.DateOfBirth)
            .Must(dob => dob!.Value <= ScheduleTimeHelper.TodayVietnam())
            .WithMessage("Ngày sinh không được nằm trong tương lai.")
            .When(x => x.DateOfBirth.HasValue);

        RuleFor(x => x.Gender)
            .Must(g =>
            {
                string norm = g!.Trim().ToUpperInvariant();
                return norm == "MALE" || norm == "FEMALE" || norm == "OTHER";
            })
            .WithMessage("Giới tính chỉ nhận MALE, FEMALE hoặc OTHER.")
            .When(x => !string.IsNullOrWhiteSpace(x.Gender));

        RuleFor(x => x.Phone)
            .Must(p => _vietnamPhoneRegex.IsMatch(p!.Trim()))
            .WithMessage("Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.")
            .When(x => !string.IsNullOrWhiteSpace(x.Phone));

        RuleFor(x => x.EmergencyContactPhone)
            .Must(p => _vietnamPhoneRegex.IsMatch(p!.Trim()))
            .WithMessage("Số điện thoại liên hệ khẩn cấp phải gồm đúng 10 chữ số và bắt đầu bằng số 0.")
            .When(x => !string.IsNullOrWhiteSpace(x.EmergencyContactPhone));

        RuleFor(x => x.HealthDeclaration)
            .Must(list => list!.Count == 9)
            .WithMessage("Khai báo sức khỏe PAR-Q+ phải gồm đúng 9 câu trả lời.")
            .When(x => x.HealthDeclaration != null);

        RuleFor(x => x.HealthNote)
            .MaximumLength(2000).WithMessage("Ghi chú sức khỏe không được vượt quá 2.000 ký tự.")
            .When(x => x.HealthNote != null);
    }
}
