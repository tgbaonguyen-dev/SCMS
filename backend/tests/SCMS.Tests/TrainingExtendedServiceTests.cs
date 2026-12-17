using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Training.Core;
using SCMS.Business.Services.Training.Extended;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Data.Repositories.Training;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class TrainingExtendedServiceTests
{
    [Fact]
    public void CalculateDerivedMetricsComputesBmiAndWaistHipRatio()
    {
        var (bmi, whr) = TrainingExtendedService.CalculateDerivedMetrics(
            weightKg: 70m,
            heightCm: 175m,
            waistCm: 80m,
            hipCm: 95m);

        Assert.Equal(22.9m, bmi);
        Assert.Equal(0.84m, whr);
    }

    [Fact]
    public void BodyMeasurementValidatorEnforcesAtLeastOneMetricAndBpPair()
    {
        var validator = new SaveBodyMeasurementRequestValidator();

        var empty = validator.Validate(new SaveBodyMeasurementRequest { MeasuredOn = new DateOnly(2026, 12, 3) });
        Assert.False(empty.IsValid);

        var halfBp = validator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = new DateOnly(2026, 12, 3),
            BpSystolic = 120
        });
        Assert.False(halfBp.IsValid);

        var valid = validator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = new DateOnly(2026, 12, 3),
            WeightKg = 68.5m,
            HeightCm = 172m,
            BpSystolic = 120,
            BpDiastolic = 80
        });
        Assert.True(valid.IsValid);
    }

    [Fact]
    public async Task MockAiClientGeneratesExercises()
    {
        var client = new MockAiClient();
        IReadOnlyList<AiExerciseSuggestion> suggestions = await client.GenerateExercisesAsync(new AiExerciseRequest
        {
            SportName = "Yoga",
            Level = "BASIC",
            TrainingGoal = "Tăng dẻo dai",
            ExtraPrompt = "Đau nhẹ lưng dưới"
        });

        Assert.Equal(4, suggestions.Count);
        Assert.Contains(suggestions, s => s.Notes.Contains("Đau nhẹ lưng dưới"));
        Assert.All(suggestions, s => Assert.False(string.IsNullOrWhiteSpace(s.SourceReference)));
    }

    // ---------- UC50 body measurement scope ----------

    [Fact]
    public async Task GetBodyMeasurementsRejectsReceptionist()
    {
        var service = CreateService(new FakeExtendedRepository(), new StubCurrentUser(5, RoleCodes.Receptionist));

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetBodyMeasurementsAsync(10, null, null));
    }

    [Fact]
    public async Task GetBodyMeasurementsRejectsMemberReadingAnotherMember()
    {
        var service = CreateService(new FakeExtendedRepository(), new StubCurrentUser(11, RoleCodes.Member));

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetBodyMeasurementsAsync(10, null, null));
    }

    [Fact]
    public async Task GetBodyMeasurementsAllowsMemberThemselfAndManager()
    {
        var repo = new FakeExtendedRepository();

        await CreateService(repo, new StubCurrentUser(10, RoleCodes.Member)).GetBodyMeasurementsAsync(10, null, null);
        await CreateService(repo, new StubCurrentUser(99, RoleCodes.Manager)).GetBodyMeasurementsAsync(10, null, null);

        Assert.Equal(0, repo.CoachScopeChecks);
    }

    [Fact]
    public async Task GetBodyMeasurementsRejectsCoachOutsideScope()
    {
        var repo = new FakeExtendedRepository { MemberInCoachScope = false };
        var service = CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach));

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetBodyMeasurementsAsync(10, null, null));
    }

    [Fact]
    public async Task GetBodyMeasurementsAllowsCoachInScopeUsingTodayVietnamWindow()
    {
        var repo = new FakeExtendedRepository { MemberInCoachScope = true };
        var service = CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach));

        await service.GetBodyMeasurementsAsync(10, null, null);

        DateOnly todayVn = ScheduleTimeHelper.TodayVietnam();
        Assert.Equal(1, repo.CoachScopeChecks);
        Assert.Equal(ScheduleTimeHelper.VietnamDayStartUtc(todayVn), repo.LastScopeFromUtc);
        Assert.Equal(ScheduleTimeHelper.VietnamDayEndExclusiveUtc(todayVn), repo.LastScopeToUtc);
    }

    [Fact]
    public async Task CreateBodyMeasurementRejectsCoachOutsideScopeAndReceptionist()
    {
        var request = new SaveBodyMeasurementRequest { MeasuredOn = new DateOnly(2026, 12, 1), WeightKg = 60m };

        var coachRepo = new FakeExtendedRepository { MemberInCoachScope = false };
        await Assert.ThrowsAsync<ForbiddenException>(
            () => CreateService(coachRepo, new StubCurrentUser(1, RoleCodes.Coach)).CreateBodyMeasurementAsync(10, request));

        var receptionRepo = new FakeExtendedRepository();
        await Assert.ThrowsAsync<ForbiddenException>(
            () => CreateService(receptionRepo, new StubCurrentUser(5, RoleCodes.Receptionist)).CreateBodyMeasurementAsync(10, request));

        Assert.Empty(coachRepo.AddedMeasurements);
        Assert.Empty(receptionRepo.AddedMeasurements);
    }

    [Fact]
    public async Task CreateBodyMeasurementAllowsCoachInScope()
    {
        var repo = new FakeExtendedRepository { MemberInCoachScope = true };
        var service = CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach));

        await service.CreateBodyMeasurementAsync(10, new SaveBodyMeasurementRequest
        {
            MeasuredOn = new DateOnly(2026, 12, 1),
            WeightKg = 60m
        });

        BodyMeasurement saved = Assert.Single(repo.AddedMeasurements);
        Assert.Equal(1, saved.RecordedBy);
        Assert.Equal(10, saved.MemberId);
    }

    [Fact]
    public async Task UpdateAndDeleteBodyMeasurementKeepRecorderWithin24HoursRule()
    {
        var request = new SaveBodyMeasurementRequest { MeasuredOn = new DateOnly(2026, 12, 1), WeightKg = 61m };

        var otherRecorder = new FakeExtendedRepository
        {
            MeasurementForUpdate = new BodyMeasurement { Id = 3, MemberId = 10, RecordedBy = 2, CreatedAt = DateTime.UtcNow }
        };
        var otherService = CreateService(otherRecorder, new StubCurrentUser(1, RoleCodes.Coach));
        await Assert.ThrowsAsync<ForbiddenException>(() => otherService.UpdateBodyMeasurementAsync(3, request));
        await Assert.ThrowsAsync<ForbiddenException>(() => otherService.DeleteBodyMeasurementAsync(3));

        var tooOld = new FakeExtendedRepository
        {
            MeasurementForUpdate = new BodyMeasurement { Id = 3, MemberId = 10, RecordedBy = 1, CreatedAt = DateTime.UtcNow.AddHours(-25) }
        };
        var oldService = CreateService(tooOld, new StubCurrentUser(1, RoleCodes.Coach));
        await Assert.ThrowsAsync<BusinessException>(() => oldService.UpdateBodyMeasurementAsync(3, request));
        await Assert.ThrowsAsync<BusinessException>(() => oldService.DeleteBodyMeasurementAsync(3));
    }

    // ---------- UC46/UC47 messages ----------

    [Fact]
    public async Task GetClassMessagesRejectsMemberWhoIsNotEnrolled()
    {
        var core = new FakeCoreRepository { ClassCoachId = 1 };
        var service = CreateService(new FakeExtendedRepository(), new StubCurrentUser(10, RoleCodes.Member), core);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetClassMessagesAsync(3, 1, 20));
    }

    [Fact]
    public async Task GetClassMessagesForEnrolledMemberOnlyAsksForClassWideOrOwnMessages()
    {
        var core = new FakeCoreRepository { ClassCoachId = 1 };
        core.EnrolledMemberIds.Add(10);
        var repo = new FakeExtendedRepository();
        var service = CreateService(repo, new StubCurrentUser(10, RoleCodes.Member), core);

        await service.GetClassMessagesAsync(3, 1, 20);

        Assert.Equal(10, repo.LastMessagesRestrictMember);
    }

    [Fact]
    public async Task GetClassMessagesRejectsCoachWhoIsNeitherOwnerNorSubstitute()
    {
        var core = new FakeCoreRepository { ClassCoachId = 2 };
        var service = CreateService(new FakeExtendedRepository(), new StubCurrentUser(1, RoleCodes.Coach), core);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetClassMessagesAsync(3, 1, 20));
    }

    [Fact]
    public async Task GetClassMessagesAllowsSubstituteCoachAndManager()
    {
        var substituteCore = new FakeCoreRepository { ClassCoachId = 2, IsSubstituteOfClass = true };
        var repo = new FakeExtendedRepository();
        await CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach), substituteCore).GetClassMessagesAsync(3, 1, 20);
        Assert.Null(repo.LastMessagesRestrictMember);

        var managerCore = new FakeCoreRepository { ClassCoachId = 2 };
        await CreateService(repo, new StubCurrentUser(99, RoleCodes.Manager), managerCore).GetClassMessagesAsync(3, 1, 20);
        Assert.Null(repo.LastMessagesRestrictMember);
    }

    [Fact]
    public async Task GetClassMessagesReturnsNotFoundForUnknownClass()
    {
        var core = new FakeCoreRepository { ClassCoachId = null };
        var service = CreateService(new FakeExtendedRepository(), new StubCurrentUser(99, RoleCodes.Manager), core);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetClassMessagesAsync(3, 1, 20));
    }

    [Fact]
    public void SendCoachMessageValidatorEnforcesUc46Rules()
    {
        var validator = new SendCoachMessageRequestValidator();
        DateOnly today = ScheduleTimeHelper.TodayVietnam();

        Assert.True(validator.Validate(ValidMessage()).IsValid);

        SendCoachMessageRequest longTitle = ValidMessage();
        longTitle.Title = new string('a', 151);
        Assert.False(validator.Validate(longTitle).IsValid);

        SendCoachMessageRequest blankContent = ValidMessage();
        blankContent.Content = "   ";
        Assert.False(validator.Validate(blankContent).IsValid);

        SendCoachMessageRequest longContent = ValidMessage();
        longContent.Content = new string('a', 2001);
        Assert.False(validator.Validate(longContent).IsValid);

        SendCoachMessageRequest pastDue = ValidMessage();
        pastDue.IsHomework = true;
        pastDue.DueDate = today.AddDays(-1);
        Assert.False(validator.Validate(pastDue).IsValid);

        SendCoachMessageRequest todayDue = ValidMessage();
        todayDue.IsHomework = true;
        todayDue.DueDate = today;
        Assert.True(validator.Validate(todayDue).IsValid);

        SendCoachMessageRequest memberWithoutIds = ValidMessage();
        memberWithoutIds.RecipientScope = "MEMBER";
        Assert.False(validator.Validate(memberWithoutIds).IsValid);

        SendCoachMessageRequest badScope = ValidMessage();
        badScope.RecipientScope = "ALL";
        Assert.False(validator.Validate(badScope).IsValid);
    }

    [Fact]
    public async Task SendClassMessageRejectsInvalidRequestWithValidationError()
    {
        var service = CreateService(new FakeExtendedRepository(), new StubCurrentUser(1, RoleCodes.Coach));
        SendCoachMessageRequest request = ValidMessage();
        request.Title = "";

        await Assert.ThrowsAsync<ValidationException>(() => service.SendClassMessageAsync(3, request));
    }

    [Fact]
    public async Task SendClassMessageRejectsClassWithoutEnrolledMembers()
    {
        var core = new FakeCoreRepository { ClassForTraining = new Class { Id = 3, CoachId = 1 } };
        var service = CreateService(new FakeExtendedRepository(), new StubCurrentUser(1, RoleCodes.Coach), core);

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() => service.SendClassMessageAsync(3, ValidMessage()));
        Assert.Contains("chưa có học viên", ex.Message);
    }

    // ---------- UC49 AI ----------

    [Fact]
    public async Task CreateAiRecommendationRethrowsClientCancellationWithoutRecording()
    {
        var repo = new FakeExtendedRepository { ClassForAi = CreateAiClass(consent: true) };
        var ai = new FakeAiClient { ThrowCancellation = true };
        var service = CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach), aiClient: ai);
        using var cts = new CancellationTokenSource();
        ai.OnCall = () => cts.Cancel();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => service.CreateAiRecommendationAsync(new CreateAiRecommendationRequest { ClassId = 3, Scope = "CLASS" }, cts.Token));

        AiRecommendation cancelled = Assert.Single(repo.AddedRecommendations);
        Assert.Equal(AiStatuses.Failed, cancelled.Status);
        Assert.False(cancelled.CountsTowardLimit);
    }

    [Fact]
    public async Task CreateAiRecommendationPropagatesServiceUnavailableAndRecordsFailedWithoutQuota()
    {
        var repo = new FakeExtendedRepository { ClassForAi = CreateAiClass(consent: true) };
        var ai = new FakeAiClient { ExceptionToThrow = new ServiceUnavailableException("AI bận") };
        var service = CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach), aiClient: ai);

        ServiceUnavailableException ex = await Assert.ThrowsAsync<ServiceUnavailableException>(
            () => service.CreateAiRecommendationAsync(new CreateAiRecommendationRequest { ClassId = 3, Scope = "CLASS" }));

        Assert.Equal(503, ex.StatusCode);
        Assert.Equal("AI_UNAVAILABLE", ex.Code);
        AiRecommendation failed = Assert.Single(repo.AddedRecommendations);
        Assert.Equal(AiStatuses.Failed, failed.Status);
        Assert.False(failed.CountsTowardLimit);
    }

    [Fact]
    public async Task CreateAiRecommendationPropagatesRateLimitAndWrapsOtherErrors()
    {
        var rateRepo = new FakeExtendedRepository { ClassForAi = CreateAiClass(consent: true) };
        var rateService = CreateService(rateRepo, new StubCurrentUser(1, RoleCodes.Coach),
            aiClient: new FakeAiClient { ExceptionToThrow = new RateLimitException("429") });
        await Assert.ThrowsAsync<RateLimitException>(
            () => rateService.CreateAiRecommendationAsync(new CreateAiRecommendationRequest { ClassId = 3, Scope = "CLASS" }));

        var otherRepo = new FakeExtendedRepository { ClassForAi = CreateAiClass(consent: true) };
        var otherService = CreateService(otherRepo, new StubCurrentUser(1, RoleCodes.Coach),
            aiClient: new FakeAiClient { ExceptionToThrow = new InvalidOperationException("bad json") });
        await Assert.ThrowsAsync<ServiceUnavailableException>(
            () => otherService.CreateAiRecommendationAsync(new CreateAiRecommendationRequest { ClassId = 3, Scope = "CLASS" }));

        Assert.Equal(AiStatuses.Failed, Assert.Single(rateRepo.AddedRecommendations).Status);
        Assert.Equal(AiStatuses.Failed, Assert.Single(otherRepo.AddedRecommendations).Status);
    }

    [Fact]
    public async Task CreateAiRecommendationForMemberSendsRecentHistoryAndBodyMetricsWithoutPii()
    {
        var repo = new FakeExtendedRepository { ClassForAi = CreateAiClass(consent: true) };
        for (short seq = 1; seq <= 7; seq++)
        {
            var session = new Session { Id = 100 + seq, SeqNo = seq };
            repo.MemberAttendances.Add(new Attendance { SessionId = session.Id, Session = session, MemberId = 10, Status = AttendanceStatuses.Present });
            repo.MemberResults.Add(new SessionResult
            {
                SessionId = session.Id,
                Session = session,
                MemberId = 10,
                CompletionLevel = 4,
                Note = new string('x', 300)
            });
        }

        repo.LatestMeasurement = new BodyMeasurement
        {
            MemberId = 10,
            WeightKg = 62.5m,
            HeightCm = 165m,
            Bmi = 23m,
            BodyFatPct = 24.5m,
            SkeletalMuscleKg = 26.8m,
            WaistCm = 72m,
            RestingHr = 68,
            BpSystolic = 118,
            BpDiastolic = 76
        };
        var ai = new FakeAiClient();
        var service = CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach), aiClient: ai);

        await service.CreateAiRecommendationAsync(new CreateAiRecommendationRequest { ClassId = 3, Scope = "MEMBER", MemberId = 10 });

        AiExerciseRequest sent = ai.LastRequest!;
        Assert.Equal(5, sent.RecentSessions.Count);
        Assert.Equal(3, sent.RecentSessions[0].SeqNo);
        Assert.Equal(7, sent.RecentSessions[4].SeqNo);
        Assert.All(sent.RecentSessions, s => Assert.True(s.Note!.Length <= 203));
        Assert.NotNull(sent.LatestBodyMetrics);
        Assert.Equal(62.5m, sent.LatestBodyMetrics!.WeightKg);
        Assert.Equal(72m, sent.LatestBodyMetrics.WaistCm);
        Assert.Null(sent.ClassSummary);

        string prompt = GeminiAiClient.BuildUserPrompt(sent, "Swimming");
        Assert.DoesNotContain("Nguyen Van A", prompt);
        Assert.DoesNotContain("0901234567", prompt);
        Assert.DoesNotContain("a@example.com", prompt);
        Assert.DoesNotContain("118", prompt);

        AiRecommendation saved = Assert.Single(repo.AddedRecommendations);
        Assert.DoesNotContain("Nguyen Van A", saved.ContextSnapshot);
        Assert.DoesNotContain("0901234567", saved.ContextSnapshot);
        Assert.DoesNotContain("BpSystolic", saved.ContextSnapshot);
    }

    [Fact]
    public async Task CreateAiRecommendationForClassSendsAggregateOfConsentingMembersOnly()
    {
        Class cls = CreateAiClass(consent: true);
        cls.Enrollments.Add(new Enrollment
        {
            MemberId = 20,
            Status = EnrollmentStatuses.Enrolled,
            Member = new User { Id = 20, FullName = "B", MemberProfile = new MemberProfile { UserId = 20, AiConsent = false } }
        });
        var repo = new FakeExtendedRepository { ClassForAi = cls };
        var session = new Session
        {
            Id = 50,
            Attendances =
            [
                new Attendance { MemberId = 10, Status = AttendanceStatuses.Present },
                new Attendance { MemberId = 20, Status = AttendanceStatuses.Absent }
            ],
            SessionResults =
            [
                new SessionResult { MemberId = 10, CompletionLevel = 4 },
                new SessionResult { MemberId = 20, CompletionLevel = 1 }
            ]
        };
        repo.RecentHeldSessions.Add(session);
        var ai = new FakeAiClient();
        var service = CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach), aiClient: ai);

        AiRecommendationDto result = await service.CreateAiRecommendationAsync(
            new CreateAiRecommendationRequest { ClassId = 3, Scope = "CLASS" });

        Assert.Equal(1, result.SkippedUnconsentedCount);
        AiClassTrainingSummary summary = ai.LastRequest!.ClassSummary!;
        Assert.Equal(1, summary.SessionsConsidered);
        Assert.Equal(100m, summary.AttendanceRatePercent);
        Assert.Equal(4m, summary.AverageCompletionLevel);
        Assert.Empty(ai.LastRequest.RecentSessions);
        Assert.Null(ai.LastRequest.LatestBodyMetrics);
        Assert.Equal(5, repo.LastRecentHeldTake);

        AiRecommendation saved = Assert.Single(repo.AddedRecommendations);
        Assert.Equal(1, AiRecommendationDto.From(saved).SkippedUnconsentedCount);
    }

    [Fact]
    public async Task CreateAiRecommendationRejectsExtraPromptLongerThan500Characters()
    {
        var repo = new FakeExtendedRepository { ClassForAi = CreateAiClass(consent: true) };
        var ai = new FakeAiClient();
        var service = CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach), aiClient: ai);

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() => service.CreateAiRecommendationAsync(
            new CreateAiRecommendationRequest
            {
                ClassId = 3,
                Scope = "CLASS",
                ExtraPrompt = new string('a', 501)
            }));

        Assert.Contains("500", ex.Message);
        Assert.Null(ai.LastRequest);
        Assert.Empty(repo.AddedRecommendations);
    }

    [Fact]
    public async Task CreateAiRecommendationForClassWithoutAnyConsentIsRejectedWithoutCallingAi()
    {
        var repo = new FakeExtendedRepository { ClassForAi = CreateAiClass(consent: false) };
        var ai = new FakeAiClient();
        var service = CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach), aiClient: ai);

        await Assert.ThrowsAsync<BusinessException>(
            () => service.CreateAiRecommendationAsync(new CreateAiRecommendationRequest { ClassId = 3, Scope = "CLASS" }));

        Assert.Null(ai.LastRequest);
        Assert.Empty(repo.AddedRecommendations);
    }

    [Fact]
    public void BuildClassSummaryReturnsNullRatesWhenNothingRecorded()
    {
        AiClassTrainingSummary summary = TrainingExtendedService.BuildClassSummary([new Session()], [10]);

        Assert.Equal(1, summary.SessionsConsidered);
        Assert.Null(summary.AttendanceRatePercent);
        Assert.Null(summary.AverageCompletionLevel);
    }

    [Fact]
    public void BuildBodyMetricsNeverCopiesVitals()
    {
        AiBodyMetrics? metrics = TrainingExtendedService.BuildBodyMetrics(new BodyMeasurement
        {
            WeightKg = 70m,
            RestingHr = 60,
            BpSystolic = 120,
            BpDiastolic = 80
        });

        Assert.NotNull(metrics);
        Assert.Equal(70m, metrics!.WeightKg);
        Assert.DoesNotContain("Bp", string.Join(",", typeof(AiBodyMetrics).GetProperties().Select(p => p.Name)));
        Assert.DoesNotContain("Hr", string.Join(",", typeof(AiBodyMetrics).GetProperties().Select(p => p.Name)));
    }

    // ---------- helpers ----------

    private static SendCoachMessageRequest ValidMessage()
    {
        return new SendCoachMessageRequest
        {
            RecipientScope = "CLASS",
            Title = "Bài tập tuần 2",
            Content = "Tập thở 10 phút mỗi ngày"
        };
    }

    private static Class CreateAiClass(bool consent)
    {
        return new Class
        {
            Id = 3,
            CoachId = 1,
            Status = ClassStatuses.Ongoing,
            Course = new Course
            {
                Level = CourseLevels.Basic,
                StandardSessions = 12,
                LearningOutcome = "Bơi ếch 25m",
                Syllabus = "Buổi 1-3: thở và nổi",
                Sport = new Sport { Name = "Bơi lội" }
            },
            Enrollments =
            [
                new Enrollment
                {
                    MemberId = 10,
                    Status = EnrollmentStatuses.Enrolled,
                    Member = new User
                    {
                        Id = 10,
                        FullName = "Nguyen Van A",
                        Phone = "0901234567",
                        Email = "a@example.com",
                        MemberProfile = new MemberProfile
                        {
                            UserId = 10,
                            AiConsent = consent,
                            TrainingGoal = "Tăng sức bền",
                            HealthNote = "Tim mạch",
                            InjuryNote = "Đau gối"
                        }
                    }
                }
            ]
        };
    }

    private static TrainingExtendedService CreateService(
        FakeExtendedRepository repo,
        ICurrentUserAccessor currentUser,
        FakeCoreRepository? coreRepo = null,
        IAiClient? aiClient = null)
    {
        return new TrainingExtendedService(
            repo,
            coreRepo ?? new FakeCoreRepository(),
            new StubCoreService(),
            new StubClassRepository(),
            aiClient ?? new FakeAiClient(),
            new GeminiOptions { MaxRequestsPerDay = 0 },
            new StubUnitOfWork(),
            currentUser,
            new SaveBodyMeasurementRequestValidator(),
            new SendCoachMessageRequestValidator(),
            NullLogger<TrainingExtendedService>.Instance);
    }

    private sealed class FakeAiClient : IAiClient
    {
        public AiExerciseRequest? LastRequest { get; private set; }
        public Exception? ExceptionToThrow { get; set; }
        public bool ThrowCancellation { get; set; }
        public Action? OnCall { get; set; }

        public Task<IReadOnlyList<AiExerciseSuggestion>> GenerateExercisesAsync(AiExerciseRequest request, CancellationToken ct = default)
        {
            LastRequest = request;
            OnCall?.Invoke();

            if (ThrowCancellation)
            {
                ct.ThrowIfCancellationRequested();
            }

            if (ExceptionToThrow != null)
            {
                throw ExceptionToThrow;
            }

            IReadOnlyList<AiExerciseSuggestion> result =
            [
                new AiExerciseSuggestion { Name = "Bơi sải 25 m", SetsReps = "4 hiệp", Difficulty = "Trung bình", Notes = "", SourceReference = "Manual" }
            ];
            return Task.FromResult(result);
        }
    }

    private sealed class FakeExtendedRepository : ITrainingExtendedRepository
    {
        public bool MemberInCoachScope { get; set; }
        public int CoachScopeChecks { get; private set; }
        public DateTime LastScopeFromUtc { get; private set; }
        public DateTime LastScopeToUtc { get; private set; }
        public BodyMeasurement? MeasurementForUpdate { get; set; }
        public BodyMeasurement? LatestMeasurement { get; set; }
        public List<BodyMeasurement> AddedMeasurements { get; } = [];
        public int? LastMessagesRestrictMember { get; private set; } = -1;
        public Class? ClassForAi { get; set; }
        public List<AiRecommendation> AddedRecommendations { get; } = [];
        public List<Attendance> MemberAttendances { get; } = [];
        public List<SessionResult> MemberResults { get; } = [];
        public List<Session> RecentHeldSessions { get; } = [];
        public int LastRecentHeldTake { get; private set; }

        public Task<(IReadOnlyList<CoachMessage> Items, int TotalCount)> GetMessagesPagedAsync(int classId, int? restrictToMemberId, int page, int pageSize, CancellationToken ct = default)
        {
            LastMessagesRestrictMember = restrictToMemberId;
            return Task.FromResult<(IReadOnlyList<CoachMessage>, int)>(([], 0));
        }

        public Task<CoachMessage?> GetMessageDetailAsync(int id, CancellationToken ct = default) => Task.FromResult<CoachMessage?>(null);

        public Task<CoachMessageRecipient?> GetMessageRecipientAsync(int messageId, int memberId, CancellationToken ct = default)
            => Task.FromResult<CoachMessageRecipient?>(null);

        public Task<IReadOnlyList<Attendance>> GetMemberClassAttendancesAsync(int classId, int memberId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<Attendance>>(MemberAttendances);

        public Task<IReadOnlyList<SessionResult>> GetMemberClassResultsAsync(int classId, int memberId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<SessionResult>>(MemberResults);

        public Task<Class?> GetClassForReviewAsync(int classId, CancellationToken ct = default) => Task.FromResult<Class?>(null);

        public Task<bool> HasMemberReviewedClassAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult(false);

        public Task<(IReadOnlyList<ClassReview> Items, int TotalCount, double? AverageClassRating, double? AverageCoachRating)> GetReviewsPagedAsync(int? classId, int? coachId, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<ClassReview>, int, double?, double?)>(([], 0, null, null));

        public Task<IReadOnlyList<ClassReview>> GetCoachReviewsAsync(int coachId, int? classId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<ClassReview>>([]);

        public Task<IReadOnlyList<BodyMeasurement>> GetBodyMeasurementsAsync(int memberId, DateOnly? fromDate, DateOnly? toDate, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<BodyMeasurement>>([]);

        public Task<BodyMeasurement?> GetBodyMeasurementForUpdateAsync(int id, CancellationToken ct = default)
            => Task.FromResult(MeasurementForUpdate);

        public Task<BodyMeasurement?> GetLatestBodyMeasurementAsync(int memberId, CancellationToken ct = default)
            => Task.FromResult(LatestMeasurement);

        public Task<bool> IsMemberInCoachScopeAsync(int coachId, int memberId, DateTime fromUtc, DateTime toUtcExclusive, CancellationToken ct = default)
        {
            CoachScopeChecks++;
            LastScopeFromUtc = fromUtc;
            LastScopeToUtc = toUtcExclusive;
            return Task.FromResult(MemberInCoachScope);
        }

        public Task<IReadOnlyList<Session>> GetRecentHeldSessionsAsync(int classId, DateTime nowUtc, int take, CancellationToken ct = default)
        {
            LastRecentHeldTake = take;
            return Task.FromResult<IReadOnlyList<Session>>(RecentHeldSessions);
        }

        public Task<int> CountCoachAiRequestsSinceAsync(int coachId, DateTime sinceUtc, CancellationToken ct = default) => Task.FromResult(0);

        public Task<int> CountAllAiRequestsSinceAsync(DateTime sinceUtc, CancellationToken ct = default) => Task.FromResult(0);

        public Task<Class?> GetClassForAiAsync(int classId, CancellationToken ct = default) => Task.FromResult(ClassForAi);

        public Task<(IReadOnlyList<AiRecommendation> Items, int TotalCount)> GetAiRecommendationsPagedAsync(int? coachId, int? classId, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<AiRecommendation>, int)>(([], 0));

        public Task<AiRecommendation?> GetAiRecommendationByIdAsync(int id, CancellationToken ct = default) => Task.FromResult<AiRecommendation?>(null);

        public Task<AiRecommendation?> GetAiRecommendationForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<AiRecommendation?>(null);

        public Task<ClassReview?> GetMemberClassReviewAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult<ClassReview?>(null);

        public Task<bool> MemberExistsAsync(int memberId, CancellationToken ct = default) => Task.FromResult(true);

        public Task<ClassReview?> GetReviewDetailAsync(int reviewId, CancellationToken ct = default) => Task.FromResult<ClassReview?>(null);

        public Task<TrainingPlan?> GetTrainingPlanByIdAsync(int planId, CancellationToken ct = default) => Task.FromResult<TrainingPlan?>(null);

        public void AddMessage(CoachMessage message) { }

        public void AddNotifications(IEnumerable<Notification> notifications) { }

        public void AddReview(ClassReview review) { }

        public void AddBodyMeasurement(BodyMeasurement measurement) => AddedMeasurements.Add(measurement);

        public void AddAiRecommendation(AiRecommendation recommendation) => AddedRecommendations.Add(recommendation);
    }

    private sealed class FakeCoreRepository : ITrainingCoreRepository
    {
        public int? ClassCoachId { get; set; } = 1;
        public HashSet<int> EnrolledMemberIds { get; } = [];
        public bool IsSubstituteOfClass { get; set; }
        public Class? ClassForTraining { get; set; }

        public Task<Session?> GetSessionWithRosterAndAttendanceAsync(int sessionId, CancellationToken ct = default) => Task.FromResult<Session?>(null);
        public Task<Session?> GetSessionWithRosterAndAttendanceForUpdateAsync(int sessionId, CancellationToken ct = default) => Task.FromResult<Session?>(null);
        public Task<Session?> GetSessionWithRosterAndResultsAsync(int sessionId, CancellationToken ct = default) => Task.FromResult<Session?>(null);
        public Task<Session?> GetSessionWithRosterAndResultsForUpdateAsync(int sessionId, CancellationToken ct = default) => Task.FromResult<Session?>(null);
        public Task<Class?> GetClassForTrainingAsync(int classId, CancellationToken ct = default) => Task.FromResult(ClassForTraining);
        public Task<int?> GetClassCoachIdAsync(int classId, CancellationToken ct = default) => Task.FromResult(ClassCoachId);
        public Task<bool> IsMemberEnrolledAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult(EnrolledMemberIds.Contains(memberId));
        public Task<IReadOnlyList<int>> GetEnrolledMemberIdsAsync(int classId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<int>>(EnrolledMemberIds.ToList());
        public Task<bool> IsSubstituteCoachOfClassAsync(int classId, int coachId, CancellationToken ct = default) => Task.FromResult(IsSubstituteOfClass);
        public Task<IReadOnlyList<TrainingPlan>> GetTrainingPlansAsync(int classId, int? memberId, bool restrictToMemberId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<TrainingPlan>>([]);
        public Task<TrainingPlan?> GetTrainingPlanWithVersionsAsync(int id, CancellationToken ct = default) => Task.FromResult<TrainingPlan?>(null);
        public Task<TrainingPlan?> GetTrainingPlanWithVersionsForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<TrainingPlan?>(null);
        public Task<(IReadOnlyList<ProgressNote> Items, int TotalCount)> GetProgressNotesPagedAsync(int classId, int? memberId, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<ProgressNote>, int)>(([], 0));
        public Task<ProgressNote?> GetProgressNoteForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<ProgressNote?>(null);
        public Task<Enrollment?> GetEnrolledMemberWithProfileAsync(int classId, int memberId, CancellationToken ct = default) => Task.FromResult<Enrollment?>(null);
        public Task<bool> IsSubstituteCoachBetweenAsync(int classId, int coachId, DateTime fromUtc, DateTime toUtcExclusive, CancellationToken ct = default) => Task.FromResult(false);
        public Task<string> GetSettingStringAsync(string key, string defaultValue, CancellationToken ct = default) => Task.FromResult(defaultValue);
        public void AddAttendance(Attendance attendance) { }
        public void AddSessionResult(SessionResult result) { }
        public void AddTrainingPlan(TrainingPlan plan) { }
        public void AddTrainingPlanVersion(TrainingPlanVersion version) { }
        public void AddProgressNote(ProgressNote note) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddAuditLog(AuditLog entry) { }
    }

    private sealed class StubCoreService : ITrainingCoreService
    {
        public Task<SessionAttendanceResponse> GetSessionAttendancesAsync(int sessionId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<SessionAttendanceResponse> SaveSessionAttendancesAsync(int sessionId, SaveAttendancesRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<SessionResultsResponse> GetSessionResultsAsync(int sessionId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<SessionResultsResponse> SaveSessionResultsAsync(int sessionId, SaveSessionResultsRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<TrainingPlanDto>> GetTrainingPlansAsync(int classId, int? memberId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<TrainingPlanDto> CreateTrainingPlanAsync(int classId, CreateTrainingPlanRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<TrainingPlanDto> UpdateTrainingPlanAsync(int planId, UpdateTrainingPlanRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task DeleteTrainingPlanAsync(int planId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<TrainingPlanVersionDto>> GetTrainingPlanVersionsAsync(int planId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<PagedResult<ProgressNoteDto>> GetProgressNotesAsync(int classId, int? memberId, int? page, int? pageSize, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<ProgressNoteDto> CreateProgressNoteAsync(int classId, CreateProgressNoteRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<ProgressNoteDto> UpdateProgressNoteAsync(int id, UpdateProgressNoteRequest request, CancellationToken ct = default) => throw new NotImplementedException();
        public Task DeleteProgressNoteAsync(int id, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<ClassMemberProfileDto> GetClassMemberProfileAsync(int classId, int memberId, CancellationToken ct = default) => throw new NotImplementedException();
    }

    private sealed class StubClassRepository : IClassRepository
    {
        public Task<int> GetSettingIntAsync(string key, int defaultValue, CancellationToken ct = default) => Task.FromResult(defaultValue);

        public Task<(IReadOnlyList<Class> Items, int TotalCount)> GetPagedAsync(int? sportId, int? courseId, int? coachId, string? status, string? search, int page, int pageSize, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<Class?> GetByIdDetailAsync(int id, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<Class?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<Room>> GetEligibleRoomsAsync(int sportId, short minCapacity, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<List<int>> GetSharedClassIdsAsync(int classId, CancellationToken ct) => Task.FromResult<List<int>>([]);

        public Task<string?> FindScheduleConflictAsync(int classId, DateTime start, DateTime end, int excludeId, CancellationToken ct) => Task.FromResult<string?>(null);

        public Task<User?> GetActiveCoachAsync(int coachId, CancellationToken ct = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<Session>> GetOccupiedSessionsInRangeAsync(int? roomId, int? coachId, DateTime fromUtc, DateTime toUtc, int? excludeClassId = null, CancellationToken ct = default) => throw new NotImplementedException();
        public List<Notification> Notifications { get; } = [];
        public void Add(Class cls) => throw new NotImplementedException();
        public void AddNotifications(IEnumerable<Notification> notifications) => Notifications.AddRange(notifications);
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class StubUnitOfWork : IUnitOfWork
    {
        public Task<int> SaveChangesAsync(CancellationToken ct = default) => Task.FromResult(1);
    }

    private sealed class StubCurrentUser : ICurrentUserAccessor
    {
        public StubCurrentUser(int userId, string roleCode)
        {
            UserId = userId;
            RoleCode = roleCode;
        }

        public int UserId { get; }
        public string RoleCode { get; }
        public bool IsAuthenticated => true;
    }
}
