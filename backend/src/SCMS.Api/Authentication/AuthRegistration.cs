using System.Globalization;
using System.Security.Cryptography;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Business.Services.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Api.Authentication;

internal static class AuthRegistration
{
    public const string LoginLimit = "AuthLogin";
    public const string OtpLimit = "AuthOtp";
    public const string ChangePasswordLimit = "AuthChangePassword";
    public const string UploadLimit = "Uploads";
    public const string AiLimit = "ai";
    public const string PaymentWebhookLimit = "payment-webhook";
    public const string PaymentQrLimit = "payment-qr";

    public static void AddAuthSecurity(
        this IServiceCollection services, IConfiguration configuration, IWebHostEnvironment environment)
    {
        if (environment.IsDevelopment() && configuration["Email:Mode"] == Email.EmailOptions.Pickup)
        {
            services.AddSingleton<IDataProtectionProvider, EphemeralDataProtectionProvider>();
        }
        else
        {
            IDataProtectionBuilder dataProtection = services.AddDataProtection().SetApplicationName("SCMS");
            string? keysPath = configuration["DataProtection:KeysPath"];
            if (!string.IsNullOrWhiteSpace(keysPath))
            {
                Directory.CreateDirectory(keysPath);
                dataProtection.PersistKeysToFileSystem(new DirectoryInfo(keysPath));
            }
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
        services.AddSingleton<IAuthorizationPolicyProvider, PermissionAuthorizationPolicyProvider>();
        services.AddScoped<IAuthorizationHandler, PermissionAuthorizationHandler>();

        // Single rate limiter registration covering both Auth policies and the AI Gemini quota guard.
        int aiRpm = int.TryParse(configuration["Gemini:MaxRequestsPerMinute"], out int parsedRpm) && parsedRpm > 0
            ? parsedRpm
            : 4;

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(LoginLimit, context => PerIp(context, 30));
            options.AddPolicy(OtpLimit, context => PerIp(context, 60));
            options.AddPolicy(PaymentWebhookLimit, context => PerIp(context, 120));
            options.AddPolicy(PaymentQrLimit, context =>
                context.User.IsInRole(RoleCodes.Manager) || context.User.IsInRole(RoleCodes.Receptionist)
                    ? RateLimitPartition.GetNoLimiter("desk") : PerUserOrIp(context, 30));
            options.AddPolicy(ChangePasswordLimit, context => PerUserOrIp(context, 10));
            options.AddPolicy(UploadLimit, context => PerUserOrIp(context, 15));
            options.AddFixedWindowLimiter(AiLimit, limiter =>
            {
                limiter.PermitLimit = aiRpm;
                limiter.Window = TimeSpan.FromMinutes(1);
                limiter.QueueLimit = 0;
            });
            options.OnRejected = (context, _) =>
            {
                int? retryAfter = null;
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out TimeSpan retry))
                {
                    retryAfter = (int)Math.Ceiling(retry.TotalSeconds);
                    context.HttpContext.Response.Headers.RetryAfter = retryAfter.Value.ToString(CultureInfo.InvariantCulture);
                }

                string? policyName = context.HttpContext.GetEndpoint()
                    ?.Metadata.GetMetadata<EnableRateLimitingAttribute>()
                    ?.PolicyName;

                if (policyName == AiLimit)
                {
                    return new ValueTask(SessionBearerEvents.WriteAsync(
                        context.HttpContext,
                        StatusCodes.Status429TooManyRequests,
                        "RATE_LIMIT_EXCEEDED",
                        $"Hệ thống AI giới hạn tối đa {aiRpm} lượt/phút để tránh quá tải API key. Vui lòng thử lại sau ít giây.",
                        retryAfter));
                }

                return new ValueTask(SessionBearerEvents.WriteAsync(
                    context.HttpContext,
                    StatusCodes.Status429TooManyRequests,
                    "TOO_MANY_REQUESTS",
                    "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.",
                    retryAfter));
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

    private static RateLimitPartition<string> PerUserOrIp(HttpContext context, int limit)
    {
        string? sub = context.User.FindFirst(JwtTokenIssuer.UserIdClaim)?.Value;
        string key = !string.IsNullOrWhiteSpace(sub)
            ? "user:" + sub
            : "ip:" + (context.Connection.RemoteIpAddress?.ToString() ?? "unknown");

        return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = limit,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0
        });
    }
}
