using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Identity;

public sealed class AuthService
{
    private readonly AccountRepository _accounts;
    private readonly SessionRepository _sessions;
    private readonly IUnitOfWork _unitOfWork;
    private readonly EmailOtpService _otp;
    private readonly AuthPasswordHasher _passwords;
    private readonly JwtTokenIssuer _tokens;
    private readonly JwtOptions _options;
    private readonly TimeProvider _clock;

    public AuthService(
        AccountRepository accounts, SessionRepository sessions, IUnitOfWork unitOfWork,
        EmailOtpService otp, AuthPasswordHasher passwords, JwtTokenIssuer tokens,
        IOptions<JwtOptions> options, TimeProvider clock)
    {
        _accounts = accounts;
        _sessions = sessions;
        _unitOfWork = unitOfWork;
        _otp = otp;
        _passwords = passwords;
        _tokens = tokens;
        _options = options.Value;
        _clock = clock;
    }

    public async Task<AuthSessionDto> RegisterAsync(RegisterCompleteRequest request, string? deviceInfo, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request, DateOnly.FromDateTime(_clock.GetUtcNow().UtcDateTime.AddHours(7)));
        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        OtpCode otp = await _otp.GetVerifiedForUpdateAsync(request.VerificationToken!, OtpPurpose.Register, ct);
        EmailOtpService.CheckEmailIsAvailable(await _accounts.GetByEmailForUpdateAsync(otp.Email, ct));

        var user = new User
        {
            Email = otp.Email,
            FullName = request.FullName!.Trim(),
            Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim(),
            RoleId = await _accounts.GetMemberRoleIdAsync(ct),
            Status = AccountStatusCodes.Active,
            MemberProfile = new MemberProfile
            {
                MemberCode = await AllocateMemberCodeAsync(ct),
                DateOfBirth = request.DateOfBirth!.Value,
                Gender = request.Gender!.Trim().ToUpperInvariant(),
                AiConsent = request.AiConsent
            }
        };
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        if (request.AiConsent)
        {
            user.MemberProfile.AiConsentAt = now;
        }

