using System.Globalization;
using System.Security.Cryptography;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Business.Services.Identity;

namespace SCMS.Api.Authentication;

internal static class AuthRegistration
{
    public const string LoginLimit = "AuthLogin";
    public const string OtpLimit = "AuthOtp";

    public static void AddAuthSecurity(
        this IServiceCollection services, IConfiguration configuration, IWebHostEnvironment environment)
    {
        if (environment.IsDevelopment() && configuration["Email:Mode"] == Email.EmailOptions.Pickup)
        {
            services.AddSingleton<IDataProtectionProvider, EphemeralDataProtectionProvider>();
        }
        else
        {
            services.AddDataProtection().SetApplicationName("SCMS");
        }
        services.PostConfigure<JwtOptions>(options =>
        {
            if (environment.IsDevelopment() && string.IsNullOrWhiteSpace(options.SigningKey))
            {
                options.SigningKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
            }
        });
        services.AddOptions<JwtOptions>()
            .Validate(options => JwtTokenIssuer.HasValidKey(options.SigningKey),
                "Jwt:SigningKey must be a base64-encoded secret of at least 32 bytes.")
            .Validate(options => !string.IsNullOrWhiteSpace(options.Issuer) && !string.IsNullOrWhiteSpace(options.Audience) &&
                options.AccessTokenMinutes is > 0 and <= 1440 && options.RefreshTokenDays is > 0 and <= 365,
                "JWT issuer, audience and token lifetimes are invalid.")
            .ValidateOnStart();

        services.AddScoped<SessionBearerEvents>();
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
            .Configure<JwtTokenIssuer>((options, issuer) =>
            {
                options.MapInboundClaims = false;
                options.TokenValidationParameters = issuer.CreateValidationParameters();
                options.EventsType = typeof(SessionBearerEvents);
            });
        services.AddAuthorization();

        services.AddRateLimiter(options =>
        {
            options.AddPolicy(LoginLimit, context => PerIp(context, 30));
            options.AddPolicy(OtpLimit, context => PerIp(context, 60));
            options.OnRejected = (context, _) =>
            {
                int? retryAfter = null;
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out TimeSpan retry))
                {
                    retryAfter = (int)Math.Ceiling(retry.TotalSeconds);
                    context.HttpContext.Response.Headers.RetryAfter = retryAfter.Value.ToString(CultureInfo.InvariantCulture);
                }

                return new ValueTask(SessionBearerEvents.WriteAsync(context.HttpContext, StatusCodes.Status429TooManyRequests,
                    "TOO_MANY_REQUESTS", "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.", retryAfter));
            };
        });
    }

    private static RateLimitPartition<string> PerIp(HttpContext context, int limit)
    {
        string ip = context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(ip, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = limit,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0
        });
    }
}
