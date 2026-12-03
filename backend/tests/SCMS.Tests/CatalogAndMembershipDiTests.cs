using FluentValidation;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Business.Services.Catalog.Courses;
using SCMS.Business.Services.Catalog.Equipments;
using SCMS.Business.Services.Catalog.Rooms;
using SCMS.Business.Services.Catalog.Sports;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.MembershipPlans;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Membership;
namespace SCMS.Tests;

public class CatalogAndMembershipDiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public CatalogAndMembershipDiTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public void CatalogAndMembershipServicesAndValidatorsResolveFromDi()
    {
        using var scope = _factory.Services.CreateScope();
        var sp = scope.ServiceProvider;

        Assert.NotNull(sp.GetRequiredService<ISportRepository>());
        Assert.NotNull(sp.GetRequiredService<IEquipmentRepository>());
        Assert.NotNull(sp.GetRequiredService<IRoomRepository>());
        Assert.NotNull(sp.GetRequiredService<ICourseRepository>());
        Assert.NotNull(sp.GetRequiredService<IMembershipPlanRepository>());

        Assert.NotNull(sp.GetRequiredService<ISportService>());
        Assert.NotNull(sp.GetRequiredService<IEquipmentService>());
        Assert.NotNull(sp.GetRequiredService<IRoomService>());
        Assert.NotNull(sp.GetRequiredService<ICourseService>());
        Assert.NotNull(sp.GetRequiredService<IMembershipPlanService>());

        Assert.NotNull(sp.GetRequiredService<IValidator<CreateSportRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateSportRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateEquipmentRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateEquipmentRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateRoomRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateRoomRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<SyncRoomEquipmentRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateCourseRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateCourseRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateMembershipPlanRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateMembershipPlanRequest>>());
    }
}
