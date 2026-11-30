using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Data;

namespace SCMS.Business;

public static class DependencyInjection
{
    /// <summary>Registers business services and everything they depend on in the data layer.</summary>
    public static IServiceCollection AddBusiness(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddData(configuration);

        return services;
    }
}
