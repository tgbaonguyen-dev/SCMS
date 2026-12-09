using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Identity;

public sealed class ChangeEmailService
{
    private const string _purposeCode = "CHANGE_EMAIL";

    private readonly AccountRepository _accounts;
    private readonly OtpRepository _codes;
    private readonly SessionRepository _sessions;
    private readonly AuthPasswordHasher _hasher;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IEmailSender _email;
    private readonly ICurrentUserAccessor _actor;
    private readonly byte[] _hashKey;
    private readonly TimeProvider _clock;
    private readonly ILogger<ChangeEmailService> _logger;

    public ChangeEmailService(
        AccountRepository accounts,
        OtpRepository codes,
        SessionRepository sessions,
        AuthPasswordHasher hasher,
        IUnitOfWork unitOfWork,
        IEmailSender email,
        ICurrentUserAccessor actor,
        JwtTokenIssuer tokens,
        TimeProvider clock,
        ILogger<ChangeEmailService> logger)
    {
        _accounts = accounts;
        _codes = codes;
        _sessions = sessions;
        _hasher = hasher;
        _unitOfWork = unitOfWork;
        _email = email;
        _actor = actor;
        _hashKey = tokens.CreateOtpHashKey();
        _clock = clock;
        _logger = logger;
    }

    public async Task<SendOtpResponse> SendSelfOtpAsync(SendChangeEmailOtpRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        string newEmail = AuthInputValidator.NormalizeEmail(request.NewEmail!);

        User? current = await _accounts.GetByIdWithDetailsForUpdateAsync(_actor.UserId, ct);
        if (current is null || current.Role.Code != RoleCodes.Member || current.Status != AccountStatusCodes.Active)
        {
            throw new AuthException(403, "ACCOUNT_INACTIVE", "Tài khoản không ở trạng thái hoạt động.");
        }

        // UC08 exc 1: wrong current password does NOT increment FailedLoginCount.
        if (_hasher.Verify(current, request.CurrentPassword!) == PasswordVerificationResult.Failed)
        {
            throw new AuthException(400, "INVALID_CURRENT_PASSWORD", "Mật khẩu hiện tại không đúng.");
        }

        return await IssueChangeEmailOtpAsync(current.Id, current.Email, newEmail, ct);
    }

    public async Task<AuthMessageResponse> ConfirmSelfAsync(ConfirmChangeEmailRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        await ConfirmChangeEmailInternalAsync(_actor.UserId, _actor.UserId, request, requireActiveOnly: true, ct);
        return new AuthMessageResponse("Đã đổi Email đăng nhập. Vui lòng đăng nhập lại bằng Email mới.");
    }

    public async Task<SendOtpResponse> SendOnBehalfOtpAsync(
        int memberId, DeskSendChangeEmailOtpRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        string newEmail = AuthInputValidator.NormalizeEmail(request.NewEmail!);

        User? member = await _accounts.GetByIdWithDetailsForUpdateAsync(memberId, ct);
        if (member is null || member.Role.Code != RoleCodes.Member)
        {
            throw new NotFoundException("Không tìm thấy tài khoản học viên.");
        }

        if (member.Status is not (AccountStatusCodes.Active or AccountStatusCodes.PendingActivation))
        {
            throw new BusinessException("Không thể đổi Email cho tài khoản đang bị khóa.", "ACCOUNT_LOCKED");
        }

        return await IssueChangeEmailOtpAsync(member.Id, member.Email, newEmail, ct);
    }

    public async Task<DeskMemberDto> ConfirmOnBehalfAsync(
        int memberId, ConfirmChangeEmailRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        User updated = await ConfirmChangeEmailInternalAsync(memberId, _actor.UserId, request, requireActiveOnly: false, ct);
        return new DeskMemberDto(
            updated.Id,
            updated.MemberProfile?.MemberCode ?? string.Empty,
            updated.FullName,
            updated.Email,
            updated.Phone,
            updated.Status);
    }

