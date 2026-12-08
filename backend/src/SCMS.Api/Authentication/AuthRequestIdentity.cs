using System.Globalization;
using System.Security.Claims;
using SCMS.Business.Services.Identity;

namespace SCMS.Api.Authentication;

internal readonly record struct AuthRequestIdentity(int UserId, long SessionId, string SessionVersion)
{
    public static bool TryRead(ClaimsPrincipal? user, out AuthRequestIdentity identity)
    {
        identity = default;
        string? version = user?.FindFirstValue(JwtTokenIssuer.SessionVersionClaim);
        if (!int.TryParse(user?.FindFirstValue(JwtTokenIssuer.UserIdClaim), NumberStyles.None,
                CultureInfo.InvariantCulture, out int userId) ||
            !long.TryParse(user?.FindFirstValue(JwtTokenIssuer.SessionIdClaim), NumberStyles.None,
                CultureInfo.InvariantCulture, out long sessionId) ||
            userId <= 0 || sessionId <= 0 || version?.Length != JwtTokenIssuer.SessionVersionLength)
        {
            return false;
        }

        identity = new AuthRequestIdentity(userId, sessionId, version);
        return true;
    }

    public static AuthRequestIdentity Read(ClaimsPrincipal user)
    {
        if (!TryRead(user, out var identity))
        {
            throw new AuthException(401, "UNAUTHORIZED", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
        }

        return identity;
    }
}
