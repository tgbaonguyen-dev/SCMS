using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Data;
using SCMS.Data.Common;

namespace SCMS.Tests;

public class UnitOfWorkRegistrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public void UnitOfWorkIsTheScopedDbContext()
    {
        using var scope = factory.Services.CreateScope();

        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        Assert.Same(dbContext, unitOfWork);
    }
}
