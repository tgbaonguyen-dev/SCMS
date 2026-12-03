using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using SCMS.Api.Middleware;
using SCMS.Business.Services.Identity;
using SCMS.Data.Repositories.Identity;

namespace SCMS.Api.Authentication;

internal sealed class SessionBearerEvents : JwtBearerEvents
{
    internal const string MustChangePasswordClaim = "scms:must_change_password";

    private readonly SessionRepository _sessions;
    private readonly TimeProvider _clock;

    public SessionBearerEvents(SessionRepository sessions, TimeProvider clock)
    {
        _sessions = sessions;
        _clock = clock;
    }

    public override async Task TokenValidated(TokenValidatedContext context)
    {
        if (!AuthRequestIdentity.TryRead(context.Principal, out var identity))
        {
            context.Fail("The access token does not identify a session.");
            return;
        }

        var endpoint = context.HttpContext.GetEndpoint();
        if (endpoint?.Metadata.GetMetadata<AllowTemporaryPasswordAttribute>()?.AllowRevokedSession == true)
        {
            // Logout may be repeated using the original signed credentials.
            return;
        }

        SessionIdentity? session = await _sessions.GetIdentityAsync(
            identity.UserId, identity.SessionId, _clock.GetUtcNow().UtcDateTime, context.HttpContext.RequestAborted);
        if (session is null ||
            !JwtTokenIssuer.MatchesSessionVersion(session.TokenHash, identity.SessionVersion) ||
            context.Principal?.FindFirstValue(JwtTokenIssuer.RoleClaim) != session.RoleCode)
        {
            context.Fail("The session is no longer active.");
            return;
        }

        if (session.MustChangePassword && context.Principal.Identity is ClaimsIdentity claims)
        {
            claims.AddClaim(new Claim(MustChangePasswordClaim, "true"));
        }
    }

    public override Task Challenge(JwtBearerChallengeContext context)
    {
        context.HandleResponse();
        context.Response.Headers.WWWAuthenticate = "Bearer";
        return WriteAsync(context.HttpContext, StatusCodes.Status401Unauthorized,
            "UNAUTHORIZED", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
    }

    public override Task Forbidden(ForbiddenContext context)
    {
        return WriteAsync(context.HttpContext, StatusCodes.Status403Forbidden,
            "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này.");
    }

    internal static Task WriteAsync(HttpContext context, int status, string code, string message, int? retryAfter = null)
    {
        context.Response.StatusCode = status;
        return context.Response.WriteAsJsonAsync(new ErrorResponse
        {
            Code = code,
            Message = message,
            TraceId = context.TraceIdentifier,
            RetryAfterSeconds = retryAfter
        }, context.RequestAborted);
    }
}
