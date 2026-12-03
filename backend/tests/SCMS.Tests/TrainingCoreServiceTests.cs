using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Services.Training.Core;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Training;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class TrainingCoreServiceTests
{
    [Fact]
    public void IsSessionEditableReturnsFalseAfterCutoffOrWhenLocked()
    {
        var yesterday = new Session { StartsAt = DateTime.UtcNow.AddDays(-2) };
        var lockedToday = new Session { StartsAt = DateTime.UtcNow, AttendanceLockedAt = DateTime.UtcNow };
        var upcoming = new Session { StartsAt = DateTime.UtcNow.AddDays(1) };

        Assert.False(TrainingCoreService.IsSessionEditable(yesterday));
        Assert.False(TrainingCoreService.IsSessionEditable(lockedToday));
        Assert.True(TrainingCoreService.IsSessionEditable(upcoming));
    }

    [Fact]
    public void CreateTrainingPlanValidatorRequiresMemberIdForMemberScope()
    {
        var validator = new CreateTrainingPlanRequestValidator();

        var invalid = validator.Validate(new CreateTrainingPlanRequest
        {
            Scope = "MEMBER",
            MemberId = null,
            Title = "Giáo án riêng",
            Content = "Tập 3 buổi/tuần",
            EffectiveDate = new DateOnly(2026, 12, 5)
        });
        Assert.False(invalid.IsValid);

        var valid = validator.Validate(new CreateTrainingPlanRequest
        {
            Scope = "CLASS",
            Title = "Giáo án lớp",
            Content = "Tuần 1-4",
            EffectiveDate = new DateOnly(2026, 12, 5)
        });
        Assert.True(valid.IsValid);
    }

    [Fact]
    public async Task SaveSessionAttendancesDoesNotDuplicateWhenRepoPerformsFixup()
    {
        var member = new User { Id = 10, FullName = "Nguyen Van A" };
        var session = new Session
        {
            Id = 5,
            CoachId = 1,
            StartsAt = DateTime.UtcNow.AddHours(2),
            Class = new Class
            {
                Id = 3,
                CoachId = 1,
                Enrollments = [new Enrollment { MemberId = 10, Member = member, Status = EnrollmentStatuses.Enrolled }]
            }
        };
        var repo = new FixupTrainingCoreRepository(session, null);
        var service = CreateService(repo);

        SessionAttendanceResponse response = await service.SaveSessionAttendancesAsync(5, new SaveAttendancesRequest
        {
            Items = [new AttendanceItemInput { MemberId = 10, Status = "PRESENT" }]
        });

        Assert.Single(session.Attendances);
        Assert.Single(response.Items);
        Assert.Equal("PRESENT", response.Items[0].Status);
    }

    [Fact]
    public async Task SaveSessionResultsDoesNotDuplicateWhenRepoPerformsFixup()
    {
        var member = new User { Id = 10, FullName = "Nguyen Van A" };
        var session = new Session
        {
            Id = 5,
            CoachId = 1,
            StartsAt = DateTime.UtcNow.AddHours(2),
            Class = new Class
            {
                Id = 3,
                CoachId = 1,
                Enrollments = [new Enrollment { MemberId = 10, Member = member, Status = EnrollmentStatuses.Enrolled }]
            }
        };
        var repo = new FixupTrainingCoreRepository(session, null);
        var service = CreateService(repo);

        SessionResultsResponse response = await service.SaveSessionResultsAsync(5, new SaveSessionResultsRequest
        {
            Items =
            [
                new SessionResultItemInput
                {
                    MemberId = 10,
                    CompletionLevel = 4,
                    Notes = "Tot",
                    Metrics = [new SessionResultMetricDto { Name = "Squat", Value = "60", Unit = "kg" }]
                }
            ]
        });

        Assert.Single(session.SessionResults);
        Assert.Single(response.Items);
        Assert.Equal((short)4, response.Items[0].CompletionLevel);
        Assert.Single(response.Items[0].Metrics);
    }

    [Fact]
    public async Task UpdateTrainingPlanDoesNotDuplicateVersionWhenRepoPerformsFixup()
    {
        var plan = new TrainingPlan
        {
            Id = 7,
            ClassId = 3,
            Class = new Class { Id = 3, CoachId = 1, EndDate = new DateOnly(2026, 12, 31) },
            TrainingPlanVersions =
            [
                new TrainingPlanVersion
                {
                    Id = 1,
                    PlanId = 7,
                    VersionNo = 1,
                    Title = "v1",
                    Content = "Initial",
                    EffectiveFrom = new DateOnly(2026, 12, 1),
                    EffectiveTo = new DateOnly(2026, 12, 31)
                }
            ]
        };
        var repo = new FixupTrainingCoreRepository(null, plan);
        var service = CreateService(repo);

        TrainingPlanDto response = await service.UpdateTrainingPlanAsync(7, new UpdateTrainingPlanRequest
        {
            Title = "v2",
            Content = "Updated",
            EffectiveDate = new DateOnly(2026, 12, 5)
        });

        Assert.Equal(2, plan.TrainingPlanVersions.Count);
        Assert.Equal(2, response.CurrentVersionNo);
        Assert.Equal("v2", response.Title);
    }

    private static TrainingCoreService CreateService(ITrainingCoreRepository repo)
    {
        return new TrainingCoreService(
            repo,
            new StubUnitOfWork(),
            new StubCurrentUser(),
            new CreateTrainingPlanRequestValidator(),
            NullLogger<TrainingCoreService>.Instance);
    }

    private sealed class FixupTrainingCoreRepository : ITrainingCoreRepository
    {
        private readonly Session? _session;
        private readonly TrainingPlan? _plan;

        public FixupTrainingCoreRepository(Session? session, TrainingPlan? plan)
        {
            _session = session;
            _plan = plan;
        }

        public Task<Session?> GetSessionWithRosterAndAttendanceAsync(int sessionId, CancellationToken ct = default)
            => Task.FromResult(_session);

        public Task<Session?> GetSessionWithRosterAndResultsAsync(int sessionId, CancellationToken ct = default)
            => Task.FromResult(_session);

        public Task<Class?> GetClassForTrainingAsync(int classId, CancellationToken ct = default)
            => Task.FromResult<Class?>(null);

        public Task<IReadOnlyList<TrainingPlan>> GetTrainingPlansAsync(int classId, int? memberId, bool restrictToMemberId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<TrainingPlan>>([]);

        public Task<TrainingPlan?> GetTrainingPlanWithVersionsAsync(int id, CancellationToken ct = default)
            => Task.FromResult(_plan);

        public Task<(IReadOnlyList<ProgressNote> Items, int TotalCount)> GetProgressNotesPagedAsync(int classId, int? memberId, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<ProgressNote>, int)>(([], 0));

        public Task<ProgressNote?> GetProgressNoteForUpdateAsync(int id, CancellationToken ct = default)
            => Task.FromResult<ProgressNote?>(null);

        // Simulate EF Core relationship fix-up attaching new child entities to the tracked parent.
        public void AddAttendance(Attendance attendance) => _session?.Attendances.Add(attendance);

        public void AddSessionResult(SessionResult result) => _session?.SessionResults.Add(result);

        public void AddTrainingPlan(TrainingPlan plan) { }

        public void AddTrainingPlanVersion(TrainingPlanVersion version) => _plan?.TrainingPlanVersions.Add(version);

        public void AddProgressNote(ProgressNote note) { }
    }

    private sealed class StubUnitOfWork : IUnitOfWork
    {
        public Task<int> SaveChangesAsync(CancellationToken ct = default) => Task.FromResult(1);
    }

    private sealed class StubCurrentUser : ICurrentUserAccessor
    {
        public int UserId => 1;
        public string RoleCode => "COACH";
        public bool IsAuthenticated => true;
    }
}
