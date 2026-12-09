using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Logging;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Identity;

public sealed class EmailOtpService
{
    private readonly AccountRepository _accounts;
    private readonly OtpRepository _codes;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IEmailSender _email;
    private readonly IOtpEmailQueue _queue;
    private readonly IDataProtector _protector;
    private readonly byte[] _hashKey;
    private readonly TimeProvider _clock;
    private readonly ILogger<EmailOtpService> _logger;

    public EmailOtpService(
        AccountRepository accounts, OtpRepository codes, IUnitOfWork unitOfWork,
        IEmailSender email, IOtpEmailQueue queue, IDataProtectionProvider protection,
        JwtTokenIssuer tokens, TimeProvider clock, ILogger<EmailOtpService> logger)
    {
        _accounts = accounts;
        _codes = codes;
        _unitOfWork = unitOfWork;
        _email = email;
        _queue = queue;
        _protector = protection.CreateProtector("SCMS.Identity.VerifiedOtp.v1");
        _hashKey = tokens.CreateOtpHashKey();
        _clock = clock;
        _logger = logger;
    }

    public Task<SendOtpResponse> SendRegistrationAsync(RegisterSendOtpRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request, DateOnly.FromDateTime(_clock.GetUtcNow().UtcDateTime.AddHours(7)));
        return SendAsync(AuthInputValidator.NormalizeEmail(request.Email!), OtpPurpose.Register, ct);
    }

    public Task<SendOtpResponse> SendAsync(SendOtpRequest request, OtpPurpose purpose, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        return SendAsync(AuthInputValidator.NormalizeEmail(request.Email!), purpose, ct);
    }

    private async Task<SendOtpResponse> SendAsync(string email, OtpPurpose purpose, CancellationToken ct)
    {
        OtpCode otp;
        string code;
        bool canDeliver;
        var rules = AuthRules.From(await _accounts.GetSettingsAsync(ct));
        string purposeCode = GetPurposeCode(purpose);
        var response = new SendOtpResponse(
            rules.OtpResendCooldownSeconds, rules.OtpExpiryMinutes * 60, rules.OtpMaxAttempts,
            purpose == OtpPurpose.ResetPassword ? "Nếu Email đã đăng ký, mã xác thực sẽ được gửi." : null);

        await using (var transaction = await _accounts.BeginTransactionAsync(ct))
        {
            await _accounts.LockEmailAsync(email, ct);
            var account = await _accounts.GetByEmailForUpdateAsync(email, ct);
            ValidateDestination(purpose, account);

            DateTime now = _clock.GetUtcNow().UtcDateTime;
            var previousOtp = await _codes.GetLatestAsync(email, purposeCode, ct);
            if (previousOtp is not null)
            {
                int retryAfter = (int)Math.Ceiling((previousOtp.CreatedAt.AddSeconds(rules.OtpResendCooldownSeconds) - now).TotalSeconds);
                if (retryAfter > 0)
                {
                    if (purpose == OtpPurpose.ResetPassword)
                    {
                        return response;
                    }

                    throw new AuthException(400, "OTP_RESEND_COOLDOWN",
                        "Vui lòng chờ trước khi gửi lại mã xác thực.", retryAfterSeconds: retryAfter);
                }
            }

            if (previousOtp is { ConsumedAt: null })
            {
                previousOtp.ConsumedAt = now;
            }

            canDeliver = purpose != OtpPurpose.ResetPassword || account?.Status == AccountStatusCodes.Active;
            do
            {
                code = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6", CultureInfo.InvariantCulture);
            }
            while (previousOtp is not null && MatchesCode(previousOtp, code));

            string salt = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
            otp = new OtpCode
            {
                Email = email,
                Purpose = purposeCode,
                UserId = canDeliver ? account?.Id : null,
                CodeHash = $"{salt}.{Convert.ToHexString(HashCode(salt, email, purposeCode, code))}",
                CreatedAt = now,
                ExpiresAt = now.AddMinutes(rules.OtpExpiryMinutes)
            };
            _codes.Add(otp);
            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }

        if (canDeliver)
        {
            await DeliverAsync(purpose, otp, code, ct);
        }

        return response;
    }

    public async Task<VerifyOtpResponse> VerifyAsync(VerifyOtpRequest request, OtpPurpose purpose, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        string email = AuthInputValidator.NormalizeEmail(request.Email!);
        string purposeCode = GetPurposeCode(purpose);
        var rules = AuthRules.From(await _accounts.GetSettingsAsync(ct));

        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        await _accounts.LockEmailAsync(email, ct);
        var otp = await _codes.GetLatestAsync(email, purposeCode, ct);
        DateTime now = _clock.GetUtcNow().UtcDateTime;

        if (otp is null)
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

        if (otp.VerifiedAt is not null || otp.ConsumedAt is not null)
        {
            throw InvalidCode();
        }

        bool matches = MatchesCode(otp, request.OtpCode!);
        if (purpose == OtpPurpose.ResetPassword && otp.UserId is null)
        {
            matches = false;
        }

        if (!matches)
        {
            otp.AttemptCount++;
            int remaining = rules.OtpMaxAttempts - otp.AttemptCount;
            if (remaining == 0)
            {
                otp.ConsumedAt = now;
            }

            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            throw InvalidCode(remaining);
        }

        otp.VerifiedAt = now;
        string token = _protector.CreateProtector(purposeCode)
            .Protect(otp.Id.ToString(CultureInfo.InvariantCulture));
        await _unitOfWork.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return new VerifyOtpResponse(token);
    }

    // The caller's transaction keeps the proof locked until the account change is committed.
    internal async Task<OtpCode> GetVerifiedForUpdateAsync(string token, OtpPurpose purpose, CancellationToken ct)
    {
        string purposeCode = GetPurposeCode(purpose);
        string decoded;
        try
        {
            decoded = _protector.CreateProtector(purposeCode).Unprotect(token);
        }
        catch (Exception ex) when (ex is CryptographicException or FormatException)
        {
            throw InvalidProof();
        }

        if (!long.TryParse(decoded, NumberStyles.None, CultureInfo.InvariantCulture, out long id))
        {
            throw InvalidProof();
        }

        string email = await _codes.GetEmailAsync(id, ct) ?? throw InvalidProof();
        await _accounts.LockEmailAsync(email, ct);
        var otp = await _codes.GetLatestAsync(email, purposeCode, ct);
        if (otp is null || otp.Id != id || otp.VerifiedAt is null ||
            otp.ConsumedAt is not null || otp.ExpiresAt <= _clock.GetUtcNow().UtcDateTime)
        {
            throw InvalidProof();
        }

        return otp;
    }

    internal static AuthException InvalidProof()
    {
        return new AuthException(400, "VERIFICATION_TOKEN_INVALID", "Xác nhận email không còn hiệu lực. Vui lòng yêu cầu mã mới.");
    }

    internal static void CheckEmailIsAvailable(User? account)
    {
        if (account?.Status == AccountStatusCodes.PendingActivation)
        {
            throw new AuthException(409, "ACCOUNT_UNACTIVATED",
                "Email đã được trung tâm đăng ký. Vui lòng kích hoạt tài khoản.");
        }

        if (account is not null)
        {
            throw new AuthException(409, "EMAIL_ALREADY_REGISTERED", "Email đã được đăng ký.");
        }
    }

    private static void ValidateDestination(OtpPurpose purpose, User? account)
    {
        if (purpose == OtpPurpose.Register)
        {
            CheckEmailIsAvailable(account);
        }
        else if (purpose == OtpPurpose.Activate)
        {
            if (account is null)
            {
                throw new AuthException(404, "EMAIL_NOT_REGISTERED", "Email chưa được đăng ký.");
            }

            if (account.Status == AccountStatusCodes.Locked)
            {
                throw new AuthException(403, "ACCOUNT_LOCKED", "Tài khoản đã bị khóa, vui lòng liên hệ trung tâm.");
            }

            if (account.Status != AccountStatusCodes.PendingActivation)
            {
                throw new AuthException(400, "ACCOUNT_ALREADY_ACTIVE", "Tài khoản đã được kích hoạt.");
            }
        }
    }

    private async Task DeliverAsync(OtpPurpose purpose, OtpCode otp, string code, CancellationToken ct)
    {
        if (purpose == OtpPurpose.ResetPassword)
        {
            try
            {
                await _queue.EnqueueAsync(otp.Id, otp.Email, code, otp.ExpiresAt, ct);
            }
            catch (Exception) when (!ct.IsCancellationRequested)
            {
                // Keep the public response uniform. The request can be retried with a new code.
                _logger.LogError("Could not queue password reset OTP {OtpId}", otp.Id);
            }

            return;
        }

        try
        {
            await _email.SendOtpAsync(otp.Email, code, otp.ExpiresAt, ct);
        }
        catch (EmailDeliveryException)
        {
            _logger.LogWarning("Could not deliver OTP {OtpId}", otp.Id);
            throw new AuthException(503, "OTP_DELIVERY_FAILED", "Không gửi được mã xác thực, vui lòng thử lại sau.");
        }
    }

    private static string GetPurposeCode(OtpPurpose purpose)
    {
        return purpose switch
        {
            OtpPurpose.Register => "REGISTER",
            OtpPurpose.Activate => "ACTIVATE",
            OtpPurpose.ResetPassword => "RESET_PASSWORD",
            OtpPurpose.ChangeEmail => "CHANGE_EMAIL",
            _ => throw new ArgumentOutOfRangeException(nameof(purpose))
        };
    }

    private static AuthException InvalidCode(int? attemptsRemaining = null)
    {
        if (attemptsRemaining == 0)
        {
            return new AuthException(400, "OTP_MAX_ATTEMPTS", "Bạn đã nhập sai mã quá số lần cho phép. Vui lòng gửi lại mã.", 0);
        }

        return new AuthException(400, "OTP_INVALID", "Mã xác thực không đúng.", attemptsRemaining);
    }

    private bool MatchesCode(OtpCode otp, string code)
    {
        string[] hashParts = otp.CodeHash.Split('.', 2);
        if (hashParts.Length != 2 || hashParts[1].Length != 64)
        {
            return false;
        }

        // Both sides have fixed length, and the database stores a keyed hash rather than a six-digit secret.
        var computed = Encoding.ASCII.GetBytes(Convert.ToHexString(HashCode(hashParts[0], otp.Email, otp.Purpose, code)));
        var stored = Encoding.ASCII.GetBytes(hashParts[1]);
        return CryptographicOperations.FixedTimeEquals(computed, stored);
    }

    private byte[] HashCode(string salt, string email, string purpose, string code)
    {
        return HMACSHA256.HashData(_hashKey, Encoding.UTF8.GetBytes($"{salt}\n{email}\n{purpose}\n{code}"));
    }
}
