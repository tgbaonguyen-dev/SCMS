using Microsoft.AspNetCore.Authorization;

namespace SCMS.Api.Authentication;

internal sealed class TemporaryPasswordMiddleware
{
    private readonly RequestDelegate _next;

    public TemporaryPasswordMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public Task InvokeAsync(HttpContext context)
    {
        var endpoint = context.GetEndpoint();
        if (endpoint is not null &&
            endpoint.Metadata.GetMetadata<IAllowAnonymous>() is null &&
            endpoint.Metadata.GetMetadata<AllowTemporaryPasswordAttribute>() is null &&
            context.User.HasClaim(SessionBearerEvents.MustChangePasswordClaim, "true"))
        {
            return SessionBearerEvents.WriteAsync(context, StatusCodes.Status403Forbidden,
                "PASSWORD_CHANGE_REQUIRED", "Bạn cần đổi mật khẩu tạm trước khi tiếp tục.");
        }

        return _next(context);
    }
}
