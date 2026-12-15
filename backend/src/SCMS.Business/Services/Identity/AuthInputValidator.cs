using System.Net.Mail;
using System.Text.Json;
using FluentValidation;

namespace SCMS.Business.Services.Identity;

public static class AuthInputValidator
{
    public static string NormalizeEmail(string email)
    {
        return email.Trim().ToLowerInvariant();
    }

    public static void Validate(RegisterSendOtpRequest request, DateOnly today)
    {
        var validator = new InlineValidator<RegisterSendOtpRequest>();
        AddProfileRules(validator, today);
        AddEmailRule(validator.RuleFor(value => value.Email));
        Validate(validator, request);
    }

    public static void Validate(RegisterDeskMemberRequest request, DateOnly today)
    {
        var validator = new InlineValidator<RegisterDeskMemberRequest>();
        AddProfileRules(validator, today);
        AddEmailRule(validator.RuleFor(value => value.Email));
        bool minor = request.DateOfBirth > today.AddYears(-16);
        validator.RuleFor(value => value.EmergencyContactName)
            .NotEmpty().When(_ => minor).WithMessage("Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp.");
        validator.RuleFor(value => value.EmergencyContactPhone)
            .NotEmpty().When(_ => minor).WithMessage("Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp.");
        validator.RuleFor(value => value.EmergencyContactName).Must(name => string.IsNullOrWhiteSpace(name) ||
            System.Text.RegularExpressions.Regex.IsMatch(name.Trim(), @"\A[\p{L}\p{M} ]{2,100}\z"))
            .WithMessage("Tên người liên hệ phải từ 2 đến 100 ký tự, gồm chữ cái và khoảng trắng.");
        validator.RuleFor(value => value.EmergencyContactPhone).Must(phone => string.IsNullOrWhiteSpace(phone) ||
            System.Text.RegularExpressions.Regex.IsMatch(phone.Trim(), @"\A0[0-9]{9}\z"))
            .WithMessage("Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.");
        Validate(validator, request);
    }

    public static void Validate(RegisterCompleteRequest request, DateOnly today)
    {
        var validator = new InlineValidator<RegisterCompleteRequest>();
        AddProfileRules(validator, today);
        validator.RuleFor(x => x.HealthDeclaration)
            .Must(answers => answers is null or { Count: 9 })
            .WithMessage("Khai báo sức khỏe PAR-Q+ phải gồm đúng 9 câu trả lời.");
        validator.RuleFor(x => x.HealthNote).MaximumLength(2000)
            .WithMessage("Ghi chú sức khỏe không được vượt quá 2.000 ký tự.");
        AddTokenRule(validator.RuleFor(value => value.VerificationToken));
        AddPasswordRule(validator.RuleFor(value => value.Password));
        validator.RuleFor(value => value.ConfirmPassword).Equal(value => value.Password)
            .WithMessage("Xác nhận mật khẩu phải trùng với mật khẩu.");
        Validate(validator, request);
    }

    public static void Validate(SendOtpRequest request)
    {
        var validator = new InlineValidator<SendOtpRequest>();
        AddEmailRule(validator.RuleFor(value => value.Email));
        Validate(validator, request);
    }

    public static void Validate(VerifyOtpRequest request)
    {
        var validator = new InlineValidator<VerifyOtpRequest>();
        AddEmailRule(validator.RuleFor(value => value.Email));
        validator.RuleFor(value => value.OtpCode).Matches(@"\A[0-9]{6}\z").NotEmpty()
            .WithMessage("Mã xác thực phải gồm 6 chữ số.");
        Validate(validator, request);
    }

    public static void Validate(LoginRequest request)
    {
        var validator = new InlineValidator<LoginRequest>();
        AddEmailRule(validator.RuleFor(value => value.Email));
        validator.RuleFor(value => value.Password).NotEmpty().MaximumLength(1024)
            .WithMessage("Mật khẩu đăng nhập không hợp lệ.");
        Validate(validator, request);
    }

    public static void Validate(ActivateAccountRequest request)
    {
        var validator = new InlineValidator<ActivateAccountRequest>();
        AddTokenRule(validator.RuleFor(value => value.VerificationToken));
        AddPasswordRule(validator.RuleFor(value => value.Password));
        validator.RuleFor(value => value.ConfirmPassword).Equal(value => value.Password)
            .WithMessage("Xác nhận mật khẩu phải trùng với mật khẩu.");
        Validate(validator, request);
    }

    public static void Validate(ResetPasswordRequest request)
    {
        var validator = new InlineValidator<ResetPasswordRequest>();
        AddTokenRule(validator.RuleFor(value => value.VerificationToken));
        AddPasswordRule(validator.RuleFor(value => value.NewPassword));
        validator.RuleFor(value => value.ConfirmPassword).Equal(value => value.NewPassword)
            .WithMessage("Xác nhận mật khẩu phải trùng với mật khẩu mới.");
        Validate(validator, request);
    }

