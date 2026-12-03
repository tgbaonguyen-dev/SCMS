using System.Security.Claims;
using SCMS.Business.Common.Auth;

namespace SCMS.Api.Auth;

/// <summary>
/// Resolves current user from HttpContext JWT claims, with an explicit Development fallback
/// using X-Dev-User-Id / X-Dev-User-Role headers (defaulting to seeded manager id=1) until JWT auth merges.
/// </summary>
public class HttpCurrentUserAccessor : ICurrentUserAccessor
{
    private readonly IHttpContextAccessor _httpContextAccessor;
    private readonly IHostEnvironment _environment;

    public HttpCurrentUserAccessor(
        IHttpContextAccessor httpContextAccessor,
        IHostEnvironment environment)
    {
        _httpContextAccessor = httpContextAccessor;
        _environment = environment;
    }

    public int UserId
    {
        get
        {
            HttpContext? ctx = _httpContextAccessor.HttpContext;
            if (ctx == null)
            {
                return 1;
            }

            string? claimValue = ctx.User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? ctx.User.FindFirstValue("sub");

            if (int.TryParse(claimValue, out int parsedClaimId) && parsedClaimId > 0)
            {
                return parsedClaimId;
            }

            // TODO: remove Development header fallback once JWT authentication middleware is merged.
            if (_environment.IsDevelopment() &&
                ctx.Request.Headers.TryGetValue("X-Dev-User-Id", out var headerValues) &&
                int.TryParse(headerValues.FirstOrDefault(), out int parsedHeaderId) &&
                parsedHeaderId > 0)
            {
                return parsedHeaderId;
            }

            return 1;
        }
    }

    public string RoleCode
    {
        get
        {
            HttpContext? ctx = _httpContextAccessor.HttpContext;
            if (ctx == null)
            {
                return "MANAGER";
            }

            string? roleClaim = ctx.User.FindFirstValue(ClaimTypes.Role)
                ?? ctx.User.FindFirstValue("role");

            if (!string.IsNullOrWhiteSpace(roleClaim))
            {
                return roleClaim.Trim().ToUpperInvariant();
            }

            // TODO: remove Development header fallback once JWT authentication middleware is merged.
            if (_environment.IsDevelopment() &&
                ctx.Request.Headers.TryGetValue("X-Dev-User-Role", out var headerValues))
            {
                string? rawRole = headerValues.FirstOrDefault();
                if (!string.IsNullOrWhiteSpace(rawRole))
                {
                    return rawRole.Trim().ToUpperInvariant();
                }
            }

            return "MANAGER";
        }
    }

    public bool IsAuthenticated
    {
        get
        {
            HttpContext? ctx = _httpContextAccessor.HttpContext;
            if (ctx?.User?.Identity?.IsAuthenticated == true)
            {
                return true;
            }

            return _environment.IsDevelopment();
        }
    }
}