    private async Task<SendOtpResponse> IssueChangeEmailOtpAsync(
        int targetUserId, string currentEmail, string newEmail, CancellationToken ct)
    {
        if (string.Equals(currentEmail.Trim(), newEmail, StringComparison.OrdinalIgnoreCase))
        {
            throw new ValidationException(new Dictionary<string, string[]>
            {
                ["newEmail"] = ["Email mới phải khác Email đăng nhập hiện tại."]
            });
        }

        var rules = AuthRules.From(await _accounts.GetSettingsAsync(ct));
        var response = new SendOtpResponse(rules.OtpResendCooldownSeconds, rules.OtpExpiryMinutes * 60, rules.OtpMaxAttempts);

        OtpCode otp;
        string code;
        await using (var transaction = await _accounts.BeginTransactionAsync(ct))
        {
            await _accounts.LockEmailAsync(newEmail, ct);
            User? existingWithEmail = await _accounts.GetByEmailForUpdateAsync(newEmail, ct);
            if (existingWithEmail is not null)
            {
                throw new ConflictException("Email đã được đăng ký.", "DUPLICATE_EMAIL");
            }

            DateTime now = _clock.GetUtcNow().UtcDateTime;
            OtpCode? previousForEmail = await _codes.GetLatestForUserAsync(newEmail, _purposeCode, targetUserId, ct);
            if (previousForEmail is not null)
            {
                int retryAfter = (int)Math.Ceiling(
                    (previousForEmail.CreatedAt.AddSeconds(rules.OtpResendCooldownSeconds) - now).TotalSeconds);
                if (retryAfter > 0)
                {
                    throw new AuthException(400, "OTP_RESEND_COOLDOWN",
                        "Vui lòng chờ trước khi gửi lại mã xác thực.", retryAfterSeconds: retryAfter);
                }
            }

            OtpCode? previousActive = await _codes.GetLatestActiveForUserAsync(targetUserId, _purposeCode, ct);
            if (previousActive is { ConsumedAt: null })
            {
                previousActive.ConsumedAt = now;
            }

            do
            {
                code = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6", CultureInfo.InvariantCulture);
            }
            while (previousForEmail is not null && MatchesCode(previousForEmail, code));

            string salt = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
            otp = new OtpCode
            {
                Email = newEmail,
                Purpose = _purposeCode,
                UserId = targetUserId,
                CodeHash = $"{salt}.{Convert.ToHexString(HashCode(salt, newEmail, code))}",
                CreatedAt = now,
                ExpiresAt = now.AddMinutes(rules.OtpExpiryMinutes)
            };
            _codes.Add(otp);
            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }

        try
        {
            await _email.SendOtpAsync(newEmail, code, otp.ExpiresAt, ct);
        }
        catch (EmailDeliveryException)
        {
            _logger.LogWarning("Could not deliver change-email OTP {OtpId}", otp.Id);
            throw new AuthException(503, "OTP_DELIVERY_FAILED", "Không gửi được mã xác thực, vui lòng thử lại sau.");
        }

        return response;
    }

