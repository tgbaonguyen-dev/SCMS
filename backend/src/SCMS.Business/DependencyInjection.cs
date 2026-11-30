using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Data;

namespace SCMS.Business;

public static class DependencyInjection
{
    /// <summary>Registers services and the data layer they use.</summary>
    public static IServiceCollection AddBusiness(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddData(configuration);

        // Register services here, for example:
        // services.AddScoped<IRoomService, RoomService>();

        return services;
    }
}
