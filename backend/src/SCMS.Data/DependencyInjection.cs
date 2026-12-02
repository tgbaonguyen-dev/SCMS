using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Identity;

namespace SCMS.Data;

public static class DependencyInjection
{
    /// <summary>Registers the database and repositories.</summary>
    public static IServiceCollection AddData(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddDbContext<AppDbContext>(options => options.UseNpgsql(configuration.GetConnectionString("Default")));

        // IUnitOfWork is the same AppDbContext object, so all repositories
        // in one request share it and SaveChangesAsync saves everything at once.
        services.AddScoped<IUnitOfWork>(provider => provider.GetRequiredService<AppDbContext>());

        // Health check used by /health/ready: can we open a connection to the database?
        services.AddHealthChecks().AddDbContextCheck<AppDbContext>(name: "database", tags: new[] { "ready" });

        services.AddScoped<AccountRepository>();
        services.AddScoped<OtpRepository>();
        services.AddScoped<SessionRepository>();

        return services;
    }
}
