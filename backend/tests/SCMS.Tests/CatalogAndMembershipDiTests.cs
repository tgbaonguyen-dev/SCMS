using FluentValidation;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;
using SCMS.Business.Services.Catalog.Closures;
using SCMS.Business.Services.Catalog.Courses;
using SCMS.Business.Services.Catalog.Equipments;
using SCMS.Business.Services.Catalog.Rooms;
using SCMS.Business.Services.Catalog.Sports;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.MembershipPlans;
using SCMS.Business.Services.Membership.Memberships;
using SCMS.Business.Services.Profiles;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Business.Services.Scheduling.Enrollments;
using SCMS.Business.Services.Scheduling.Sessions;
using SCMS.Business.Services.Support;
using SCMS.Business.Services.Training.Core;
using SCMS.Business.Services.Training.Extended;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Membership;
using SCMS.Data.Repositories.Notifications;
using SCMS.Data.Repositories.Profiles;
using SCMS.Data.Repositories.Public;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Data.Repositories.Support;
using SCMS.Data.Repositories.Training;

namespace SCMS.Tests;

public class CatalogAndMembershipDiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public CatalogAndMembershipDiTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public void AllDomainRepositoriesServicesAndValidatorsResolveFromDi()
    {
        using var scope = _factory.Services.CreateScope();
        var sp = scope.ServiceProvider;

        Assert.NotNull(sp.GetRequiredService<ICurrentUserAccessor>());
        Assert.NotNull(sp.GetRequiredService<IAiClient>());

        Assert.NotNull(sp.GetRequiredService<ISportRepository>());
        Assert.NotNull(sp.GetRequiredService<IEquipmentRepository>());
        Assert.NotNull(sp.GetRequiredService<IRoomRepository>());
        Assert.NotNull(sp.GetRequiredService<ICourseRepository>());
        Assert.NotNull(sp.GetRequiredService<IRoomClosureRepository>());
        Assert.NotNull(sp.GetRequiredService<IHolidayClosureRepository>());
        Assert.NotNull(sp.GetRequiredService<IMembershipPlanRepository>());
        Assert.NotNull(sp.GetRequiredService<IMembershipRepository>());
        Assert.NotNull(sp.GetRequiredService<ICheckInRepository>());
        Assert.NotNull(sp.GetRequiredService<IClassRepository>());
        Assert.NotNull(sp.GetRequiredService<ISessionRepository>());
        Assert.NotNull(sp.GetRequiredService<IEnrollmentRepository>());
        Assert.NotNull(sp.GetRequiredService<ISupportTicketRepository>());
        Assert.NotNull(sp.GetRequiredService<IPublicPortalRepository>());
        Assert.NotNull(sp.GetRequiredService<IProfileRepository>());
        Assert.NotNull(sp.GetRequiredService<INotificationRepository>());
        Assert.NotNull(sp.GetRequiredService<ITrainingCoreRepository>());
        Assert.NotNull(sp.GetRequiredService<ITrainingExtendedRepository>());

        Assert.NotNull(sp.GetRequiredService<ISportService>());
        Assert.NotNull(sp.GetRequiredService<IEquipmentService>());
        Assert.NotNull(sp.GetRequiredService<IRoomService>());
        Assert.NotNull(sp.GetRequiredService<ICourseService>());
        Assert.NotNull(sp.GetRequiredService<IRoomClosureService>());
        Assert.NotNull(sp.GetRequiredService<IHolidayClosureService>());
        Assert.NotNull(sp.GetRequiredService<IMembershipPlanService>());
        Assert.NotNull(sp.GetRequiredService<IMembershipService>());
        Assert.NotNull(sp.GetRequiredService<ICheckInService>());
        Assert.NotNull(sp.GetRequiredService<IClassService>());
        Assert.NotNull(sp.GetRequiredService<ISessionService>());
        Assert.NotNull(sp.GetRequiredService<IEnrollmentService>());
        Assert.NotNull(sp.GetRequiredService<ISupportTicketService>());
        Assert.NotNull(sp.GetRequiredService<IPublicPortalService>());
        Assert.NotNull(sp.GetRequiredService<IProfileService>());
        Assert.NotNull(sp.GetRequiredService<INotificationService>());
        Assert.NotNull(sp.GetRequiredService<ITrainingCoreService>());
        Assert.NotNull(sp.GetRequiredService<ITrainingExtendedService>());

        Assert.NotNull(sp.GetRequiredService<IValidator<CreateSportRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateSportRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateEquipmentRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateEquipmentRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateRoomRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateRoomRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<SyncRoomEquipmentRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateCourseRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateCourseRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateRoomClosureRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateHolidayClosureRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateClassRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<RescheduleSessionRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateEnrollmentRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateMembershipPlanRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<AdjustMembershipDaysRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateSupportTicketRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateMemberProfileRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<UpdateCoachProfileRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<CreateTrainingPlanRequest>>());
        Assert.NotNull(sp.GetRequiredService<IValidator<SaveBodyMeasurementRequest>>());
    }
}
