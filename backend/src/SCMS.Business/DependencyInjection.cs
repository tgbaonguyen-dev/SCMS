using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Business.Services.Identity;
using SCMS.Data;

namespace SCMS.Business;

public static class DependencyInjection
{
    /// <summary>Registers services and the data layer they use.</summary>
    public static IServiceCollection AddBusiness(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddData(configuration);

        services.Configure<JwtOptions>(configuration.GetSection("Jwt"));
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<AuthPasswordHasher>();
        services.AddSingleton<JwtTokenIssuer>();
        services.AddScoped<AuthService>();
        services.AddScoped<EmailOtpService>();

        return services;
    }
}
