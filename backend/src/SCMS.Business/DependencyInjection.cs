using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;
using SCMS.Business.Services.Catalog;
using SCMS.Business.Services.Catalog.Closures;
using SCMS.Business.Services.Catalog.Courses;
using SCMS.Business.Services.Catalog.Equipments;
using SCMS.Business.Services.Catalog.Rooms;
using SCMS.Business.Services.Catalog.Sports;
using SCMS.Business.Services.Identity;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Membership.CheckIns;
using SCMS.Business.Services.Membership.MembershipPlans;
using SCMS.Business.Services.Membership.Memberships;
using SCMS.Business.Services.Notifications;
using SCMS.Business.Services.Payments;
using SCMS.Business.Services.Profiles;
using SCMS.Business.Services.Public;
using SCMS.Business.Services.Reporting;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Business.Services.Scheduling.Enrollments;
using SCMS.Business.Services.Scheduling.Sessions;
using SCMS.Business.Services.Support;
using SCMS.Business.Services.Training.Core;
using SCMS.Business.Services.Training.Extended;
using SCMS.Data;

namespace SCMS.Business;

public static class DependencyInjection
{
    /// <summary>Registers services and the data layer they use.</summary>
    public static IServiceCollection AddBusiness(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddData(configuration);
        ValidatorOptions.Global.DefaultRuleLevelCascadeMode = CascadeMode.Stop;
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly);

        // Identity & authentication services
        services.AddMemoryCache();
        services.AddScoped<IPermissionChecker, PermissionChecker>();
        services.AddScoped<RolePermissionService>();
        services.Configure<JwtOptions>(configuration.GetSection("Jwt"));
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<AuthPasswordHasher>();
        services.AddSingleton<JwtTokenIssuer>();
        services.AddScoped<AuthService>();
        services.AddScoped<DeskMemberService>();
        services.AddScoped<StaffManagementService>();
        services.AddScoped<ChangeEmailService>();
        services.AddScoped<EmailOtpService>();

        // Catalog services
        services.AddScoped<ISportService, SportService>();
        services.AddScoped(typeof(CatalogOptionService<>));
        services.AddScoped<IEquipmentService, EquipmentService>();
        services.AddScoped<IRoomService, RoomService>();
        services.AddScoped<ICourseService, CourseService>();
        services.AddScoped<IRoomClosureService, RoomClosureService>();
        services.AddScoped<IHolidayClosureService, HolidayClosureService>();

        // Membership services
        services.AddScoped<IMembershipPlanService, MembershipPlanService>();
        services.AddScoped<IMembershipService, MembershipService>();
        services.AddScoped<ICheckInService, CheckInService>();

        // Scheduling services
        services.AddScoped<IClassService, ClassService>();
        services.AddScoped<ISessionService, SessionService>();
        services.AddScoped<IEnrollmentService, EnrollmentService>();

        // Support services
        services.AddSingleton<SupportTicketChanges>();
        services.AddScoped<ISupportTicketService, SupportTicketService>();

        // Public, Profiles & Notifications services
        services.AddScoped<IPublicPortalService, PublicPortalService>();
        services.AddScoped<IProfileService, ProfileService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<CenterJobs>();

        // Payment services
        services.AddOptions<PayOsOptions>().Bind(configuration.GetSection("PayOs"))
            .Validate(options => !string.Equals(options.Mode, "PayOs", StringComparison.OrdinalIgnoreCase) ||
                (!string.IsNullOrWhiteSpace(options.ClientId) &&
                 !string.IsNullOrWhiteSpace(options.ApiKey) &&
                 !string.IsNullOrWhiteSpace(options.ChecksumKey) &&
                 Uri.TryCreate(options.ReturnUrl, UriKind.Absolute, out _) &&
                 Uri.TryCreate(options.CancelUrl, UriKind.Absolute, out _)),
                "PayOs mode requires client ID, API key, checksum key and absolute return/cancel URLs.")
            .ValidateOnStart();
        if (string.Equals(configuration["PayOs:Mode"], "PayOs", StringComparison.OrdinalIgnoreCase))
        {
            services.AddHttpClient<IPaymentGateway, PayOsGateway>();
        }
        else
        {
            services.AddSingleton<IPaymentGateway, FakePaymentGateway>();
        }
        services.AddScoped<PaymentService>();
        services.AddScoped<IPaymentService>(provider => provider.GetRequiredService<PaymentService>());
        services.AddScoped<PaymentMaintenanceService>();
        services.AddScoped<IReportService, ReportService>();
        services.AddScoped<Services.Audit.AuditLogService>();
        services.AddScoped<Services.Audit.SystemSettingsService>();

        // Training & AI services
        services.AddScoped<ITrainingCoreService, TrainingCoreService>();
        services.AddScoped<ITrainingExtendedService, TrainingExtendedService>();

        // Load Gemini settings from appsettings.json / appsettings.Local.json / User Secrets.
        // If Gemini:ApiKey is empty, automatically use MockAiClient so dev & tests work without a key.
        var geminiOptions = new GeminiOptions
        {
            ApiKey = configuration["Gemini:ApiKey"] ?? string.Empty,
            Model = string.IsNullOrWhiteSpace(configuration["Gemini:Model"])
                ? "gemini-3.5-flash-lite"
                : configuration["Gemini:Model"]!,
            FileSearchStoreName = configuration["Gemini:FileSearchStoreName"] ?? string.Empty,
            TimeoutSeconds = int.TryParse(configuration["Gemini:TimeoutSeconds"], out int seconds) && seconds > 0
                ? seconds
                : 60,
            MaxRequestsPerMinute = int.TryParse(configuration["Gemini:MaxRequestsPerMinute"], out int rpm) && rpm > 0
                ? rpm
                : 4,
            MaxRequestsPerDay = int.TryParse(configuration["Gemini:MaxRequestsPerDay"], out int rpd) && rpd >= 0
                ? rpd
                : 40,
            MinDelayBetweenCallsSeconds = int.TryParse(configuration["Gemini:MinDelayBetweenCallsSeconds"], out int delay) && delay >= 0
                ? delay
                : 5,
            ThinkingLevel = string.IsNullOrWhiteSpace(configuration["Gemini:ThinkingLevel"])
                ? "minimal"
                : configuration["Gemini:ThinkingLevel"]!.Trim().ToLowerInvariant(),
            MaxOutputTokens = int.TryParse(configuration["Gemini:MaxOutputTokens"], out int maxTokens) && maxTokens > 0
                ? maxTokens
                : 2048
        };
        services.AddSingleton(geminiOptions);

        if (string.IsNullOrWhiteSpace(geminiOptions.ApiKey))
        {
            services.AddSingleton<IAiClient, MockAiClient>();
        }
        else
        {
            services.AddSingleton<IAiClient, GeminiAiClient>();
        }

        services.AddTransient<GeminiKnowledgeSyncService>();

        return services;
    }
}
