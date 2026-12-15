using System.Text.RegularExpressions;
using FluentValidation;
using SCMS.Business.Common.Time;

namespace SCMS.Business.Services.Profiles;

public class UpdateMemberProfileRequestValidator : AbstractValidator<UpdateMemberProfileRequest>
{
    private static readonly Regex _vietnamPhoneRegex = new Regex("^0\\d{9}$", RegexOptions.Compiled);
    private static readonly Regex _personNameRegex = new Regex(@"\A[\p{L}\p{M} ]{2,100}\z", RegexOptions.Compiled);
    private static readonly Regex _localUploadRegex = new Regex(
        "^/uploads/(avatars|coaches|general)/[0-9a-f]{32}\\.(jpg|jpeg|png|webp)$",
        RegexOptions.Compiled | RegexOptions.IgnoreCase);

    public UpdateMemberProfileRequestValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("Họ tên không được để trống.")
            .Must(name => !string.IsNullOrWhiteSpace(name) && _personNameRegex.IsMatch(name.Trim()))
            .WithMessage("Họ tên phải từ 2 đến 100 ký tự, gồm chữ cái và khoảng trắng.");

        RuleFor(x => x.DateOfBirth)
            .Must(dob => dob!.Value >= ScheduleTimeHelper.MinSupportedDate &&
                         dob.Value <= ScheduleTimeHelper.TodayVietnam() &&
                         dob.Value >= ScheduleTimeHelper.TodayVietnam().AddYears(-120))
            .WithMessage("Ngày sinh không được nằm trong tương lai và phải nằm trong phạm vi hợp lệ.")
            .When(x => x.DateOfBirth.HasValue);

        RuleFor(x => x.Gender)
            .Must(g =>
            {
                string norm = g!.Trim().ToUpperInvariant();
                return norm == "MALE" || norm == "FEMALE" || norm == "OTHER";
            })
            .WithMessage("Giới tính không hợp lệ.")
            .When(x => !string.IsNullOrWhiteSpace(x.Gender));

        RuleFor(x => x.Phone)
            .Must(p => _vietnamPhoneRegex.IsMatch(p!.Trim()))
            .WithMessage("Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.")
            .When(x => !string.IsNullOrWhiteSpace(x.Phone));

        RuleFor(x => x.AvatarUrl)
            .MaximumLength(500).WithMessage("Đường dẫn ảnh đại diện không được vượt quá 500 ký tự.")
            .Must(IsSafeImageUrl).WithMessage("Đường dẫn ảnh đại diện không hợp lệ (chỉ chấp nhận ảnh tải lên hoặc URL https://).")
            .When(x => !string.IsNullOrWhiteSpace(x.AvatarUrl));

        RuleFor(x => x.TrainingGoal)
            .MaximumLength(2000).WithMessage("Mục tiêu tập luyện không được vượt quá 2.000 ký tự.")
            .When(x => x.TrainingGoal != null);

        RuleFor(x => x.InjuryNotes)
            .MaximumLength(2000).WithMessage("Ghi chú chấn thương không được vượt quá 2.000 ký tự.")
            .When(x => x.InjuryNotes != null);

        RuleFor(x => x.EmergencyContactName)
            .Must(name => string.IsNullOrWhiteSpace(name) || _personNameRegex.IsMatch(name.Trim()))
            .WithMessage("Tên người liên hệ phải từ 2 đến 100 ký tự, gồm chữ cái và khoảng trắng.")
            .When(x => x.EmergencyContactName != null);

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

    internal static bool IsSafeImageUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url))
        {
            return true;
        }

        string trimmed = url.Trim();
        if (_localUploadRegex.IsMatch(trimmed))
        {
            return true;
        }

        return Uri.TryCreate(trimmed, UriKind.Absolute, out Uri? uri) &&
               string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase);
    }
}
