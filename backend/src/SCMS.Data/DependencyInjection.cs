using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Data.Common;

namespace SCMS.Data;

public static class DependencyInjection
{
    /// <summary>Registers the database context, the unit of work and repositories.</summary>
    public static IServiceCollection AddData(this IServiceCollection services, IConfiguration configuration)
    {
        // The connection string is read when the context is first created,
        // so the app can start (e.g. /health, tests) without a database.
        services.AddDbContext<AppDbContext>(options => options.UseNpgsql(
            configuration.GetConnectionString("Default")
                ?? throw new InvalidOperationException("Connection string 'Default' is not configured.")));

        // Same scoped instance as AppDbContext: one save per request.
        services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<AppDbContext>());

        return services;
    }
}