    public static void Validate(ChangePasswordRequest request)
    {
        var validator = new InlineValidator<ChangePasswordRequest>();
        validator.RuleFor(value => value.CurrentPassword).NotEmpty().MaximumLength(1024)
            .WithMessage("Mật khẩu hiện tại không hợp lệ.");
        AddPasswordRule(validator.RuleFor(value => value.NewPassword));
        validator.RuleFor(value => value.ConfirmPassword).Equal(value => value.NewPassword)
            .WithMessage("Xác nhận mật khẩu phải trùng với mật khẩu mới.");
        Validate(validator, request);
    }

    public static void Validate(RefreshRequest request)
    {
        var validator = new InlineValidator<RefreshRequest>();
        AddTokenRule(validator.RuleFor(value => value.RefreshToken));
        Validate(validator, request);
    }

    public static void Validate(CreateStaffRequest request)
    {
        var validator = new InlineValidator<CreateStaffRequest>();
        AddNameRule(validator.RuleFor(value => value.FullName));
        AddEmailRule(validator.RuleFor(value => value.Email));
        AddPhoneRule(validator.RuleFor(value => value.Phone));
        validator.RuleFor(value => value.RoleCode)
            .Must(role => role?.Trim().ToUpperInvariant() is "COACH" or "RECEPTIONIST" or "MANAGER")
            .WithMessage("Vai trò phải là COACH, RECEPTIONIST hoặc MANAGER.");
        Validate(validator, request);
    }

    public static void Validate(UpdateStaffRequest request)
    {
        var validator = new InlineValidator<UpdateStaffRequest>();
        AddNameRule(validator.RuleFor(value => value.FullName));
        AddPhoneRule(validator.RuleFor(value => value.Phone));
        Validate(validator, request);
    }

