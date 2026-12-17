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
            Course = new Course { Id = 1, SportId = 2 },
            Sessions = [new Session { SeqNo = 1, StartsAt = DateTime.UtcNow.AddDays(3), EndsAt = DateTime.UtcNow.AddDays(3).AddHours(1), Status = SessionStatuses.Scheduled }]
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
            Course = new Course { Id = 1, SportId = 2 },
            Sessions = [new Session { SeqNo = 1, StartsAt = DateTime.UtcNow.AddDays(3), EndsAt = DateTime.UtcNow.AddDays(3).AddHours(1), Status = SessionStatuses.Scheduled }]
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
            Course = new Course { Id = 2, SportId = 99 },
            Sessions = [new Session { SeqNo = 1, StartsAt = DateTime.UtcNow.AddDays(3), EndsAt = DateTime.UtcNow.AddDays(3).AddHours(1), Status = SessionStatuses.Scheduled }]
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

    [Fact]
    public async Task EnrollAsyncRequiresMemberIdWhenReceptionistEnrollsOnBehalf()
    {
        var cls = new Class
        {
            Id = 5,
            Name = "Yoga",
            Capacity = 20,
            Price = 0,
            Status = ClassStatuses.Open,
            Course = new Course { Id = 1, SportId = 2 },
            Sessions = [new Session { SeqNo = 1, StartsAt = DateTime.UtcNow.AddDays(3), EndsAt = DateTime.UtcNow.AddDays(3).AddHours(1), Status = SessionStatuses.Scheduled }]
        };
        var enrollRepo = new FakeEnrollmentRepo { Class = cls, Member = new User { Id = 10, Status = ActiveStatuses.Active } };
        var uow = new FakeUow();
        var service = CreateService(enrollRepo, uow, new FakeUser(3, RoleCodes.Receptionist));

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() =>
            service.EnrollAsync(new CreateEnrollmentRequest { ClassId = 5 }));

        Assert.Equal("Vui lòng chọn học viên.", ex.Message);
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task EnrollAsyncReceptionistEnrollsTheChosenMember()
    {
        var cls = new Class
        {
            Id = 5,
            Name = "Yoga",
            Capacity = 20,
            Price = 0,
            Status = ClassStatuses.Open,
            Course = new Course { Id = 1, SportId = 2 },
            Sessions = [new Session { SeqNo = 1, StartsAt = DateTime.UtcNow.AddDays(3), EndsAt = DateTime.UtcNow.AddDays(3).AddHours(1), Status = SessionStatuses.Scheduled }]
        };
        var enrollRepo = new FakeEnrollmentRepo { Class = cls, Member = new User { Id = 44, Status = ActiveStatuses.Active } };
        var service = CreateService(enrollRepo, new FakeUow(), new FakeUser(3, RoleCodes.Receptionist));

        EnrollmentResultDto result = await service.EnrollAsync(new CreateEnrollmentRequest { ClassId = 5, MemberId = 44 });

        Assert.Equal(44, result.MemberId);
    }

    [Fact]
    public void CanCancelEnrollmentFollowsUc28()
    {
        DateTime now = new DateTime(2026, 12, 3, 5, 0, 0, DateTimeKind.Utc);

        Assert.True(EnrollmentService.CanCancelEnrollment(EnrollmentStatuses.PendingPayment, now.AddDays(-3), now));
        Assert.True(EnrollmentService.CanCancelEnrollment(EnrollmentStatuses.Enrolled, now.AddMinutes(1), now));
        Assert.True(EnrollmentService.CanCancelEnrollment(EnrollmentStatuses.Enrolled, null, now));
        Assert.False(EnrollmentService.CanCancelEnrollment(EnrollmentStatuses.Enrolled, now, now));
        Assert.False(EnrollmentService.CanCancelEnrollment(EnrollmentStatuses.Enrolled, now.AddHours(-1), now));
        Assert.False(EnrollmentService.CanCancelEnrollment(EnrollmentStatuses.AwaitingChoice, now.AddDays(5), now));
    }

    [Theory]
    [InlineData(EnrollmentStatuses.PendingPayment)]
    [InlineData(EnrollmentStatuses.Enrolled)]
    public async Task ReceptionistCannotCancelEnrollment(string status)
    {
        Enrollment enrollment = BuildEnrollment(status, memberId: 10);
        var uow = new FakeUow();
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, uow, new FakeUser(3, RoleCodes.Receptionist));

        await Assert.ThrowsAsync<ForbiddenException>(() => service.CancelAsync(1, new CancelEnrollmentRequest()));

        Assert.Equal(status, enrollment.Status);
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task CancelAsyncRejectsEnrolledAfterFirstActiveSessionStarted()
    {
        Enrollment enrollment = BuildEnrollment(EnrollmentStatuses.Enrolled, memberId: 10);
        enrollment.Class.Status = ClassStatuses.Open;
        enrollment.Class.Sessions =
        [
            new Session { Id = 1, StartsAt = DateTime.UtcNow.AddDays(-2), Status = SessionStatuses.Cancelled },
            new Session { Id = 2, StartsAt = DateTime.UtcNow.AddHours(-1), Status = SessionStatuses.Scheduled },
            new Session { Id = 3, StartsAt = DateTime.UtcNow.AddDays(2), Status = SessionStatuses.Scheduled }
        ];
        var uow = new FakeUow();
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, uow);

        await Assert.ThrowsAsync<BusinessException>(() => service.CancelAsync(1, new CancelEnrollmentRequest()));
        Assert.Equal(EnrollmentStatuses.Enrolled, enrollment.Status);
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task CancelAsyncAllowsEnrolledWhenOnlyCancelledSessionHasStarted()
    {
        Enrollment enrollment = BuildEnrollment(EnrollmentStatuses.Enrolled, memberId: 10);
        enrollment.Class.Status = ClassStatuses.Open;
        enrollment.Class.Sessions =
        [
            new Session { Id = 1, StartsAt = DateTime.UtcNow.AddDays(-2), Status = SessionStatuses.Cancelled },
            new Session { Id = 2, StartsAt = DateTime.UtcNow.AddDays(1), Status = SessionStatuses.Scheduled }
        ];
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, new FakeUow());

        EnrollmentResultDto result = await service.CancelAsync(1, new CancelEnrollmentRequest());

        Assert.Equal(EnrollmentStatuses.Cancelled, result.Status);
    }

    [Fact]
    public async Task CancelAsyncAllowsPendingPaymentAnyTime()
    {
        Enrollment enrollment = BuildEnrollment(EnrollmentStatuses.PendingPayment, memberId: 10);
        enrollment.Class.Sessions = [new Session { Id = 2, StartsAt = DateTime.UtcNow.AddDays(-1), Status = SessionStatuses.Scheduled }];
        enrollment.OrderEnrollments = [new Order { Id = 5, Status = OrderStatuses.Pending }];
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, new FakeUow());

        EnrollmentResultDto result = await service.CancelAsync(1, new CancelEnrollmentRequest());

        Assert.Equal(EnrollmentStatuses.Cancelled, result.Status);
        Assert.Equal(OrderStatuses.Cancelled, enrollment.OrderEnrollments.First().Status);
    }

    [Fact]
    public async Task GetMyScheduleCanCancelUsesFirstActiveSessionStart()
    {
        var cls = new Class
        {
            Id = 5,
            Name = "Bơi",
            // StartDate is still in the future, but the first real session already started.
            StartDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(5)),
            Enrollments = [new Enrollment { Id = 9, MemberId = 10, Status = EnrollmentStatuses.Enrolled }]
        };
        var session = new Session { Id = 1, ClassId = 5, Class = cls, StartsAt = DateTime.UtcNow.AddDays(1), EndsAt = DateTime.UtcNow.AddDays(1).AddHours(1) };
        var repo = new FakeEnrollmentRepo
        {
            MemberSessions = [session],
            FirstSessionStarts = new Dictionary<int, DateTime> { { 5, DateTime.UtcNow.AddHours(-1) } }
        };
        var service = CreateService(repo, new FakeUow());

        MemberScheduleResponse result = await service.GetMyScheduleAsync(null, null);

        Assert.False(result.Sessions[0].CanCancel);
        Assert.Equal(9, result.Sessions[0].EnrollmentId);
    }

    [Fact]
    public async Task ChooseOptionRejectsMemberAfterChoiceDeadline()
    {
        Enrollment enrollment = BuildEnrollment(EnrollmentStatuses.AwaitingChoice, memberId: 10);
        enrollment.ChoiceDeadline = DateTime.UtcNow.AddMinutes(-1);
        var uow = new FakeUow();
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, uow);

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() =>
            service.ChooseCancelledClassOptionAsync(1, new CancelledClassChoiceRequest { Choice = "REFUND" }));

        Assert.Equal("Đã quá hạn chọn phương án, vui lòng liên hệ trung tâm", ex.Message);
        Assert.Equal(EnrollmentStatuses.AwaitingChoice, enrollment.Status);
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task ChooseOptionRejectsReceptionistOnPendingDecision()
    {
        Enrollment enrollment = BuildEnrollment(EnrollmentStatuses.PendingDecision, memberId: 10);
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, new FakeUow(), new FakeUser(3, RoleCodes.Receptionist));

        await Assert.ThrowsAsync<BusinessException>(() =>
            service.ChooseCancelledClassOptionAsync(1, new CancelledClassChoiceRequest { Choice = "REFUND" }));
    }

    [Fact]
    public async Task ChooseOptionLetsManagerRefundPendingDecision()
    {
        Enrollment enrollment = BuildEnrollment(EnrollmentStatuses.PendingDecision, memberId: 10);
        enrollment.ChoiceDeadline = DateTime.UtcNow.AddDays(-1);
        var uow = new FakeUow();
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, uow, new FakeUser(1, RoleCodes.Manager));

        EnrollmentResultDto result = await service.ChooseCancelledClassOptionAsync(1, new CancelledClassChoiceRequest { Choice = "REFUND" });

        Assert.Equal(EnrollmentStatuses.AwaitingRefund, result.Status);
        Assert.Equal(1, uow.SaveCalls);
    }

    [Fact]
    public async Task ChooseOptionRejectsSecondChoiceWhilePaidTransferIsPending()
    {
        Enrollment enrollment = BuildEnrollment(EnrollmentStatuses.AwaitingChoice, memberId: 10);
        enrollment.ChoiceDeadline = DateTime.UtcNow.AddDays(3);
        enrollment.OrderSourceEnrollments =
        [
            new Order
            {
                Id = 50,
                Status = OrderStatuses.Pending,
                Enrollment = new Enrollment { Id = 2, Status = EnrollmentStatuses.PendingPayment }
            }
        ];
        var uow = new FakeUow();
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, uow);

        await Assert.ThrowsAsync<ConflictException>(() =>
            service.ChooseCancelledClassOptionAsync(1, new CancelledClassChoiceRequest { Choice = "REFUND" }));
        Assert.Equal(0, uow.SaveCalls);
    }

    [Fact]
    public async Task ChooseOptionAllowsNewChoiceAfterPaidTransferExpired()
    {
        Enrollment enrollment = BuildEnrollment(EnrollmentStatuses.AwaitingChoice, memberId: 10);
        enrollment.ChoiceDeadline = DateTime.UtcNow.AddDays(3);
        enrollment.OrderSourceEnrollments =
        [
            new Order
            {
                Id = 50,
                Status = OrderStatuses.Expired,
                Enrollment = new Enrollment { Id = 2, Status = EnrollmentStatuses.Expired }
            }
        ];
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, new FakeUow());

        EnrollmentResultDto result = await service.ChooseCancelledClassOptionAsync(1, new CancelledClassChoiceRequest { Choice = "REFUND" });

        Assert.Equal(EnrollmentStatuses.AwaitingRefund, result.Status);
    }

    [Fact]
    public async Task ChooseOptionForbidsMemberActingOnAnotherMembersEnrollment()
    {
        Enrollment enrollment = BuildEnrollment(EnrollmentStatuses.AwaitingChoice, memberId: 99);
        enrollment.ChoiceDeadline = DateTime.UtcNow.AddDays(3);
        var service = CreateService(new FakeEnrollmentRepo { Enrollment = enrollment }, new FakeUow());

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            service.ChooseCancelledClassOptionAsync(1, new CancelledClassChoiceRequest { Choice = "REFUND" }));
    }

    private static Enrollment BuildEnrollment(string status, int memberId)
    {
        return new Enrollment
        {
            Id = 1,
            ClassId = 5,
            MemberId = memberId,
            Status = status,
            Class = new Class { Id = 5, Name = "Bơi Sáng", Price = 1000000, Status = ClassStatuses.Cancelled }
        };
    }

    private static EnrollmentService CreateService(FakeEnrollmentRepo enrollRepo, FakeUow uow)
    {
        return CreateService(enrollRepo, uow, new FakeUser(10, RoleCodes.Member));
    }

    private static EnrollmentService CreateService(FakeEnrollmentRepo enrollRepo, FakeUow uow, FakeUser user)
    {
        return new EnrollmentService(
            enrollRepo,
            new FakeClassRepo(),
            uow,
            user,
            new CreateEnrollmentRequestValidator(),
            new CancelledClassChoiceRequestValidator(),
            NullLogger<EnrollmentService>.Instance);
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
        public List<Notification> Notifications { get; } = [];
        public Enrollment? Enrollment { get; set; }
        public List<Session> MemberSessions { get; set; } = [];
        public Dictionary<int, DateTime> FirstSessionStarts { get; set; } = [];

        public Task<Class?> GetClassForEnrollmentAsync(int classId, CancellationToken ct = default) => Task.FromResult(Class);
        public Task<User?> GetActiveMemberAsync(int memberId, CancellationToken ct = default) => Task.FromResult(Member);
        public Task<IReadOnlyList<Enrollment>> GetMemberActiveEnrollmentsWithSessionsAsync(int memberId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<Enrollment>>(ExistingEnrollments);
        public Task<Enrollment?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(Enrollment);
        public Task<bool> OrderCodeExistsAsync(string orderCode, CancellationToken ct = default) => Task.FromResult(false);
        public Task<IReadOnlyList<Class>> GetUnreviewedClassesAsync(int memberId, CancellationToken ct) => Task.FromResult<IReadOnlyList<Class>>([]);
        public Task<IReadOnlyList<Session>> GetMemberSessionsAsync(int memberId, DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>(MemberSessions);
        public Task<IReadOnlyDictionary<int, DateTime>> GetFirstActiveSessionStartsAsync(IReadOnlyCollection<int> classIds, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyDictionary<int, DateTime>>(FirstSessionStarts);
        public Task<IReadOnlyList<Order>> GetMemberPendingOrdersAsync(int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Order>>([]);
        public Task<SCMS.Domain.Entities.Membership?> GetMemberActiveMembershipAsync(int memberId, CancellationToken ct = default) => Task.FromResult<SCMS.Domain.Entities.Membership?>(null);
        public Task<IReadOnlyList<Enrollment>> GetMemberAwaitingChoiceEnrollmentsAsync(int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Enrollment>>([]);
        public Task<IReadOnlyList<Session>> GetCoachSessionsAsync(int coachId, DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<bool> HasRecognizedPaymentInChainAsync(int enrollmentId, CancellationToken ct = default)
            => Task.FromResult(Enrollment != null && Enrollment.OrderEnrollments.Any(o =>
                o.PaidAt != null ||
                o.Status == OrderStatuses.Paid ||
                (o.Status == OrderStatuses.Resolved && (o.Resolution == "ACCEPTED" || o.Resolution == "TRANSFERRED"))));
        public Task<long> GetRecognizedPaidAmountAsync(int enrollmentId, CancellationToken ct = default)
            => Task.FromResult(Enrollment?.Class?.Price ?? 0L);
        public void Add(Enrollment enrollment) => enrollment.Id = 77;
        public void AddOrder(Order order) { order.Id = 88; Orders.Add(order); }
        public void AddNotification(Notification notification) => Notifications.Add(notification);
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeClassRepo : IClassRepository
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
}
