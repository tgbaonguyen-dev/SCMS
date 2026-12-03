using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Scheduling.Enrollments;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class EnrollmentServiceTests
{
    [Fact]
    public async Task EnrollAsyncEnrollsImmediatelyWhenClassIsFree()
    {
        var cls = new Class
        {
            Id = 5,
            Name = "Yoga Miễn Phí",
            Capacity = 20,
            Price = 0,
            Status = ClassStatuses.Open,
            Course = new Course { Id = 1, SportId = 2 }
        };
        var enrollRepo = new FakeEnrollmentRepo { Class = cls, Member = new User { Id = 10, Status = ActiveStatuses.Active } };
        var uow = new FakeUow();
        var service = CreateService(enrollRepo, uow);

        EnrollmentResultDto result = await service.EnrollAsync(new CreateEnrollmentRequest { ClassId = 5 });

        Assert.Equal(EnrollmentStatuses.Enrolled, result.Status);
        Assert.Null(result.OrderCode);
        Assert.Equal(1, uow.SaveCalls);
    }

    [Fact]
    public async Task EnrollAsyncCreatesPendingOrderWhenClassHasPrice()
    {
        var cls = new Class
        {
            Id = 5,
            Name = "Bơi Cơ Bản",
            Capacity = 20,
            Price = 1200000,
            Status = ClassStatuses.Open,
            Course = new Course { Id = 1, SportId = 2 }
        };
        var enrollRepo = new FakeEnrollmentRepo { Class = cls, Member = new User { Id = 10, Status = ActiveStatuses.Active } };
        var uow = new FakeUow();
        var service = CreateService(enrollRepo, uow);

        EnrollmentResultDto result = await service.EnrollAsync(new CreateEnrollmentRequest { ClassId = 5 });

        Assert.Equal(EnrollmentStatuses.PendingPayment, result.Status);
        Assert.NotNull(result.OrderCode);
        Assert.StartsWith("DH", result.OrderCode);
        Assert.Equal(10, result.OrderCode!.Length);
        Assert.Equal(1200000, result.Amount);
        Assert.Single(enrollRepo.Orders);
    }

    [Fact]
    public async Task EnrollAsyncBlocksSameSportPerBr9()
    {
        var cls = new Class
        {
            Id = 6,
            Name = "Bơi Tối",
            Capacity = 20,
            Price = 1000000,
            Status = ClassStatuses.Open,
            Course = new Course { Id = 2, SportId = 99 }
        };
        var existing = new Enrollment
        {
            Id = 1,
            MemberId = 10,
            Status = EnrollmentStatuses.Enrolled,
            Class = new Class
            {
                Id = 5,
                Name = "Bơi Sáng",
                Course = new Course { Id = 1, SportId = 99 }
            }
        };

        var enrollRepo = new FakeEnrollmentRepo
        {
            Class = cls,
            Member = new User { Id = 10, Status = ActiveStatuses.Active },
            ExistingEnrollments = [existing]
        };
        var service = CreateService(enrollRepo, new FakeUow());

        await Assert.ThrowsAsync<ConflictException>(() =>
            service.EnrollAsync(new CreateEnrollmentRequest { ClassId = 6 }));
    }

    private static EnrollmentService CreateService(FakeEnrollmentRepo enrollRepo, FakeUow uow)
    {
        return new EnrollmentService(
            enrollRepo,
            new FakeClassRepo(),
            uow,
            new FakeUser(),
            new CreateEnrollmentRequestValidator(),
            new CancelledClassChoiceRequestValidator(),
            NullLogger<EnrollmentService>.Instance);
    }

    private sealed class FakeUser : ICurrentUserAccessor
    {
        public int UserId => 10;
        public string RoleCode => "MEMBER";
        public bool IsAuthenticated => true;
    }

    private sealed class FakeUow : IUnitOfWork
    {
        public int SaveCalls { get; private set; }
        public Task<int> SaveChangesAsync(CancellationToken ct = default) { SaveCalls++; return Task.FromResult(1); }
    }

    private sealed class FakeEnrollmentRepo : IEnrollmentRepository
    {
        public Class? Class { get; set; }
        public User? Member { get; set; }
        public List<Enrollment> ExistingEnrollments { get; set; } = [];
        public List<Order> Orders { get; } = [];

        public Task<Class?> GetClassForEnrollmentAsync(int classId, CancellationToken ct = default) => Task.FromResult(Class);
        public Task<User?> GetActiveMemberAsync(int memberId, CancellationToken ct = default) => Task.FromResult(Member);
        public Task<IReadOnlyList<Enrollment>> GetMemberActiveEnrollmentsWithSessionsAsync(int memberId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<Enrollment>>(ExistingEnrollments);
        public Task<Enrollment?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<Enrollment?>(null);
        public Task<bool> OrderCodeExistsAsync(string orderCode, CancellationToken ct = default) => Task.FromResult(false);
        public Task<IReadOnlyList<Session>> GetMemberSessionsAsync(int memberId, DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<IReadOnlyList<Order>> GetMemberPendingOrdersAsync(int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Order>>([]);
        public Task<SCMS.Domain.Entities.Membership?> GetMemberActiveMembershipAsync(int memberId, CancellationToken ct = default) => Task.FromResult<SCMS.Domain.Entities.Membership?>(null);
        public Task<IReadOnlyList<Enrollment>> GetMemberAwaitingChoiceEnrollmentsAsync(int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Enrollment>>([]);
        public Task<IReadOnlyList<Session>> GetCoachSessionsAsync(int coachId, DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public void Add(Enrollment enrollment) => enrollment.Id = 77;
        public void AddOrder(Order order) { order.Id = 88; Orders.Add(order); }
    }

    private sealed class FakeClassRepo : IClassRepository
    {
        public Task<(IReadOnlyList<Class> Items, int TotalCount)> GetPagedAsync(int? sportId, int? courseId, int? coachId, string? status, string? search, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<Class>, int)>(([], 0));
        public Task<Class?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<Class?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<IReadOnlyList<Room>> GetEligibleRoomsAsync(int sportId, short minCapacity, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Room>>([]);
        public Task<User?> GetActiveCoachAsync(int coachId, CancellationToken ct = default) => Task.FromResult<User?>(null);
        public Task<IReadOnlyList<Session>> GetOccupiedSessionsInRangeAsync(int? roomId, int? coachId, DateTime fromUtc, DateTime toUtc, int? excludeClassId = null, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<int> GetSettingIntAsync(string key, int defaultValue, CancellationToken ct = default) => Task.FromResult(defaultValue);
        public void Add(Class cls) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
    }
}