    public static void Validate(UpdateManagedMemberRequest request, DateOnly today)
    {
        var validator = new InlineValidator<UpdateManagedMemberRequest>();
        AddProfileRules(validator, today);
        bool minor = request.DateOfBirth > today.AddYears(-16);
        validator.RuleFor(value => value.EmergencyContactName)
            .NotEmpty().When(_ => minor).WithMessage("Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp.");
        validator.RuleFor(value => value.EmergencyContactPhone)
            .NotEmpty().When(_ => minor).WithMessage("Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp.");
        validator.RuleFor(value => value.EmergencyContactName).Must(name => string.IsNullOrWhiteSpace(name) ||
            System.Text.RegularExpressions.Regex.IsMatch(name.Trim(), @"\A[\p{L}\p{M} ]{2,100}\z"))
            .WithMessage("Tên người liên hệ phải từ 2 đến 100 ký tự, gồm chữ cái và khoảng trắng.");
        validator.RuleFor(value => value.EmergencyContactPhone).Must(phone => string.IsNullOrWhiteSpace(phone) ||
            System.Text.RegularExpressions.Regex.IsMatch(phone.Trim(), @"\A0[0-9]{9}\z"))
            .WithMessage("Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.");
        validator.RuleFor(value => value.TrainingGoal).Must(goal => goal is null || goal.Trim().Length <= 2000)
            .WithMessage("Mục tiêu tập luyện tối đa 2.000 ký tự.");
        validator.RuleFor(value => value.InjuryNotes).Must(note => note is null || note.Trim().Length <= 2000)
            .WithMessage("Ghi chú chấn thương tối đa 2.000 ký tự.");
        validator.RuleFor(value => value.AvatarUrl).Must(url =>
        {
            if (string.IsNullOrWhiteSpace(url))
            {
                return true;
            }

            string trimmed = url.Trim();
            if (trimmed.Length > 500)
            {
                return false;
            }

            return trimmed.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase) ||
                (Uri.TryCreate(trimmed, UriKind.Absolute, out Uri? parsed) &&
                 parsed.Scheme.Equals(Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase));
        }).WithMessage("Đường dẫn ảnh đại diện phải bắt đầu bằng /uploads/ hoặc https:// (tối đa 500 ký tự).");
        Validate(validator, request);
    }

    public static string ValidateRequiredReason(string? reason)
    {
        string trimmed = reason?.Trim() ?? string.Empty;
        if (trimmed.Length is < 5 or > 500)
        {
            throw new Common.Exceptions.ValidationException(new Dictionary<string, string[]>
            {
                ["reason"] = ["Vui lòng nhập lý do (5–500 ký tự)."]
            });
        }

        return trimmed;
    }

    public static string? ValidateOptionalReason(string? reason)
    {
        if (string.IsNullOrWhiteSpace(reason))
        {
            return null;
        }

        return ValidateRequiredReason(reason);
    }

    public static void Validate(SendChangeEmailOtpRequest request)
    {
        var validator = new InlineValidator<SendChangeEmailOtpRequest>();
        validator.RuleFor(value => value.CurrentPassword).NotEmpty().MaximumLength(1024)
            .WithMessage("Vui lòng nhập mật khẩu hiện tại.");
        AddEmailRule(validator.RuleFor(value => value.NewEmail));
        Validate(validator, request);
    }

    public static void Validate(DeskSendChangeEmailOtpRequest request)
    {
        var validator = new InlineValidator<DeskSendChangeEmailOtpRequest>();
        AddEmailRule(validator.RuleFor(value => value.NewEmail));
        Validate(validator, request);
    }

    public static void Validate(ConfirmChangeEmailRequest request)
    {
        var validator = new InlineValidator<ConfirmChangeEmailRequest>();
        AddEmailRule(validator.RuleFor(value => value.NewEmail));
        validator.RuleFor(value => value.OtpCode).Matches(@"\A[0-9]{6}\z").NotEmpty()
            .WithMessage("Mã xác thực phải gồm 6 chữ số.");
        Validate(validator, request);
    }

    private static void AddNameRule<T>(IRuleBuilder<T, string?> rule)
    {
        rule.Must(name =>
            name is not null && System.Text.RegularExpressions.Regex.IsMatch(name.Trim(), @"\A[\p{L}\p{M} ]{2,100}\z"))
            .WithMessage("Họ tên phải từ 2 đến 100 ký tự, gồm chữ cái và khoảng trắng.");
    }

    private static void AddPhoneRule<T>(IRuleBuilder<T, string?> rule)
    {
        rule.Must(phone =>
            string.IsNullOrWhiteSpace(phone) || System.Text.RegularExpressions.Regex.IsMatch(phone.Trim(), @"\A0[0-9]{9}\z"))
            .WithMessage("Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.");
    }

    private static void AddProfileRules<T>(InlineValidator<T> validator, DateOnly today) where T : MemberProfileRequest
    {
        validator.RuleFor(value => value.FullName).Must(name =>
            name is not null && System.Text.RegularExpressions.Regex.IsMatch(name.Trim(), @"\A[\p{L}\p{M} ]{2,100}\z"))
            .WithMessage("Họ tên phải từ 2 đến 100 ký tự, gồm chữ cái và khoảng trắng.");
        validator.RuleFor(value => value.DateOfBirth).Must(date =>
                date.HasValue && date.Value >= Common.Time.ScheduleTimeHelper.MinSupportedDate && date.Value <= today && date.Value >= today.AddYears(-120))
            .WithMessage("Ngày sinh là bắt buộc, không được ở tương lai và phải nằm trong phạm vi hợp lệ.");
        validator.RuleFor(value => value.Gender).Must(gender => gender?.Trim().ToUpperInvariant() is "MALE" or "FEMALE" or "OTHER")
            .WithMessage("Giới tính phải là MALE, FEMALE hoặc OTHER.");
        validator.RuleFor(value => value.Phone).Must(phone =>
            string.IsNullOrWhiteSpace(phone) || System.Text.RegularExpressions.Regex.IsMatch(phone.Trim(), @"\A0[0-9]{9}\z"))
            .WithMessage("Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.");
    }

    private static void AddEmailRule<T>(IRuleBuilder<T, string?> rule)
    {
        rule.Must(email =>
        {
            string? trimmed = email?.Trim();
            return trimmed is { Length: > 0 and <= 254 } &&
                MailAddress.TryCreate(trimmed, out var address) && address.Address == trimmed;
        }).WithMessage("Email không đúng định dạng hoặc dài quá 254 ký tự.");
    }

    private static void AddPasswordRule<T>(IRuleBuilder<T, string?> rule)
    {
        rule.Must(password => password is { Length: >= 8 and <= 64 } &&
                password.Any(char.IsLetter) && password.Any(char.IsDigit))
            .WithMessage("Mật khẩu phải từ 8 đến 64 ký tự, có ít nhất một chữ cái và một chữ số.");
    }

    private static void AddTokenRule<T>(IRuleBuilder<T, string?> rule)
    {
        rule.Must(token => token is { Length: > 0 and <= 2048 } && !string.IsNullOrWhiteSpace(token))
            .WithMessage("Token không hợp lệ.");
    }

    private static void Validate<T>(InlineValidator<T> validator, T request)
    {
        var result = validator.Validate(request);
        if (!result.IsValid)
        {
            var errors = result.Errors.GroupBy(error => JsonNamingPolicy.CamelCase.ConvertName(error.PropertyName))
                .ToDictionary(group => group.Key, group => group.Select(error => error.ErrorMessage).ToArray());
            throw new Common.Exceptions.ValidationException(errors);
        }
    }
}
