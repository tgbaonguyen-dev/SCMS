using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Data.Common;

namespace SCMS.Data;

public static class DependencyInjection
{
    /// <summary>Registers the database and repositories.</summary>
    public static IServiceCollection AddData(this IServiceCollection services, IConfiguration configuration)
    {
        string? connectionString = configuration.GetConnectionString("Default");

        services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString));

        // IUnitOfWork is the same AppDbContext object, so all repositories
        // in one request share it and SaveChangesAsync saves everything at once.
        services.AddScoped<IUnitOfWork>(provider => provider.GetRequiredService<AppDbContext>());

        // Register repositories here, for example:
        // services.AddScoped<IRoomRepository, RoomRepository>();

        return services;
    }
}
