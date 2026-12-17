using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Equipments;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Scheduling.Enrollments;
using SCMS.Business.Services.Training.Core;
using SCMS.Business.Services.Training.Extended;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Data.Repositories.Training;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class BackendPolishA2ToB6Tests
{
    [Fact]
    public async Task CreateAndUpdateTrainingPlanSendNotificationsToVisibleMembers()
    {
        var repository = new SimpleTrainingCoreRepo
        {
            ClassForTraining = new Class
            {
                Id = 1,
                CoachId = 5,
                Status = ClassStatuses.Ongoing,
                StartDate = new DateOnly(2026, 12, 1),
                EndDate = new DateOnly(2026, 12, 31),
                Enrollments =
                [
                    new Enrollment { MemberId = 10, Status = EnrollmentStatuses.Enrolled },
                    new Enrollment { MemberId = 11, Status = EnrollmentStatuses.Enrolled }
                ]
            },
            EnrolledMemberIds = [10, 11]
        };

        TrainingCoreService service = CreateTrainingCoreService(repository, coachId: 5);

        await service.CreateTrainingPlanAsync(1, new CreateTrainingPlanRequest
        {
            Scope = "CLASS",
            Title = "Giáo án tuần 1",
            Content = "1. Khởi động (5 phút)",
            EffectiveDate = new DateOnly(2026, 12, 5),
            EffectiveTo = new DateOnly(2026, 12, 12)
        });

        Assert.Equal(2, repository.Notifications.Count);
        Assert.All(repository.Notifications, n => Assert.Equal("TRAINING_PLAN_CREATED", n.EventType));

        repository.Notifications.Clear();
        repository.PlanForUpdate = new TrainingPlan
        {
            Id = 20,
            ClassId = 1,
            MemberId = 10,
            Class = repository.ClassForTraining,
            TrainingPlanVersions =
            [
                new TrainingPlanVersion
                {
                    Id = 1,
                    PlanId = 20,
                    VersionNo = 1,
                    Title = "Cá nhân v1",
                    Content = "Cũ",
                    EffectiveFrom = new DateOnly(2026, 12, 5),
                    EffectiveTo = new DateOnly(2026, 12, 12)
                }
            ]
        };

        await service.UpdateTrainingPlanAsync(20, new UpdateTrainingPlanRequest
        {
            Title = "Cá nhân v2",
            Content = "Mới",
            EffectiveDate = new DateOnly(2026, 12, 5),
            EffectiveTo = new DateOnly(2026, 12, 12)
        });

        Notification updatedNotification = Assert.Single(repository.Notifications);
        Assert.Equal(10, updatedNotification.UserId);
        Assert.Equal("TRAINING_PLAN_UPDATED", updatedNotification.EventType);
    }

    [Fact]
    public async Task CreateProgressNoteNotifiesMemberAndBlocksDraftOrCancelledClass()
    {
        var repository = new SimpleTrainingCoreRepo
        {
            ClassForTraining = new Class
            {
                Id = 2,
                CoachId = 5,
                Status = ClassStatuses.Ongoing,
                Enrollments = [new Enrollment { MemberId = 10, Status = EnrollmentStatuses.Enrolled }]
            }
        };

        TrainingCoreService service = CreateTrainingCoreService(repository, coachId: 5);

        await service.CreateProgressNoteAsync(2, new CreateProgressNoteRequest
        {
            MemberId = 10,
            Content = "Nhịp thở tốt hơn tuần trước."
        });

        Notification notification = Assert.Single(repository.Notifications);
        Assert.Equal(10, notification.UserId);
        Assert.Equal("PROGRESS_NOTE_CREATED", notification.EventType);

        repository.ClassForTraining.Status = ClassStatuses.Cancelled;
        await Assert.ThrowsAsync<BusinessException>(() => service.CreateProgressNoteAsync(2, new CreateProgressNoteRequest
        {
            MemberId = 10,
            Content = "Không được phép"
        }));

        repository.ClassForTraining.Status = ClassStatuses.Draft;
        await Assert.ThrowsAsync<BusinessException>(() => service.CreateProgressNoteAsync(2, new CreateProgressNoteRequest
        {
            MemberId = 10,
            Content = "Không được phép"
        }));
    }

    [Fact]
    public async Task UpdateAndDeleteProgressNoteRejectNonAuthorEvenWithManagerRole()
    {
        var repository = new SimpleTrainingCoreRepo
        {
            NoteForUpdate = new ProgressNote
            {
                Id = 9,
                ClassId = 1,
                MemberId = 10,
                CoachId = 5,
                Content = "Ghi chú cũ",
                CreatedAt = DateTime.UtcNow.AddHours(-1)
            }
        };

        TrainingCoreService managerService = CreateTrainingCoreService(repository, coachId: 99, role: RoleCodes.Manager);

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            managerService.UpdateProgressNoteAsync(9, new UpdateProgressNoteRequest { Content = "Sửa" }));
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            managerService.DeleteProgressNoteAsync(9));
    }

    [Fact]
    public async Task FreeClassEnrollmentSendsInAppNotification()
    {
        var enrollmentRepo = new SimpleEnrollmentRepo
        {
            Class = new Class
            {
                Id = 3,
                Name = "Lớp Trải Nghiệm Miễn Phí",
                Status = ClassStatuses.Open,
                Price = 0,
                Capacity = 20,
                Enrollments = [],
                Sessions =
                [
                    new Session
                    {
                        SeqNo = 1,
                        StartsAt = DateTime.UtcNow.AddDays(3),
                        EndsAt = DateTime.UtcNow.AddDays(3).AddHours(1),
                        Status = SessionStatuses.Scheduled
                    }
                ]
            },
            Member = new User
            {
                Id = 12,
                FullName = "Học viên A",
                Status = ActiveStatuses.Active
            }
        };

        var service = new EnrollmentService(
            enrollmentRepo,
            new SimpleClassRepo(),
            new SimpleUnitOfWork(),
            new SimpleCurrentUser(12, RoleCodes.Member),
            new CreateEnrollmentRequestValidator(),
            new CancelledClassChoiceRequestValidator(),
            NullLogger<EnrollmentService>.Instance);

        EnrollmentResultDto result = await service.EnrollAsync(new CreateEnrollmentRequest { ClassId = 3 });

        Assert.Equal(EnrollmentStatuses.Enrolled, result.Status);
        Notification notification = Assert.Single(enrollmentRepo.Notifications);
        Assert.Equal(12, notification.UserId);
        Assert.Equal("FREE_CLASS_ENROLLED", notification.EventType);
    }

    [Fact]
    public async Task GetMyClassTrainingSummaryIncludesMembersOwnReview()
    {
        var extendedRepo = new SimpleTrainingExtendedRepo
        {
            MyReview = new ClassReview
            {
                Id = 44,
                ClassId = 1,
                MemberId = 10,
                CoachId = 5,
                ClassRating = 5,
                CoachRating = 5,
                Comment = "HLV hướng dẫn rất kỹ.",
                CreatedAt = DateTime.UtcNow
            }
        };
        var coreRepo = new SimpleTrainingCoreRepo { ClassCoachId = 5, EnrolledMemberIds = [10] };
        var service = CreateTrainingExtendedService(extendedRepo, coreRepo, new SimpleTrainingCoreService(), userId: 10, role: RoleCodes.Member);

        MemberClassTrainingSummaryDto summary = await service.GetMyClassTrainingSummaryAsync(1);

        Assert.NotNull(summary.MyReview);
        Assert.Equal(44, summary.MyReview!.Id);
        Assert.Equal(5, summary.MyReview.ClassRating);
        Assert.Equal("HLV hướng dẫn rất kỹ.", summary.MyReview.Comment);
    }

    [Fact]
    public async Task SendClassMessageRejectsDraftOrCancelledClass()
    {
        var coreRepo = new SimpleTrainingCoreRepo
        {
            ClassForTraining = new Class
            {
                Id = 1,
                CoachId = 5,
                Status = ClassStatuses.Cancelled,
                Enrollments = [new Enrollment { MemberId = 10, Status = EnrollmentStatuses.Enrolled }]
            }
        };
        var service = CreateTrainingExtendedService(new SimpleTrainingExtendedRepo(), coreRepo, new SimpleTrainingCoreService(), userId: 5, role: RoleCodes.Coach);

        await Assert.ThrowsAsync<BusinessException>(() => service.SendClassMessageAsync(1, new SendCoachMessageRequest
        {
            RecipientScope = "CLASS",
            Title = "Thông báo",
            Content = "Nội dung"
        }));

        coreRepo.ClassForTraining.Status = ClassStatuses.Draft;
        await Assert.ThrowsAsync<BusinessException>(() => service.SendClassMessageAsync(1, new SendCoachMessageRequest
        {
            RecipientScope = "CLASS",
            Title = "Thông báo",
            Content = "Nội dung"
        }));
    }

    [Fact]
    public async Task ApplyAiRecommendationRecordsAppliedPlanIdAndAppliedAt()
    {
        var recommendation = new AiRecommendation
        {
            Id = 55,
            CoachId = 5,
            ClassId = 1,
            MemberId = 10,
            Status = AiStatuses.Done
        };
        var extendedRepo = new SimpleTrainingExtendedRepo { RecommendationForUpdate = recommendation };
        var coreService = new SimpleTrainingCoreService
        {
            CreatedPlanResult = new TrainingPlanDto { Id = 88, ClassId = 1, CurrentVersionNo = 1, Title = "AI Plan" }
        };
        var service = CreateTrainingExtendedService(extendedRepo, new SimpleTrainingCoreRepo(), coreService, userId: 5, role: RoleCodes.Coach);

        TrainingPlanDto savedPlan = await service.ApplyAiRecommendationAsync(55, new ApplyAiRecommendationRequest
        {
            Title = "AI Plan",
            EffectiveDate = new DateOnly(2026, 12, 6),
            SelectedExercises =
            [
                new AiExerciseSuggestion { Name = "Bơi ếch 25m", SetsReps = "4 hiệp", Difficulty = "Trung bình", Notes = "Giữ nhịp thở" }
            ]
        });

        Assert.Equal(88, savedPlan.Id);
        Assert.Equal(88, recommendation.AppliedPlanId);
        Assert.NotNull(recommendation.AppliedAt);
    }

    [Fact]
    public async Task EquipmentDeleteSoftDeletesUnusedEquipmentAndBlocksInUseOrTicketed()
    {
        var equipment = new Equipment { Id = 7, Name = "Tạ ấm 12kg", GroupName = "Tạ", Unit = "Cái" };
        var repo = new SimpleEquipmentRepo { Equipment = equipment };
        var service = new EquipmentService(
            repo,
            new SimpleUnitOfWork(),
            new SimpleCurrentUser(1, RoleCodes.Manager),
            new CreateEquipmentRequestValidator(),
            new UpdateEquipmentRequestValidator(),
            NullLogger<EquipmentService>.Instance);

        repo.IsAssignedToRoom = true;
        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(7));
        Assert.Null(equipment.DeletedAt);

        repo.IsAssignedToRoom = false;
        repo.HasTickets = true;
        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(7));
        Assert.Null(equipment.DeletedAt);

        repo.HasTickets = false;
        await service.DeleteAsync(7);

        Assert.NotNull(equipment.DeletedAt);
        AuditLog log = Assert.Single(repo.AuditLogs);
        Assert.Equal("EQUIPMENT_DELETED", log.Action);
    }

    private static TrainingCoreService CreateTrainingCoreService(
        ITrainingCoreRepository repository,
        int coachId,
        string role = RoleCodes.Coach)
    {
        return new TrainingCoreService(
            repository,
            new SimpleUnitOfWork(),
            new SimpleCurrentUser(coachId, role),
            new CreateTrainingPlanRequestValidator(),
            new UpdateTrainingPlanRequestValidator(),
            new CreateProgressNoteRequestValidator(),
            new UpdateProgressNoteRequestValidator(),
            new SaveSessionResultsRequestValidator(),
            NullLogger<TrainingCoreService>.Instance);
    }

    private static TrainingExtendedService CreateTrainingExtendedService(
        ITrainingExtendedRepository extendedRepo,
        ITrainingCoreRepository coreRepo,
        ITrainingCoreService coreService,
        int userId,
        string role)
    {
        return new TrainingExtendedService(
            extendedRepo,
            coreRepo,
            coreService,
            new SimpleClassRepo(),
            new StubAiClient(),
            new GeminiOptions(),
            new SimpleUnitOfWork(),
            new SimpleCurrentUser(userId, role),
            new SaveBodyMeasurementRequestValidator(),
            new SendCoachMessageRequestValidator(),
            NullLogger<TrainingExtendedService>.Instance);
    }

    private sealed class SimpleUnitOfWork : IUnitOfWork
    {
        public Task<int> SaveChangesAsync(CancellationToken ct = default) => Task.FromResult(1);
    }

    private sealed class SimpleCurrentUser : ICurrentUserAccessor
    {
        public SimpleCurrentUser(int userId, string roleCode)
        {
            UserId = userId;
            RoleCode = roleCode;
        }

        public int UserId { get; }
        public string RoleCode { get; }
        public bool IsAuthenticated => true;
    }

    private sealed class StubAiClient : IAiClient
    {
        public Task<IReadOnlyList<AiExerciseSuggestion>> GenerateExercisesAsync(AiExerciseRequest request, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<AiExerciseSuggestion>>([]);
    }

    private sealed class SimpleTrainingCoreRepo : ITrainingCoreRepository
    {
        public Class? ClassForTraining { get; set; }
        public int? ClassCoachId { get; set; } = 5;
        public List<int> EnrolledMemberIds { get; set; } = [];
        public TrainingPlan? PlanForUpdate { get; set; }
        public ProgressNote? NoteForUpdate { get; set; }
        public List<Notification> Notifications { get; } = [];

        public Task<Session?> GetSessionWithRosterAndAttendanceAsync(int sessionId, CancellationToken ct = default) => Task.FromResult<Session?>(null);
        public Task<Session?> GetSessionWithRosterAndAttendanceForUpdateAsync(int sessionId, CancellationToken ct = default) => Task.FromResult<Session?>(null);
        public Task<Session?> GetSessionWithRosterAndResultsAsync(int sessionId, CancellationToken ct = default) => Task.FromResult<Session?>(null);
        public Task<Session?> GetSessionWithRosterAndResultsForUpdateAsync(int sessionId, CancellationToken ct = default) => Task.FromResult<Session?>(null);
        public Task<Class?> GetClassForTrainingAsync(int classId, CancellationToken ct = default) => Task.FromResult(ClassForTraining);
        public Task<int?> GetClassCoachIdAsync(int classId, CancellationToken ct = default) => Task.FromResult(ClassCoachId);
        public Task<bool> IsMemberEnrolledAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult(EnrolledMemberIds.Contains(memberId));
        public Task<IReadOnlyList<int>> GetEnrolledMemberIdsAsync(int classId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<int>>(EnrolledMemberIds);
        public Task<bool> IsSubstituteCoachOfClassAsync(int classId, int coachId, CancellationToken ct = default) => Task.FromResult(false);
        public Task<IReadOnlyList<TrainingPlan>> GetTrainingPlansAsync(int classId, int? memberId, bool restrictToMemberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<TrainingPlan>>([]);
        public Task<TrainingPlan?> GetTrainingPlanWithVersionsAsync(int id, CancellationToken ct = default) => Task.FromResult(PlanForUpdate);
        public Task<TrainingPlan?> GetTrainingPlanWithVersionsForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(PlanForUpdate);
        public Task<(IReadOnlyList<ProgressNote> Items, int TotalCount)> GetProgressNotesPagedAsync(int classId, int? memberId, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<ProgressNote>, int)>(([], 0));
        public Task<ProgressNote?> GetProgressNoteForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(NoteForUpdate);
        public Task<Enrollment?> GetEnrolledMemberWithProfileAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult<Enrollment?>(null);
        public Task<bool> IsSubstituteCoachBetweenAsync(int classId, int coachId, DateTime fromUtc, DateTime toUtcExclusive, CancellationToken ct = default) => Task.FromResult(false);
        public Task<string> GetSettingStringAsync(string key, string defaultValue, CancellationToken ct = default) => Task.FromResult(defaultValue);
        public void AddAttendance(Attendance attendance) { }
        public void AddSessionResult(SessionResult result) { }
        public void AddTrainingPlan(TrainingPlan plan) { }
        public void AddTrainingPlanVersion(TrainingPlanVersion version) { }
        public void AddProgressNote(ProgressNote note) { }
        public void AddNotifications(IEnumerable<Notification> notifications) => Notifications.AddRange(notifications);
        public void AddAuditLog(AuditLog entry) { }
    }

    private sealed class SimpleTrainingExtendedRepo : ITrainingExtendedRepository
    {
        public ClassReview? MyReview { get; set; }
        public AiRecommendation? RecommendationForUpdate { get; set; }

        public Task<(IReadOnlyList<CoachMessage> Items, int TotalCount)> GetMessagesPagedAsync(int classId, int? restrictToMemberId, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<CoachMessage>, int)>(([], 0));
        public Task<CoachMessage?> GetMessageDetailAsync(int id, CancellationToken ct = default) => Task.FromResult<CoachMessage?>(null);
        public Task<CoachMessageRecipient?> GetMessageRecipientAsync(int messageId, int memberId, CancellationToken ct = default) => Task.FromResult<CoachMessageRecipient?>(null);
        public Task<IReadOnlyList<Attendance>> GetMemberClassAttendancesAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Attendance>>([]);
        public Task<IReadOnlyList<SessionResult>> GetMemberClassResultsAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<SessionResult>>([]);
        public Task<Class?> GetClassForReviewAsync(int classId, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<bool> HasMemberReviewedClassAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult(MyReview != null);
        public Task<ClassReview?> GetMemberClassReviewAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult(MyReview);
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
        public Task<AiRecommendation?> GetAiRecommendationByIdAsync(int id, CancellationToken ct = default) => Task.FromResult(RecommendationForUpdate);
        public Task<AiRecommendation?> GetAiRecommendationForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(RecommendationForUpdate);
        public Task<bool> MemberExistsAsync(int memberId, CancellationToken ct = default) => Task.FromResult(true);
        public Task<ClassReview?> GetReviewDetailAsync(int reviewId, CancellationToken ct = default) => Task.FromResult<ClassReview?>(null);
        public Task<TrainingPlan?> GetTrainingPlanByIdAsync(int planId, CancellationToken ct = default) => Task.FromResult<TrainingPlan?>(null);
        public void AddMessage(CoachMessage message) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddReview(ClassReview review) { }
        public void AddBodyMeasurement(BodyMeasurement measurement) { }
        public void AddAiRecommendation(AiRecommendation recommendation) { }
    }

    private sealed class SimpleTrainingCoreService : ITrainingCoreService
    {
        public TrainingPlanDto CreatedPlanResult { get; set; } = new();

        public Task<SessionAttendanceResponse> GetSessionAttendancesAsync(int sessionId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<SessionAttendanceResponse> SaveSessionAttendancesAsync(int sessionId, SaveAttendancesRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<SessionResultsResponse> GetSessionResultsAsync(int sessionId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<SessionResultsResponse> SaveSessionResultsAsync(int sessionId, SaveSessionResultsRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<TrainingPlanDto>> GetTrainingPlansAsync(int classId, int? memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<TrainingPlanDto>>([]);
        public Task<TrainingPlanDto> CreateTrainingPlanAsync(int classId, CreateTrainingPlanRequest request, CancellationToken ct = default) => Task.FromResult(CreatedPlanResult);
        public Task<TrainingPlanDto> UpdateTrainingPlanAsync(int planId, UpdateTrainingPlanRequest request, CancellationToken ct = default) => Task.FromResult(CreatedPlanResult);
        public Task DeleteTrainingPlanAsync(int planId, CancellationToken ct = default) => Task.CompletedTask;
        public Task<IReadOnlyList<TrainingPlanVersionDto>> GetTrainingPlanVersionsAsync(int planId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<TrainingPlanVersionDto>>([]);
        public Task<PagedResult<ProgressNoteDto>> GetProgressNotesAsync(int classId, int? memberId, int? page, int? pageSize, CancellationToken ct = default) => Task.FromResult(new PagedResult<ProgressNoteDto>([], 1, 50, 0));
        public Task<ProgressNoteDto> CreateProgressNoteAsync(int classId, CreateProgressNoteRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<ProgressNoteDto> UpdateProgressNoteAsync(int id, UpdateProgressNoteRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task DeleteProgressNoteAsync(int id, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<ClassMemberProfileDto> GetClassMemberProfileAsync(int classId, int memberId, CancellationToken ct = default) => throw new NotImplementedException();
    }

    private sealed class SimpleEnrollmentRepo : IEnrollmentRepository
    {
        public Class? Class { get; set; }
        public User? Member { get; set; }
        public List<Notification> Notifications { get; } = [];

        public Task<Class?> GetClassForEnrollmentAsync(int classId, CancellationToken ct = default) => Task.FromResult(Class);
        public Task<User?> GetActiveMemberAsync(int memberId, CancellationToken ct = default) => Task.FromResult(Member);
        public Task<IReadOnlyList<Enrollment>> GetMemberActiveEnrollmentsWithSessionsAsync(int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Enrollment>>([]);
        public Task<Enrollment?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<Enrollment?>(null);
        public Task<bool> OrderCodeExistsAsync(string orderCode, CancellationToken ct = default) => Task.FromResult(false);
        public Task<IReadOnlyList<Class>> GetUnreviewedClassesAsync(int memberId, CancellationToken ct) => Task.FromResult<IReadOnlyList<Class>>([]);
        public Task<IReadOnlyList<Session>> GetMemberSessionsAsync(int memberId, DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<IReadOnlyList<Order>> GetMemberPendingOrdersAsync(int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Order>>([]);
        public Task<SCMS.Domain.Entities.Membership?> GetMemberActiveMembershipAsync(int memberId, CancellationToken ct = default) => Task.FromResult<SCMS.Domain.Entities.Membership?>(null);
        public Task<IReadOnlyList<Enrollment>> GetMemberAwaitingChoiceEnrollmentsAsync(int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Enrollment>>([]);
        public Task<IReadOnlyList<Session>> GetCoachSessionsAsync(int coachId, DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<IReadOnlyDictionary<int, DateTime>> GetFirstActiveSessionStartsAsync(IReadOnlyCollection<int> classIds, CancellationToken ct = default) => Task.FromResult<IReadOnlyDictionary<int, DateTime>>(new Dictionary<int, DateTime>());
        public Task<bool> HasRecognizedPaymentInChainAsync(int enrollmentId, CancellationToken ct = default) => Task.FromResult(false);
        public Task<long> GetRecognizedPaidAmountAsync(int enrollmentId, CancellationToken ct = default) => Task.FromResult(0L);
        public void Add(Enrollment enrollment) => enrollment.Id = 100;
        public void AddOrder(Order order) { }
        public void AddNotification(Notification notification) => Notifications.Add(notification);
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class SimpleClassRepo : IClassRepository
    {
        public Task<(IReadOnlyList<Class> Items, int TotalCount)> GetPagedAsync(int? sportId, int? courseId, int? coachId, string? status, string? search, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<Class>, int)>(([], 0));
        public Task<Class?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<Class?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<IReadOnlyList<Room>> GetEligibleRoomsAsync(int sportId, short minCapacity, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Room>>([]);
        public Task<List<int>> GetSharedClassIdsAsync(int classId, CancellationToken ct) => Task.FromResult<List<int>>([]);

        public Task<string?> FindScheduleConflictAsync(int classId, DateTime start, DateTime end, int excludeId, CancellationToken ct) => Task.FromResult<string?>(null);

        public Task<User?> GetActiveCoachAsync(int coachId, CancellationToken ct = default) => Task.FromResult<User?>(null);
        public Task<IReadOnlyList<Session>> GetOccupiedSessionsInRangeAsync(int? roomId, int? coachId, DateTime fromUtc, DateTime toUtc, int? excludeClassId = null, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<int> GetSettingIntAsync(string key, int defaultValue, CancellationToken ct = default) => Task.FromResult(defaultValue);
        public void Add(Class cls) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class SimpleEquipmentRepo : IEquipmentRepository
    {
        public Equipment? Equipment { get; set; }
        public bool IsAssignedToRoom { get; set; }
        public bool HasTickets { get; set; }
        public List<AuditLog> AuditLogs { get; } = [];

        public Task<(IReadOnlyList<Equipment> Items, int TotalCount)> GetPagedAsync(string? search, string? category, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<Equipment>, int)>(([], 0));
        public Task<Equipment?> GetByIdAsync(int id, CancellationToken ct = default) => Task.FromResult(Equipment?.Id == id ? Equipment : null);
        public Task<Equipment?> GetByIdReadOnlyAsync(int id, CancellationToken ct = default) => Task.FromResult(Equipment?.Id == id ? Equipment : null);
        public Task<HashSet<int>> GetExistingIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default) => Task.FromResult(new HashSet<int>());
        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(false);
        public Task<bool> IsAssignedToAnyRoomAsync(int id, CancellationToken ct = default) => Task.FromResult(IsAssignedToRoom);
        public Task<bool> HasSupportTicketsAsync(int id, CancellationToken ct = default) => Task.FromResult(HasTickets);
        public void Add(Equipment equipment) { }
        public void AddAuditLog(AuditLog log) => AuditLogs.Add(log);
    }
}