        user.PasswordHash = _passwords.Hash(user, request.Password!);
        user.LastLoginAt = now;
        otp.ConsumedAt = now;
        otp.User = user;
        _accounts.Add(user);
        var session = await CreateSessionAsync(user, deviceInfo, now, ct);
        await transaction.CommitAsync(ct);
        return session;
    }

    public async Task<AuthSessionDto> ActivateAsync(ActivateAccountRequest request, string? deviceInfo, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        OtpCode otp = await _otp.GetVerifiedForUpdateAsync(request.VerificationToken!, OtpPurpose.Activate, ct);
        var user = await _accounts.GetByEmailForUpdateAsync(otp.Email, ct);
        if (user is null || user.Id != otp.UserId || user.Status != AccountStatusCodes.PendingActivation)
        {
            throw EmailOtpService.InvalidProof();
        }

        DateTime now = _clock.GetUtcNow().UtcDateTime;
        user.PasswordHash = _passwords.Hash(user, request.Password!);
        user.Status = AccountStatusCodes.Active;
        user.LastLoginAt = now;
        otp.ConsumedAt = now;
        var session = await CreateSessionAsync(user, deviceInfo, now, ct);
        await transaction.CommitAsync(ct);
        return session;
    }

    public async Task<AuthSessionDto> LoginAsync(LoginRequest request, string? deviceInfo, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        string email = AuthInputValidator.NormalizeEmail(request.Email!);
        var rules = AuthRules.From(await _accounts.GetSettingsAsync(ct));
        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        var user = await _accounts.GetByEmailForUpdateAsync(email, ct);
        DateTime now = _clock.GetUtcNow().UtcDateTime;

        if (user?.LoginLockedUntil > now)
        {
            throw LoginTemporarilyLocked(user.LoginLockedUntil.Value, now);
        }

        if (user?.Status == AccountStatusCodes.PendingActivation)
        {
            throw new AuthException(403, "ACCOUNT_UNACTIVATED", "Tài khoản chưa được kích hoạt.");
        }

        var verified = _passwords.Verify(user, request.Password!);
        if (user is null)
        {
            throw InvalidCredentials();
        }

        if (user.Status != AccountStatusCodes.Active)
        {
            if (user.Status == AccountStatusCodes.Locked && verified != PasswordVerificationResult.Failed)
            {
                throw new AuthException(403, "ACCOUNT_LOCKED", "Tài khoản đã bị khóa, vui lòng liên hệ trung tâm.");
            }

            throw InvalidCredentials();
        }

        if (verified == PasswordVerificationResult.Failed)
        {
            if (user.LoginLockedUntil is not null)
            {
                user.FailedLoginCount = 0;
                user.LoginLockedUntil = null;
            }

            user.FailedLoginCount++;
            if (user.FailedLoginCount >= rules.LoginMaxAttempts)
            {
                user.LoginLockedUntil = now.AddMinutes(rules.LoginLockoutMinutes);
                _accounts.AddAuditLog(new AuditLog
                {
                    Action = "LOGIN_TEMP_LOCKED",
                    EntityType = "User",
                    EntityId = user.Id.ToString(CultureInfo.InvariantCulture),
                    CreatedAt = now
                });
            }

            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            if (user.LoginLockedUntil is not null)
            {
                throw LoginTemporarilyLocked(user.LoginLockedUntil.Value, now, justLocked: true);
            }

            throw InvalidCredentials();
        }

        if (verified == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = _passwords.Hash(user, request.Password!);
        }

        user.FailedLoginCount = 0;
        user.LoginLockedUntil = null;
        user.LastLoginAt = now;
        var session = await CreateSessionAsync(user, deviceInfo, now, ct);
        await transaction.CommitAsync(ct);
        return session;
    }

    public async Task<RefreshResponse> RefreshAsync(RefreshRequest request, string? deviceInfo, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        string hash = HashRefreshToken(request.RefreshToken!);
        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        int userId = await _sessions.GetUserIdByHashAsync(hash, ct) ?? throw InvalidSession();
        User user = RequireActive(await _accounts.GetByIdForUpdateAsync(userId, ct));
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        RefreshToken current = RequireCurrentSession(await _sessions.GetByHashAsync(hash, ct), now);

        // Rotate credentials on the same session so concurrent logout also revokes the new credentials.
        // Cap sliding expiration at 2x RefreshTokenDays from session creation to prevent infinite sessions.
        string refreshToken = NewRefreshToken();
        DateTime absoluteMaxExpiry = current.CreatedAt.AddDays(_options.RefreshTokenDays * 2);
        DateTime slidingExpiry = now.AddDays(_options.RefreshTokenDays);
        current.TokenHash = HashRefreshToken(refreshToken);
        current.ExpiresAt = slidingExpiry <= absoluteMaxExpiry ? slidingExpiry : absoluteMaxExpiry;
        current.DeviceInfo = deviceInfo ?? current.DeviceInfo;
        await _unitOfWork.SaveChangesAsync(ct);
        var identity = await _accounts.GetIdentityAsync(user.Id, ct) ?? throw InvalidSession();
        var response = IssueTokens(current, refreshToken, identity.RoleCode, now);
        await transaction.CommitAsync(ct);
        return response;
    }

    public async Task LogoutAsync(
        int userId, long sessionId, string sessionVersion, RefreshRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        string providedHash = HashRefreshToken(request.RefreshToken!);
        if (!JwtTokenIssuer.MatchesSessionVersion(providedHash, sessionVersion))
        {
            throw InvalidSession();
        }

        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        await _accounts.GetByIdForUpdateAsync(userId, ct);
        var session = await _sessions.GetAsync(userId, sessionId, ct);
        if (session is { RevokedAt: null })
        {
            session.RevokedAt = _clock.GetUtcNow().UtcDateTime;
            await _unitOfWork.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
    }

    public async Task<AuthMessageResponse> ChangePasswordAsync(
        int userId, long sessionId, string sessionVersion, ChangePasswordRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        if (request.NewPassword == request.CurrentPassword)
        {
            throw new AuthException(400, "PASSWORD_UNCHANGED", "Mật khẩu mới phải khác mật khẩu hiện tại.");
        }

        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        User user = RequireActive(await _accounts.GetByIdForUpdateAsync(userId, ct));
        DateTime now = _clock.GetUtcNow().UtcDateTime;
        var session = RequireCurrentSession(await _sessions.GetAsync(userId, sessionId, ct), now);
        if (!JwtTokenIssuer.MatchesSessionVersion(session.TokenHash, sessionVersion))
        {
            throw InvalidSession();
        }

        if (_passwords.Verify(user, request.CurrentPassword!) == PasswordVerificationResult.Failed)
        {
            throw new AuthException(400, "INVALID_CURRENT_PASSWORD", "Mật khẩu hiện tại không đúng.");
        }

        user.PasswordHash = _passwords.Hash(user, request.NewPassword!);
        user.MustChangePassword = false;
        await _sessions.RevokeActiveAsync(userId, sessionId, now, ct);
        await _unitOfWork.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return new AuthMessageResponse("Đổi mật khẩu thành công.");
    }

    public async Task<AuthMessageResponse> ResetPasswordAsync(ResetPasswordRequest request, CancellationToken ct = default)
    {
        AuthInputValidator.Validate(request);
        await using var transaction = await _accounts.BeginTransactionAsync(ct);
        OtpCode otp = await _otp.GetVerifiedForUpdateAsync(request.VerificationToken!, OtpPurpose.ResetPassword, ct);
        var user = await _accounts.GetByEmailForUpdateAsync(otp.Email, ct);
        if (user is null || user.Id != otp.UserId || user.Status != AccountStatusCodes.Active)
        {
            throw EmailOtpService.InvalidProof();
        }

        DateTime now = _clock.GetUtcNow().UtcDateTime;
        user.PasswordHash = _passwords.Hash(user, request.NewPassword!);
        user.MustChangePassword = false;
        user.FailedLoginCount = 0;
        user.LoginLockedUntil = null;
        otp.ConsumedAt = now;
        await _sessions.RevokeActiveAsync(user.Id, null, now, ct);
        await _unitOfWork.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return new AuthMessageResponse("Đặt lại mật khẩu thành công. Vui lòng đăng nhập.");
    }

    public async Task<AuthUserDto> GetMeAsync(int userId, CancellationToken ct = default)
    {
        var account = await _accounts.GetIdentityAsync(userId, ct) ?? throw InvalidSession();
        string[] permissions = await _accounts.GetPermissionsAsync(account.RoleId, account.RoleCode, ct);
        return new AuthUserDto(account.Id, account.Email, account.FullName, account.Phone, account.RoleCode,
            account.MemberCode, account.MustChangePassword, permissions);
    }

    private async Task<AuthSessionDto> CreateSessionAsync(User user, string? deviceInfo, DateTime now, CancellationToken ct)
    {
        var (session, refreshToken) = AddSession(user, deviceInfo, now);
        await _unitOfWork.SaveChangesAsync(ct);
        var account = await GetMeAsync(user.Id, ct);
        var tokens = IssueTokens(session, refreshToken, account.RoleCode, now);
        return new AuthSessionDto(tokens.AccessToken, tokens.RefreshToken, tokens.ExpiresAt,
            account.MustChangePassword, account, account.Permissions);
    }

    private (RefreshToken Session, string Token) AddSession(User user, string? deviceInfo, DateTime now)
    {
        string token = NewRefreshToken();
        var session = new RefreshToken
        {
            User = user,
            TokenHash = HashRefreshToken(token),
            DeviceInfo = deviceInfo,
            CreatedAt = now,
            ExpiresAt = now.AddDays(_options.RefreshTokenDays)
        };
        _sessions.Add(session);
        return (session, token);
    }

    private RefreshResponse IssueTokens(RefreshToken session, string refreshToken, string role, DateTime now)
    {
        DateTime expiresAt = now.AddMinutes(_options.AccessTokenMinutes);
        if (session.ExpiresAt < expiresAt)
        {
            expiresAt = session.ExpiresAt;
        }

        string accessToken = _tokens.Issue(session.UserId, session.Id, session.TokenHash, role, now, expiresAt);
        return new RefreshResponse(accessToken, refreshToken, expiresAt);
    }

    private async Task<string> AllocateMemberCodeAsync(CancellationToken ct)
    {
        await _accounts.LockMemberCodeAllocationAsync(ct);
        for (int attempt = 0; attempt < 32; attempt++)
        {
            int number = RandomNumberGenerator.GetInt32(1, 1_000_000);
            string code = "M" + number.ToString("D6", CultureInfo.InvariantCulture);
            if (!await _accounts.MemberCodeExistsAsync(code, ct))
            {
                return code;
            }
        }

        throw new AuthException(503, "MEMBER_CODE_UNAVAILABLE", "Chưa thể tạo mã thành viên, vui lòng thử lại sau.");
    }

    private static string HashRefreshToken(string token)
    {
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    }

    private static string NewRefreshToken()
    {
        return Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    }

    private static User RequireActive(User? user)
    {
        if (user?.Status != AccountStatusCodes.Active)
        {
            throw InvalidSession();
        }

        return user;
    }

    private static RefreshToken RequireCurrentSession(RefreshToken? session, DateTime now)
    {
        if (session is null || session.RevokedAt is not null || session.ExpiresAt <= now)
        {
            throw InvalidSession();
        }

        return session;
    }

    private static AuthException InvalidCredentials()
    {
        return new AuthException(401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.");
    }

    private static AuthException InvalidSession()
    {
        return new AuthException(401, "UNAUTHORIZED", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
    }

    private static AuthException LoginTemporarilyLocked(DateTime until, DateTime now, bool justLocked = false)
    {
        int minutes = (int)Math.Ceiling((until - now).TotalMinutes);
        int seconds = (int)Math.Ceiling((until - now).TotalSeconds);
        string message = justLocked
            ? $"Bạn đã nhập sai quá số lần cho phép. Vui lòng thử lại sau {minutes} phút."
            : $"Tài khoản tạm khóa đăng nhập, vui lòng thử lại sau {minutes} phút.";
        return new AuthException(423, "ACCOUNT_TEMP_LOCKED", message, retryAfterSeconds: seconds);
    }
}
