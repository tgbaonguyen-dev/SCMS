using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Catalog.Sports;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class SportServiceTests
{
    [Fact]
    public async Task CreateAsyncRejectsBlankName()
    {
        var repo = new FakeSportRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        await Assert.ThrowsAsync<ValidationException>(() =>
            service.CreateAsync(new CreateSportRequest { Name = "   " }));

        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task CreateAsyncRejectsDuplicateName()
    {
        var repo = new FakeSportRepository { NameExists = true };
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        await Assert.ThrowsAsync<ConflictException>(() =>
            service.CreateAsync(new CreateSportRequest { Name = "Bơi lội" }));

        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task CreateAsyncTrimsNameAndSetsActiveStatus()
    {
        var repo = new FakeSportRepository();
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        SportDto result = await service.CreateAsync(new CreateSportRequest
        {
            Name = "  Yoga  ",
            Description = "  Lớp yoga cơ bản  "
        });

        Assert.Equal("Yoga", result.Name);
        Assert.Equal("Lớp yoga cơ bản", result.Description);
        Assert.Equal(ActiveStatuses.Active, result.Status);
        Assert.Equal(1, uow.SaveCalls);
    }

    [Fact]
    public async Task DeleteAsyncBlocksSportWithExistingCourses()
    {
        var sport = new Sport { Id = 1, Name = "Bơi", Status = ActiveStatuses.Active };
        var repo = new FakeSportRepository { Existing = sport, HasCourses = true };
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(1));

        Assert.Null(sport.DeletedAt);
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task DeleteAsyncSoftDeletesUnusedSport()
    {
        var sport = new Sport { Id = 1, Name = "Bơi", Status = ActiveStatuses.Active };
        var repo = new FakeSportRepository { Existing = sport, HasCourses = false };
        var uow = new FakeUnitOfWork();
        var service = CreateService(repo, uow);

        await service.DeleteAsync(1);

        Assert.NotNull(sport.DeletedAt);
        Assert.Equal(1, uow.SaveCalls);
    }

    private static SportService CreateService(FakeSportRepository repo, FakeUnitOfWork uow)
    {
        return new SportService(
            repo,
            uow,
            new FakeCurrentUser(),
            new CreateSportRequestValidator(),
            new UpdateSportRequestValidator(),
            NullLogger<SportService>.Instance);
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

    private sealed class FakeSportRepository : ISportRepository
    {
        public Sport? Existing { get; set; }
        public bool NameExists { get; set; }
        public bool HasCourses { get; set; }
        public List<Sport> Added { get; } = [];

        public Task<(IReadOnlyList<(Sport Sport, int CourseCount)> Items, int TotalCount)> GetPagedAsync(
            string? search, string? status, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<(Sport, int)>, int)>(([], 0));

        public Task<Sport?> GetByIdAsync(int id, CancellationToken ct = default)
            => Task.FromResult(Existing != null && Existing.Id == id ? Existing : null);

        public Task<Sport?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
            => GetByIdAsync(id, ct);

        public Task<(Sport Sport, int CourseCount)?> GetByIdWithCourseCountAsync(int id, CancellationToken ct = default)
            => Task.FromResult<(Sport, int)?>(Existing != null && Existing.Id == id ? (Existing, 0) : null);

        public Task<List<Sport>> GetTrackedByIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default)
            => Task.FromResult(new List<Sport>());

        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default)
            => Task.FromResult(NameExists);

        public Task<bool> HasActiveCoursesAsync(int sportId, CancellationToken ct = default)
            => Task.FromResult(HasCourses);

        public Task<int> CountActiveCoursesAsync(int sportId, CancellationToken ct = default)
            => Task.FromResult(HasCourses ? 1 : 0);

        public void Add(Sport sport)
        {
            sport.Id = 10;
            Added.Add(sport);
        }

        public void AddAuditLog(AuditLog log) { }
    }
}
