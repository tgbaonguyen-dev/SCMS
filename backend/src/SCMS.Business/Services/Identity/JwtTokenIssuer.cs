using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace SCMS.Business.Services.Identity;

public sealed class JwtTokenIssuer
{
    public const string UserIdClaim = JwtRegisteredClaimNames.Sub;
    public const string SessionIdClaim = JwtRegisteredClaimNames.Sid;
    public const string SessionVersionClaim = "session_ver";
    public const string RoleClaim = "role";
    public const int SessionVersionLength = 32;

    private readonly JwtOptions _options;
    private readonly SymmetricSecurityKey _key;
    private readonly JwtSecurityTokenHandler _handler = new JwtSecurityTokenHandler();

    public JwtTokenIssuer(IOptions<JwtOptions> options)
    {
        _options = options.Value;
        _key = new SymmetricSecurityKey(Convert.FromBase64String(_options.SigningKey));
    }

    public byte[] CreateOtpHashKey()
    {
        return HMACSHA256.HashData(_key.Key, Encoding.UTF8.GetBytes("SCMS.Identity.EmailOtp.v1"));
    }

    public TokenValidationParameters CreateValidationParameters()
    {
        return new TokenValidationParameters
        {
            ValidIssuer = _options.Issuer,
            ValidAudience = _options.Audience,
            IssuerSigningKey = _key,
            ValidateIssuerSigningKey = true,
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero,
            NameClaimType = UserIdClaim,
            RoleClaimType = RoleClaim
        };
    }

    public string Issue(int userId, long sessionId, string tokenHash, string roleCode, DateTime now, DateTime expiresAt)
    {
        var claims = new[]
        {
            new Claim(UserIdClaim, userId.ToString(CultureInfo.InvariantCulture)),
            new Claim(SessionIdClaim, sessionId.ToString(CultureInfo.InvariantCulture)),
            new Claim(SessionVersionClaim, tokenHash[..SessionVersionLength]),
            new Claim(RoleClaim, roleCode)
        };
        var token = new JwtSecurityToken(
            _options.Issuer, _options.Audience, claims, now, expiresAt,
            new SigningCredentials(_key, SecurityAlgorithms.HmacSha256));
        return _handler.WriteToken(token);
    }

    public static bool HasValidKey(string? signingKey)
    {
        if (string.IsNullOrWhiteSpace(signingKey))
        {
            return false;
        }

        return Convert.TryFromBase64String(signingKey, new byte[signingKey.Length], out int count) && count >= 32;
    }

    public static bool MatchesSessionVersion(string tokenHash, string version)
    {
        if (string.IsNullOrEmpty(tokenHash) || version.Length != SessionVersionLength || tokenHash.Length < SessionVersionLength)
        {
            return false;
        }

        byte[] expected = Encoding.UTF8.GetBytes(tokenHash[..SessionVersionLength]);
        byte[] actual = Encoding.UTF8.GetBytes(version);
        return expected.Length == actual.Length && CryptographicOperations.FixedTimeEquals(expected, actual);
    }
}
