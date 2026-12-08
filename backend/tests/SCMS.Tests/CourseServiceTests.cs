using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Catalog.Courses;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class CourseServiceTests
{
    [Fact]
    public async Task CreateAsyncRejectsInvalidLevel()
    {
        var courseRepo = new FakeCourseRepository();
        var sportRepo = new FakeSportRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(courseRepo, sportRepo, uow);

        var request = new CreateCourseRequest
        {
            SportId = 1,
            Name = "Bơi cơ bản",
            Level = "EXPERT",
            StandardSessions = 12,
            LearningOutcomes = "Bơi ếch 25m",
            Syllabus = "Buổi 1-12",
            SuggestedPrice = 1200000
        };

        await Assert.ThrowsAsync<ValidationException>(() => service.CreateAsync(request));
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task CreateAsyncRejectsInactiveSport()
    {
        var courseRepo = new FakeCourseRepository();
        var sportRepo = new FakeSportRepository
        {
            Sport = new Sport { Id = 1, Name = "Bơi", Status = ActiveStatuses.Inactive }
        };
        var uow = new FakeUnitOfWork();
        var service = CreateService(courseRepo, sportRepo, uow);

        var request = new CreateCourseRequest
        {
            SportId = 1,
            Name = "Bơi cơ bản",
            Level = CourseLevels.Basic,
            StandardSessions = 12,
            LearningOutcomes = "Bơi ếch 25m",
            Syllabus = "Buổi 1-12",
            SuggestedPrice = 1200000
        };

        await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(request));
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task UpdateAsyncBlocksCourseWithOpenOrOngoingClasses()
    {
        var course = new Course
        {
            Id = 3,
            SportId = 1,
            Name = "Bơi cơ bản",
            Status = CourseStatuses.Active,
            LearningOutcome = "Bơi ếch",
            Syllabus = "12 buổi"
        };

        var courseRepo = new FakeCourseRepository
        {
            Existing = course,
            BlockingClasses = ["Bơi K01"]
        };
        var sportRepo = new FakeSportRepository
        {
            Sport = new Sport { Id = 1, Name = "Bơi", Status = ActiveStatuses.Active }
        };
        var uow = new FakeUnitOfWork();
        var service = CreateService(courseRepo, sportRepo, uow);

        var request = new UpdateCourseRequest
        {
            SportId = 1,
            Name = "Bơi cơ bản mới",
            Level = CourseLevels.Basic,
            StandardSessions = 12,
            LearningOutcomes = "Bơi ếch 50m",
            Syllabus = "Buổi 1-12",
            SuggestedPrice = 1500000
        };

        var ex = await Assert.ThrowsAsync<ConflictException>(() => service.UpdateAsync(3, request));
        Assert.Contains("Bơi K01", ex.Message);
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task DiscontinueAsyncSetsStatusToDiscontinued()
    {
        var course = new Course
        {
            Id = 3,
            SportId = 1,
            Name = "Bơi cơ bản",
            Status = CourseStatuses.Active,
            LearningOutcome = "Bơi ếch",
            Syllabus = "12 buổi"
        };

        var courseRepo = new FakeCourseRepository { Existing = course };
        var sportRepo = new FakeSportRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(courseRepo, sportRepo, uow);

        CourseDto dto = await service.DiscontinueAsync(3);

        Assert.Equal(CourseStatuses.Discontinued, course.Status);
        Assert.Equal(CourseStatuses.Discontinued, dto.Status);
        Assert.Equal(1, uow.SaveCalls);
        // Updates must load the tracked entity, not the read-only (AsNoTracking) one.
        Assert.Equal(1, courseRepo.ForUpdateCalls);
    }

    [Fact]
    public async Task DeleteAsyncBlocksCourseThatHasHadClasses()
    {
        var course = new Course
        {
            Id = 3,
            SportId = 1,
            Name = "Bơi cơ bản",
            Status = CourseStatuses.Active,
            LearningOutcome = "Bơi ếch",
            Syllabus = "12 buổi"
        };

        var courseRepo = new FakeCourseRepository { Existing = course, HasClasses = true };
        var sportRepo = new FakeSportRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(courseRepo, sportRepo, uow);

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(3));
        Assert.Null(course.DeletedAt);
        Assert.Equal(0, uow.SaveCalls);
    }

    private static CourseService CreateService(
        FakeCourseRepository courseRepo,
        FakeSportRepository sportRepo,
        FakeUnitOfWork uow)
    {
        return new CourseService(
            courseRepo,
            sportRepo,
            uow,
            new FakeCurrentUser(),
            new CreateCourseRequestValidator(),
            new UpdateCourseRequestValidator(),
            NullLogger<CourseService>.Instance);
    }

    private sealed class FakeCurrentUser : ICurrentUserAccessor
    {
        public int UserId => 1;
        public string RoleCode => "MANAGER";
        public bool IsAuthenticated => true;
    }

    private sealed class FakeUnitOfWork : IUnitOfWork
    {
        public int SaveCalls { get; private set; }

        public Task<int> SaveChangesAsync(CancellationToken ct = default)
        {
            SaveCalls++;
            return Task.FromResult(1);
        }
    }

    private sealed class FakeCourseRepository : ICourseRepository
    {
        public Course? Existing { get; set; }
        public IReadOnlyList<string> BlockingClasses { get; set; } = [];
        public bool HasClasses { get; set; }

        public Task<(IReadOnlyList<(Course Course, string SportName, int ClassCount)> Items, int TotalCount)> GetPagedAsync(
            string? search, int? sportId, string? status, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<(Course, string, int)>, int)>(([], 0));

        public Task<(Course Course, string SportName, int ClassCount)?> GetByIdDetailAsync(int id, CancellationToken ct = default)
            => Task.FromResult<(Course, string, int)?>(Existing != null && Existing.Id == id ? (Existing, "Bơi", 0) : null);

        public Task<Course?> GetByIdAsync(int id, CancellationToken ct = default)
            => Task.FromResult(Existing != null && Existing.Id == id ? Existing : null);

        public Task<Course?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
        {
            ForUpdateCalls++;
            return Task.FromResult(Existing != null && Existing.Id == id ? Existing : null);
        }

        public int ForUpdateCalls { get; private set; }

        public Task<bool> ExistsByNameInSportAsync(int sportId, string name, int? excludeId = null, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<IReadOnlyList<string>> GetBlockingEditClassNamesAsync(int courseId, CancellationToken ct = default)
            => Task.FromResult(BlockingClasses);

        public Task<bool> HasAnyClassAsync(int courseId, CancellationToken ct = default)
            => Task.FromResult(HasClasses);

        public void Add(Course course)
        {
            course.Id = 42;
        }

        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeSportRepository : ISportRepository
    {
        public Sport? Sport { get; set; }

        public Task<(IReadOnlyList<(Sport Sport, int CourseCount)> Items, int TotalCount)> GetPagedAsync(
            string? search, string? status, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<(Sport, int)>, int)>(([], 0));

        public Task<Sport?> GetByIdAsync(int id, CancellationToken ct = default)
            => Task.FromResult(Sport != null && Sport.Id == id ? Sport : null);

        public Task<Sport?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
            => GetByIdAsync(id, ct);

        public Task<(Sport Sport, int CourseCount)?> GetByIdWithCourseCountAsync(int id, CancellationToken ct = default)
            => Task.FromResult<(Sport, int)?>(null);

        public Task<List<Sport>> GetTrackedByIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default)
            => Task.FromResult(new List<Sport>());

        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<bool> HasActiveCoursesAsync(int sportId, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<int> CountActiveCoursesAsync(int sportId, CancellationToken ct = default)
            => Task.FromResult(0);

        public void Add(Sport sport)
        {
        }

        public void AddAuditLog(AuditLog log) { }
    }
}
