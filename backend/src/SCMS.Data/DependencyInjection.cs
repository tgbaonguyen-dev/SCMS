using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Membership;
using SCMS.Data.Repositories.Notifications;
using SCMS.Data.Repositories.Payments;
using SCMS.Data.Repositories.Profiles;
using SCMS.Data.Repositories.Public;
using SCMS.Data.Repositories.Reporting;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Data.Repositories.Support;
using SCMS.Data.Repositories.Training;
using IdentityRepositories = SCMS.Data.Repositories.Identity;
using SchedulingRepositories = SCMS.Data.Repositories.Scheduling;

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

        // Identity repositories
        services.AddScoped<IdentityRepositories.RolePermissionRepository>();
        services.AddScoped<IdentityRepositories.AccountRepository>();
        services.AddScoped<IdentityRepositories.OtpRepository>();
        services.AddScoped<IdentityRepositories.SessionRepository>();

        // Catalog repositories
        services.AddScoped<ISportRepository, SportRepository>();
        services.AddScoped(typeof(ICatalogOptionRepository<>), typeof(CatalogOptionRepository<>));
        services.AddScoped<IEquipmentRepository, EquipmentRepository>();
        services.AddScoped<IRoomRepository, RoomRepository>();
        services.AddScoped<ICourseRepository, CourseRepository>();
        services.AddScoped<IRoomClosureRepository, RoomClosureRepository>();
        services.AddScoped<IHolidayClosureRepository, HolidayClosureRepository>();

        // Membership repositories
        services.AddScoped<IMembershipPlanRepository, MembershipPlanRepository>();
        services.AddScoped<IMembershipRepository, MembershipRepository>();
        services.AddScoped<ICheckInRepository, CheckInRepository>();

        // Scheduling repositories
        services.AddScoped<IClassRepository, ClassRepository>();
        services.AddScoped<ISessionRepository, SchedulingRepositories.SessionRepository>();
        services.AddScoped<IEnrollmentRepository, EnrollmentRepository>();

        // Support repositories
        services.AddScoped<ISupportTicketRepository, SupportTicketRepository>();

        // Public, Profiles & Notifications repositories
        services.AddScoped<IPublicPortalRepository, PublicPortalRepository>();
        services.AddScoped<IProfileRepository, ProfileRepository>();
        services.AddScoped<INotificationRepository, NotificationRepository>();
        services.AddScoped<NotificationRepository>();
        services.AddScoped<ScheduledOperationsRepository>();

        // Payment repositories
        services.AddScoped<IPaymentRepository, PaymentRepository>();
        services.AddScoped<ReportingRepository>();
        services.AddScoped<Repositories.Audit.AuditLogRepository>();
        services.AddScoped<Repositories.Audit.SystemSettingsRepository>();

        // Training repositories
        services.AddScoped<ITrainingCoreRepository, TrainingCoreRepository>();
        services.AddScoped<ITrainingExtendedRepository, TrainingExtendedRepository>();

        return services;
    }
}