    private async Task<User> ConfirmChangeEmailInternalAsync(
        int targetUserId, int actorId, ConfirmChangeEmailRequest request, bool requireActiveOnly, CancellationToken ct)
    {
        string newEmail = AuthInputValidator.NormalizeEmail(request.NewEmail!);
        var rules = AuthRules.From(await _accounts.GetSettingsAsync(ct));

        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        // Lock email first, then user row (consistent lock order across Identity services).
        await _accounts.LockEmailAsync(newEmail, ct);
        User? target = await _accounts.GetByIdWithDetailsForUpdateAsync(targetUserId, ct);
        if (target is null || target.Role.Code != RoleCodes.Member)
        {
            throw new NotFoundException("Không tìm thấy tài khoản học viên.");
        }

        if (requireActiveOnly && target.Status != AccountStatusCodes.Active)
        {
            throw new AuthException(403, "ACCOUNT_INACTIVE", "Tài khoản không ở trạng thái hoạt động.");
        }

        if (!requireActiveOnly && target.Status is not (AccountStatusCodes.Active or AccountStatusCodes.PendingActivation))
        {
            throw new BusinessException("Không thể đổi Email cho tài khoản đang bị khóa.", "ACCOUNT_LOCKED");
        }

        OtpCode? otp = await _codes.GetLatestForUserAsync(newEmail, _purposeCode, targetUserId, ct);
        DateTime now = _clock.GetUtcNow().UtcDateTime;

        if (otp is null || otp.VerifiedAt is not null || otp.ConsumedAt is not null)
        {
            throw InvalidCode();
        }

        if (otp.ExpiresAt <= now)
        {
            throw new AuthException(400, "OTP_EXPIRED", "Mã xác thực đã hết hạn.");
        }

        if (otp.AttemptCount >= rules.OtpMaxAttempts)
        {
            throw InvalidCode(0);
        }

        if (!MatchesCode(otp, request.OtpCode!))
        {
            otp.AttemptCount++;
            int remaining = Math.Max(0, rules.OtpMaxAttempts - otp.AttemptCount);
            if (remaining == 0)
            {
                otp.ConsumedAt = now;
            }

            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            throw InvalidCode(remaining);
        }

        // UC08 exc 7: re-check uniqueness before updating email.
        User? duplicate = await _accounts.GetByEmailForUpdateAsync(newEmail, ct);
        if (duplicate is not null && duplicate.Id != target.Id)
        {
            throw new ConflictException("Email đã được đăng ký.", "DUPLICATE_EMAIL");
        }

        string oldEmail = target.Email;
        target.Email = newEmail;
        target.UpdatedAt = now;
        otp.VerifiedAt = now;
        otp.ConsumedAt = now;

        // NFR-14: revoke all active sessions of the member.
        await _sessions.RevokeActiveAsync(target.Id, null, now, ct);

        _accounts.AddAuditLog(new AuditLog
        {
            ActorId = actorId,
            Action = "MEMBER_EMAIL_CHANGED",
            EntityType = "Member",
            EntityId = target.Id.ToString(),
            EntityCode = target.MemberProfile?.MemberCode,
            OldValues = JsonSerializer.Serialize(new { email = oldEmail }),
            NewValues = JsonSerializer.Serialize(new { email = newEmail }),
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);
        await transaction.CommitAsync(CancellationToken.None);
        return target;
    }

    private bool MatchesCode(OtpCode otp, string candidate)
    {
        int dot = otp.CodeHash.IndexOf('.');
        if (dot <= 0)
        {
            return false;
        }

        string salt = otp.CodeHash[..dot];
        try
        {
            byte[] stored = Convert.FromHexString(otp.CodeHash[(dot + 1)..]);
            byte[] actual = HashCode(salt, otp.Email, candidate);
            return CryptographicOperations.FixedTimeEquals(stored, actual);
        }
        catch (FormatException)
        {
            return false;
        }
    }

    private byte[] HashCode(string salt, string email, string code)
    {
        string input = $"{salt}:{_purposeCode}:{email}:{code}";
        return HMACSHA256.HashData(_hashKey, Encoding.UTF8.GetBytes(input));
    }

    private static AuthException InvalidCode(int? attemptsRemaining = null)
    {
        string message = attemptsRemaining switch
        {
            0 => "Đã nhập sai quá số lần cho phép. Vui lòng gửi lại mã xác thực mới.",
            > 0 => $"Mã xác thực không đúng. Còn {attemptsRemaining} lần thử.",
            _ => "Mã xác thực không đúng."
        };
        return new AuthException(400, "OTP_INVALID", message, attemptsRemaining: attemptsRemaining);
    }
}
