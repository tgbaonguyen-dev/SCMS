using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using SCMS.Api.Controllers.Scheduling;
using SCMS.Api.Middleware;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Catalog.Closures;
using SCMS.Business.Services.Identity;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Profiles;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Business.Services.Scheduling.Sessions;
using SCMS.Business.Services.Training.Core;
using SCMS.Business.Services.Training.Extended;
using SCMS.Data;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Public;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Data.Repositories.Training;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class BackendAuditHardeningTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _fixture;

    public BackendAuditHardeningTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public async Task GlobalExceptionMiddlewarePreservesCorsHeadersOnError()
    {
        var middleware = new GlobalExceptionMiddleware(
            context =>
            {
                context.Response.Headers["Access-Control-Allow-Origin"] = "http://localhost:5173";
                context.Response.Headers["Access-Control-Allow-Credentials"] = "true";
                context.Response.Headers["Vary"] = "Origin";
                throw new NotFoundException("Không tìm thấy.");
            },
            NullLogger<GlobalExceptionMiddleware>.Instance);

        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        await middleware.InvokeAsync(context);

        Assert.Equal(StatusCodes.Status404NotFound, context.Response.StatusCode);
        Assert.Equal("http://localhost:5173", context.Response.Headers["Access-Control-Allow-Origin"].ToString());
        Assert.Equal("true", context.Response.Headers["Access-Control-Allow-Credentials"].ToString());
        Assert.Equal("Origin", context.Response.Headers["Vary"].ToString());
    }

    [Theory]
    [InlineData(PostgresErrorCodes.CheckViolation, StatusCodes.Status400BadRequest, "BUSINESS_RULE_VIOLATION")]
    [InlineData(PostgresErrorCodes.StringDataRightTruncation, StatusCodes.Status400BadRequest, "VALIDATION_ERROR")]
    public async Task GlobalExceptionMiddlewareMapsPostgresCheckAndTruncationTo400(
        string sqlState,
        int expectedStatus,
        string expectedCode)
    {
        var pgEx = new PostgresException("constraint failed", "ERROR", "ERROR", sqlState);
        var middleware = new GlobalExceptionMiddleware(
            _ => throw new DbUpdateException("db error", pgEx),
            NullLogger<GlobalExceptionMiddleware>.Instance);

        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        await middleware.InvokeAsync(context);

        Assert.Equal(expectedStatus, context.Response.StatusCode);
        context.Response.Body.Position = 0;
        using JsonDocument doc = await JsonDocument.ParseAsync(context.Response.Body);
        Assert.Equal(expectedCode, doc.RootElement.GetProperty("code").GetString());
    }

    [Fact]
    public void EnrollmentsControllerAllowsManagerAndMemberForCancelledClassChoice()
    {
        var method = typeof(EnrollmentsController).GetMethod(nameof(EnrollmentsController.ChooseCancelledClassOption));
        Assert.NotNull(method);

        var authorize = method!.GetCustomAttributes(typeof(Microsoft.AspNetCore.Authorization.AuthorizeAttribute), false)
            .OfType<Microsoft.AspNetCore.Authorization.AuthorizeAttribute>()
            .Single();

        Assert.Contains(RoleCodes.Member, authorize.Roles);
        Assert.Contains(RoleCodes.Manager, authorize.Roles);
    }

    [Fact]
    public void SeededDevPasswordHashVerifiesWithAuthPasswordHasher()
    {
        // Exact hash stored in docs/db/seed-dev.sql for all 6 demo accounts (Kinetra@2026).
        const string seededHash = "AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==";
        var hasher = new AuthPasswordHasher();
        var user = new User { Email = "manager@kinetra.local", PasswordHash = seededHash };

        PasswordVerificationResult result = hasher.Verify(user, "Kinetra@2026");

        Assert.Equal(PasswordVerificationResult.Success, result);
        Assert.Equal(PasswordVerificationResult.Failed, hasher.Verify(user, "WrongPassword1!"));
    }

    [Fact]
    public void ScmsJsonOptionsDeserializesSeededCamelCaseMetricsAndAiExercises()
    {
        const string metricsJson = """[{"name":"Thời gian bơi 100m","value":"2m30s","unit":"phút"}]""";
        const string aiJson = """[{"name":"Plank","setsReps":"3x45s","difficulty":"Beginner","notes":"Giữ lưng thẳng","sourceReference":"HHS 2018"}]""";

        List<SessionResultMetricDto>? metrics = JsonSerializer.Deserialize<List<SessionResultMetricDto>>(
            metricsJson, ScmsJsonOptions.Default);
        var dto = AiRecommendationDto.From(new AiRecommendation
        {
            Id = 1,
            Status = AiStatuses.Done,
            Result = aiJson
        });

        Assert.NotNull(metrics);
        Assert.Single(metrics!);
        Assert.Equal("Thời gian bơi 100m", metrics[0].Name);
        Assert.Equal("2m30s", metrics[0].Value);
        Assert.Equal("phút", metrics[0].Unit);

        Assert.Single(dto.Exercises);
        Assert.Equal("Plank", dto.Exercises[0].Name);
        Assert.Equal("3x45s", dto.Exercises[0].SetsReps);
        Assert.Equal("HHS 2018", dto.Exercises[0].SourceReference);
    }

    [Fact]
    public void ValidatorsEnforceMemberPhoneDobHealthNoteAndBloodPressureOrder()
    {
        var profileValidator = new UpdateMemberProfileRequestValidator();
        DateOnly tomorrow = ScheduleTimeHelper.TodayVietnam().AddDays(1);

        Assert.False(profileValidator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn An",
            Phone = "090123456789"
        }).IsValid);
        Assert.False(profileValidator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn An",
            EmergencyContactPhone = "12345"
        }).IsValid);
        Assert.False(profileValidator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn An",
            DateOfBirth = tomorrow
        }).IsValid);
        Assert.False(profileValidator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn An",
            HealthNote = new string('x', 2001)
        }).IsValid);
        Assert.True(profileValidator.Validate(new UpdateMemberProfileRequest
        {
            FullName = "Nguyễn Văn An",
            Phone = "0901234567",
            EmergencyContactPhone = "0909876543",
            DateOfBirth = ScheduleTimeHelper.TodayVietnam().AddYears(-20),
            HealthNote = new string('x', 2000)
        }).IsValid);

        var bodyValidator = new SaveBodyMeasurementRequestValidator();
        Assert.False(bodyValidator.Validate(new SaveBodyMeasurementRequest
        {
            BpSystolic = 80,
            BpDiastolic = 120
        }).IsValid);
        Assert.False(bodyValidator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = tomorrow,
            WeightKg = 65m
        }).IsValid);
        Assert.True(bodyValidator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = ScheduleTimeHelper.TodayVietnam(),
            BpSystolic = 120,
            BpDiastolic = 80
        }).IsValid);
    }

    [Fact]
    public async Task ValidationHelperNormalizesErrorKeysToCamelCase()
    {
        var validator = new UpdateMemberProfileRequestValidator();
        var ex = await Assert.ThrowsAsync<ValidationException>(() =>
            ValidationHelper.ValidateAndThrowAsync(validator, new UpdateMemberProfileRequest { FullName = "" }));

        Assert.NotNull(ex.Errors);
        Assert.True(ex.Errors!.ContainsKey("fullName"));
    }

    [Fact]
    public async Task ClassServiceCancelCancelsPendingOrdersAndWritesAuditLog()
    {
        var pendingOrder = new Order { Id = 50, Status = OrderStatuses.Pending };
        var cls = new Class
        {
            Id = 12,
            Name = "Yoga Sáng",
            Status = ClassStatuses.Open,
            CoachId = 2,
            Price = 1_500_000,
            Sessions = [new Session { Id = 1, SeqNo = 1, StartsAt = DateTime.UtcNow.AddDays(5), EndsAt = DateTime.UtcNow.AddDays(5).AddHours(1), Status = SessionStatuses.Scheduled }],
            Enrollments =
            [
                new Enrollment { Id = 101, MemberId = 10, Status = EnrollmentStatuses.Enrolled },
                new Enrollment
                {
                    Id = 102,
                    MemberId = 11,
                    Status = EnrollmentStatuses.PendingPayment,
                    OrderEnrollments = [pendingOrder]
                }
            ]
        };

        var classRepo = new AuditFakeClassRepo { Class = cls };
        var service = new ClassService(
            classRepo,
            null!,
            null!,
            null!,
            null!,
            new FakeUow(),
            new FakeUser(1, RoleCodes.Manager),
            new PreviewScheduleRequestValidator(),
            new CreateClassRequestValidator(),
            new UpdateClassRequestValidator(),
            new ChangeClassCoachRequestValidator(),
            new CancelClassRequestValidator(),
            NullLogger<ClassService>.Instance);

        await service.CancelAsync(12, new CancelClassRequest { Reason = "Thiếu sĩ số", IsEmergency = false });

        Assert.Equal(OrderStatuses.Cancelled, pendingOrder.Status);
        Assert.Single(classRepo.AuditLogs);
        Assert.Equal("CLASS_CANCELLED", classRepo.AuditLogs[0].Action);
        Assert.Contains(classRepo.Notifications, n => n.UserId == 10 && n.Link == "/member/enrollments/101/resolve");
        Assert.Contains(classRepo.Notifications, n => n.UserId == 2 && n.Link == "/coach/sessions");
    }

    [Fact]
    public async Task SessionServiceSubstituteCoachRejectsPastSessionAndNotifiesOriginalCoach()
    {
        var pastSession = BuildSession(DateTime.UtcNow.AddHours(-2), coachId: 2);
        var sessionRepo = new AuditFakeSessionRepo { Session = pastSession };
        var classRepo = new AuditFakeClassRepo { ActiveCoach = new User { Id = 5, FullName = "HLV Mới", TeachingSports = [new Sport { Id = 2 }] } };
        var service = new SessionService(
            sessionRepo,
            classRepo,
            null!,
            null!,
            null!,
            new FakeUow(),
            new FakeUser(1, RoleCodes.Manager),
            new RescheduleSessionRequestValidator(),
            new CancelSessionRequestValidator(),
            new SubstituteCoachRequestValidator(),
            NullLogger<SessionService>.Instance);

        await Assert.ThrowsAsync<BusinessException>(() =>
            service.SubstituteCoachAsync(1, new SubstituteCoachRequest { SubstituteCoachId = 5, Reason = "Bận đột xuất" }));

        var futureSession = BuildSession(DateTime.UtcNow.AddDays(2), coachId: 2);
        sessionRepo.Session = futureSession;

        await service.SubstituteCoachAsync(1, new SubstituteCoachRequest { SubstituteCoachId = 5, Reason = "Bận đột xuất" });

        Assert.Equal(5, futureSession.CoachId);
        Assert.Contains(sessionRepo.Notifications, n => n.UserId == 2 && n.Link == "/coach/sessions");
        Assert.Contains(sessionRepo.Notifications, n => n.UserId == 5 && n.Link == "/coach/sessions");
        Assert.Contains(sessionRepo.Notifications, n => n.UserId == 20 && n.Link == "/member/my-classes/1");
        Assert.Single(sessionRepo.AuditLogs);
        Assert.Equal("SESSION_SUBSTITUTE_COACH", sessionRepo.AuditLogs[0].Action);
    }

    [Fact]
    public async Task HolidayClosureServiceRejectsInvalidYearRange()
    {
        var service = new HolidayClosureService(
            null!,
            null!,
            null!,
            null!,
            new FakeUow(),
            new FakeUser(1, RoleCodes.Manager),
            new PreviewHolidayClosureConflictsRequestValidator(),
            new CreateHolidayClosureRequestValidator(),
            new UpdateHolidayClosureRequestValidator(),
            new PushHolidaySessionRequestValidator(),
            NullLogger<HolidayClosureService>.Instance);

        await Assert.ThrowsAsync<BusinessException>(() => service.GetByYearAsync(0));
        await Assert.ThrowsAsync<BusinessException>(() => service.GetByYearAsync(10000));
    }

    [Fact]
    public async Task TrainingCoreServiceRejectsEmptyOrDuplicateAttendanceItems()
    {
        var service = new TrainingCoreService(
            null!,
            new FakeUow(),
            new FakeUser(2, RoleCodes.Coach),
            new CreateTrainingPlanRequestValidator(),
            new UpdateTrainingPlanRequestValidator(),
            new CreateProgressNoteRequestValidator(),
            new UpdateProgressNoteRequestValidator(),
            new SaveSessionResultsRequestValidator(),
            NullLogger<TrainingCoreService>.Instance);

        await Assert.ThrowsAsync<BusinessException>(() =>
            service.SaveSessionAttendancesAsync(1, new SaveAttendancesRequest { Items = [] }));

        await Assert.ThrowsAsync<BusinessException>(() =>
            service.SaveSessionAttendancesAsync(1, new SaveAttendancesRequest
            {
                Items =
                [
                    new AttendanceItemInput { MemberId = 10, Status = AttendanceStatuses.Present },
                    new AttendanceItemInput { MemberId = 10, Status = AttendanceStatuses.Late }
                ]
            }));
    }

    [Fact]
    public async Task ApplyAiRecommendationRejectsFailedStatusAndMismatchedTargetPlan()
    {
        var extRepo = new AuditFakeExtendedRepo
        {
            Recommendation = new AiRecommendation { Id = 1, CoachId = 2, ClassId = 10, Status = AiStatuses.Failed }
        };
        var service = new TrainingExtendedService(
            extRepo,
            null!,
            null!,
            null!,
            new MockAiClient(),
            new GeminiOptions(),
            new FakeUow(),
            new FakeUser(2, RoleCodes.Coach),
            new SaveBodyMeasurementRequestValidator(),
            new SendCoachMessageRequestValidator(),
            NullLogger<TrainingExtendedService>.Instance);

        var applyReq = new ApplyAiRecommendationRequest
        {
            Title = "Giáo án mới",
            SelectedExercises = [new AiExerciseSuggestion { Name = "Squat", SetsReps = "3x12" }]
        };

        await Assert.ThrowsAsync<BusinessException>(() => service.ApplyAiRecommendationAsync(1, applyReq));

        extRepo.Recommendation = new AiRecommendation { Id = 2, CoachId = 2, ClassId = 10, Status = AiStatuses.Done };
        extRepo.TargetPlan = new TrainingPlan { Id = 99, ClassId = 77 };

        applyReq.TargetPlanId = 99;
        await Assert.ThrowsAsync<BusinessException>(() => service.ApplyAiRecommendationAsync(2, applyReq));
    }

    [PostgresFact]
    public async Task PublicCoachEndpointAndCorsErrorWorkOnRealPostgres()
    {
        // Verify CORS header survives a 404 exception through the real ASP.NET Core pipeline.
        using var corsRequest = new HttpRequestMessage(HttpMethod.Get, "/api/public/classes/999999");
        corsRequest.Headers.Add("Origin", "http://localhost:5173");
        using HttpResponseMessage corsResponse = await _fixture.Client.SendAsync(corsRequest);

        Assert.Equal(HttpStatusCode.NotFound, corsResponse.StatusCode);
        Assert.True(corsResponse.Headers.TryGetValues("Access-Control-Allow-Origin", out IEnumerable<string>? origins));
        Assert.Contains("http://localhost:5173", origins!);

        // Verify PublicPortalRepository loads CoachProfile on real PostgreSQL (EF .Select projection fix).
        string connectionString = Environment.GetEnvironmentVariable("SCMS_TEST_POSTGRES")!;
        string schema = $"audit_test_{Guid.NewGuid():N}";
        var builder = new NpgsqlConnectionStringBuilder(connectionString) { SearchPath = $"{schema},public" };
        await using var dataSource = NpgsqlDataSource.Create(builder.ConnectionString);
        await using (NpgsqlCommand createCmd = dataSource.CreateCommand($"CREATE SCHEMA {schema}"))
        {
            await createCmd.ExecuteNonQueryAsync();
        }

        try
        {
            string schemaSql = await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory, "Fixtures", "schema.sql"));
            await using (NpgsqlCommand initCmd = dataSource.CreateCommand(schemaSql))
            {
                await initCmd.ExecuteNonQueryAsync();
            }

            DbContextOptions<AppDbContext> dbOptions = new DbContextOptionsBuilder<AppDbContext>()
                .UseNpgsql(builder.ConnectionString)
                .Options;

            int coachId;
            await using (var seedDb = new AppDbContext(dbOptions))
            {
                var coach = new User
                {
                    Email = "coach.audit@kinetra.local",
                    FullName = "HLV Kiểm Thử",
                    RoleId = 2,
                    Status = ActiveStatuses.Active,
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow,
                    CoachProfile = new CoachProfile
                    {
                        Bio = "Chuyên gia bơi lội 8 năm kinh nghiệm",
                        YearsExperience = 8,
                        Specialties = "Bơi lội, Yoga",
                        Certifications = ["Chứng chỉ HLV Quốc gia"],
                        UpdatedAt = DateTime.UtcNow
                    }
                };
                seedDb.Users.Add(coach);
                await seedDb.SaveChangesAsync();
                coachId = coach.Id;
            }

            await using (var readDb = new AppDbContext(dbOptions))
            {
                var repo = new PublicPortalRepository(readDb);
                var (items, total) = await repo.GetPublicCoachesPagedAsync(null, 1, 20);
                var detail = await repo.GetPublicCoachDetailAsync(coachId);

                Assert.Equal(1, total);
                Assert.NotNull(items[0].Coach.CoachProfile);
                Assert.Equal("Chuyên gia bơi lội 8 năm kinh nghiệm", items[0].Coach.CoachProfile!.Bio);
                Assert.Equal((short)8, items[0].Coach.CoachProfile!.YearsExperience);

                Assert.NotNull(detail);
                Assert.NotNull(detail!.Value.Coach.CoachProfile);
                Assert.Equal("Bơi lội, Yoga", detail.Value.Coach.CoachProfile!.Specialties);
            }
        }
        finally
        {
            await using NpgsqlCommand dropCmd = dataSource.CreateCommand($"DROP SCHEMA IF EXISTS {schema} CASCADE");
            await dropCmd.ExecuteNonQueryAsync();
        }
    }

    private static Session BuildSession(DateTime startsAt, int coachId)
    {
        return new Session
        {
            Id = 1,
            ClassId = 1,
            SeqNo = 1,
            CoachId = coachId,
            RoomId = 2,
            StartsAt = startsAt,
            EndsAt = startsAt.AddHours(1),
            Status = SessionStatuses.Scheduled,
            Class = new Class
            {
                Id = 1,
                Name = "Yoga",
                Course = new Course { SportId = 2 },
                Capacity = 15,
                Enrollments = [new Enrollment { MemberId = 20, Status = EnrollmentStatuses.Enrolled }]
            }
        };
    }

    private sealed class FakeUow : IUnitOfWork
    {
        public Task<int> SaveChangesAsync(CancellationToken ct = default) => Task.FromResult(1);
    }

    private sealed class FakeUser : ICurrentUserAccessor
    {
        public FakeUser(int userId, string roleCode)
        {
            UserId = userId;
            RoleCode = roleCode;
        }

        public int UserId { get; }
        public string RoleCode { get; }
        public bool IsAuthenticated => true;
    }

    private sealed class AuditFakeClassRepo : IClassRepository
    {
        public Class? Class { get; set; }
        public User? ActiveCoach { get; set; }
        public List<Notification> Notifications { get; } = [];
        public List<AuditLog> AuditLogs { get; } = [];

        public Task<(IReadOnlyList<Class> Items, int TotalCount)> GetPagedAsync(int? sportId, int? courseId, int? coachId, string? status, string? search, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<Class>, int)>(([], 0));
        public Task<Class?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult(Class);
        public Task<Class?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(Class);
        public Task<IReadOnlyList<Room>> GetEligibleRoomsAsync(int sportId, short minCapacity, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Room>>([]);
        public Task<List<int>> GetSharedClassIdsAsync(int classId, CancellationToken ct) => Task.FromResult<List<int>>([]);

        public Task<string?> FindScheduleConflictAsync(int classId, DateTime start, DateTime end, int excludeId, CancellationToken ct) => Task.FromResult<string?>(null);

        public Task<User?> GetActiveCoachAsync(int coachId, CancellationToken ct = default) => Task.FromResult(ActiveCoach);
        public Task<IReadOnlyList<Session>> GetOccupiedSessionsInRangeAsync(int? roomId, int? coachId, DateTime fromUtc, DateTime toUtc, int? excludeClassId = null, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<int> GetSettingIntAsync(string key, int defaultValue, CancellationToken ct = default) => Task.FromResult(defaultValue);
        public void Add(Class cls) { }
        public void AddNotifications(IEnumerable<Notification> notifications) => Notifications.AddRange(notifications);
        public void AddAuditLog(AuditLog log) => AuditLogs.Add(log);
    }

    private sealed class AuditFakeSessionRepo : ISessionRepository
    {
        public Session? Session { get; set; }
        public List<Notification> Notifications { get; } = [];
        public List<AuditLog> AuditLogs { get; } = [];

        public Task<IReadOnlyList<Session>> GetCalendarAsync(DateTime? fromUtc, DateTime? toUtc, int? roomId, int? coachId, int? classId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<Session?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(Session);
        public Task<Session?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult(Session);
        public void AddNotifications(IEnumerable<Notification> notifications) => Notifications.AddRange(notifications);
        public void AddAuditLog(AuditLog log) => AuditLogs.Add(log);
    }

    private sealed class AuditFakeExtendedRepo : ITrainingExtendedRepository
    {
        public AiRecommendation? Recommendation { get; set; }
        public TrainingPlan? TargetPlan { get; set; }

        public Task<(IReadOnlyList<CoachMessage> Items, int TotalCount)> GetMessagesPagedAsync(int classId, int? restrictToMemberId, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<CoachMessage>, int)>(([], 0));
        public Task<CoachMessage?> GetMessageDetailAsync(int id, CancellationToken ct = default) => Task.FromResult<CoachMessage?>(null);
        public Task<CoachMessageRecipient?> GetMessageRecipientAsync(int messageId, int memberId, CancellationToken ct = default) => Task.FromResult<CoachMessageRecipient?>(null);
        public Task<IReadOnlyList<Attendance>> GetMemberClassAttendancesAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Attendance>>([]);
        public Task<IReadOnlyList<SessionResult>> GetMemberClassResultsAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<SessionResult>>([]);
        public Task<Class?> GetClassForReviewAsync(int classId, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<bool> HasMemberReviewedClassAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult(false);
        public Task<ClassReview?> GetMemberClassReviewAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult<ClassReview?>(null);
        public Task<(IReadOnlyList<ClassReview> Items, int TotalCount, double? AverageClassRating, double? AverageCoachRating)> GetReviewsPagedAsync(int? classId, int? coachId, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<ClassReview>, int, double?, double?)>(([], 0, null, null));
        public Task<IReadOnlyList<ClassReview>> GetCoachReviewsAsync(int coachId, int? classId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<ClassReview>>([]);
        public Task<IReadOnlyList<BodyMeasurement>> GetBodyMeasurementsAsync(int memberId, DateOnly? fromDate, DateOnly? toDate, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<BodyMeasurement>>([]);
        public Task<BodyMeasurement?> GetBodyMeasurementForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<BodyMeasurement?>(null);
        public Task<BodyMeasurement?> GetLatestBodyMeasurementAsync(int memberId, CancellationToken ct = default) => Task.FromResult<BodyMeasurement?>(null);
        public Task<bool> IsMemberInCoachScopeAsync(int coachId, int memberId, DateTime fromUtc, DateTime toUtcExclusive, CancellationToken ct = default) => Task.FromResult(false);
        public Task<IReadOnlyList<Session>> GetRecentHeldSessionsAsync(int classId, DateTime nowUtc, int take, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<int> CountCoachAiRequestsSinceAsync(int coachId, DateTime sinceUtc, CancellationToken ct = default) => Task.FromResult(0);
        public Task<int> CountAllAiRequestsSinceAsync(DateTime sinceUtc, CancellationToken ct = default) => Task.FromResult(0);
        public Task<Class?> GetClassForAiAsync(int classId, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<(IReadOnlyList<AiRecommendation> Items, int TotalCount)> GetAiRecommendationsPagedAsync(int? coachId, int? classId, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<AiRecommendation>, int)>(([], 0));
        public Task<AiRecommendation?> GetAiRecommendationByIdAsync(int id, CancellationToken ct = default) => Task.FromResult(Recommendation);
        public Task<AiRecommendation?> GetAiRecommendationForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(Recommendation);
        public Task<bool> MemberExistsAsync(int memberId, CancellationToken ct = default) => Task.FromResult(false);
        public Task<ClassReview?> GetReviewDetailAsync(int reviewId, CancellationToken ct = default) => Task.FromResult<ClassReview?>(null);
        public Task<TrainingPlan?> GetTrainingPlanByIdAsync(int planId, CancellationToken ct = default) => Task.FromResult(TargetPlan);
        public void AddMessage(CoachMessage message) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddReview(ClassReview review) { }
        public void AddBodyMeasurement(BodyMeasurement measurement) { }
        public void AddAiRecommendation(AiRecommendation recommendation) { }
    }
}
