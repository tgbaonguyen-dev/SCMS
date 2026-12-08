using System.Globalization;
using System.Security.Claims;
using SCMS.Business.Common.Auth;

namespace SCMS.Api.Auth;

/// <summary>
/// Resolves the authenticated user strictly from verified JWT claims on HttpContext.User.
/// Unauthenticated requests never fall back to a default user or role.
/// </summary>
public class HttpCurrentUserAccessor : ICurrentUserAccessor
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public HttpCurrentUserAccessor(IHttpContextAccessor httpContextAccessor)
    {
        _httpContextAccessor = httpContextAccessor;
    }

    public int UserId
    {
        get
        {
            HttpContext? ctx = _httpContextAccessor.HttpContext;
            if (ctx?.User?.Identity?.IsAuthenticated != true)
            {
                return 0;
            }

            string? claimValue = ctx.User.FindFirstValue("sub")
                ?? ctx.User.FindFirstValue(ClaimTypes.NameIdentifier);

            return int.TryParse(claimValue, NumberStyles.None, CultureInfo.InvariantCulture, out int userId) && userId > 0
                ? userId
                : 0;
        }
    }

    public string RoleCode
    {
        get
        {
            HttpContext? ctx = _httpContextAccessor.HttpContext;
            if (ctx?.User?.Identity?.IsAuthenticated != true)
            {
                return string.Empty;
            }

            string? roleClaim = ctx.User.FindFirstValue("role")
                ?? ctx.User.FindFirstValue(ClaimTypes.Role);

            return string.IsNullOrWhiteSpace(roleClaim)
                ? string.Empty
                : roleClaim.Trim().ToUpperInvariant();
        }
    }

    public bool IsAuthenticated => _httpContextAccessor.HttpContext?.User?.Identity?.IsAuthenticated == true;
}
