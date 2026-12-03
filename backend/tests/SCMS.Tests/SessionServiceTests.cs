using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Scheduling.Sessions;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class SessionServiceTests
{
    [Fact]
    public async Task CancelAsyncRejectsWithinPolicyWindowWhenNotEmergency()
    {
        var session = new Session
        {
            Id = 10,
            ClassId = 1,
            SeqNo = 1,
            StartsAt = DateTime.UtcNow.AddHours(2),
            EndsAt = DateTime.UtcNow.AddHours(3),
            Status = SessionStatuses.Scheduled,
            Class = new Class { Id = 1, Name = "Yoga" }
        };

        var service = CreateService(new FakeSessionRepo { Session = session }, new FakeClassRepo(), new FakeRoomRepo(), new FakeRoomClosureRepo(), new FakeUow());

        await Assert.ThrowsAsync<BusinessException>(() => service.CancelAsync(10, new CancelSessionRequest
        {
            IsEmergency = false,
            Reason = "Bận đột xuất"
        }));
    }

    [Fact]
    public async Task CancelAsyncAllowsEmergencyWithinPolicyWindow()
    {
        var session = new Session
        {
            Id = 10,
            ClassId = 1,
            SeqNo = 1,
            CoachId = 5,
            StartsAt = DateTime.UtcNow.AddHours(2),
            EndsAt = DateTime.UtcNow.AddHours(3),
            Status = SessionStatuses.Scheduled,
            Class = new Class
            {
                Id = 1,
                Name = "Yoga",
                Enrollments = [new Enrollment { MemberId = 20, Status = EnrollmentStatuses.Enrolled }]
            }
        };

        var sessionRepo = new FakeSessionRepo { Session = session };
        var uow = new FakeUow();
        var service = CreateService(sessionRepo, new FakeClassRepo(), new FakeRoomRepo(), new FakeRoomClosureRepo(), uow);

        SessionCalendarItemDto result = await service.CancelAsync(10, new CancelSessionRequest
        {
            IsEmergency = true,
            Reason = "Mất điện toàn khu"
        });

        Assert.Equal(SessionStatuses.Cancelled, result.Status);
        Assert.True(session.IsEmergency);
        Assert.Equal(2, sessionRepo.Notifications.Count);
        Assert.Equal(1, uow.SaveCalls);
    }

    private static SessionService CreateService(
        FakeSessionRepo sessionRepo,
        FakeClassRepo classRepo,
        FakeRoomRepo roomRepo,
        FakeRoomClosureRepo closureRepo,
        FakeUow uow)
    {
        return new SessionService(
            sessionRepo,
            classRepo,
            roomRepo,
            closureRepo,
            uow,
            new RescheduleSessionRequestValidator(),
            new CancelSessionRequestValidator(),
            new SubstituteCoachRequestValidator(),
            NullLogger<SessionService>.Instance);
    }

    private sealed class FakeUow : IUnitOfWork
    {
        public int SaveCalls { get; private set; }
        public Task<int> SaveChangesAsync(CancellationToken ct = default) { SaveCalls++; return Task.FromResult(1); }
    }

    private sealed class FakeSessionRepo : ISessionRepository
    {
        public Session? Session { get; set; }
        public List<Notification> Notifications { get; } = [];
        public Task<IReadOnlyList<Session>> GetCalendarAsync(DateTime? fromUtc, DateTime? toUtc, int? roomId, int? coachId, int? classId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<Session?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(Session);
        public Task<Session?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult(Session);
        public void AddNotifications(IEnumerable<Notification> notifications) => Notifications.AddRange(notifications);
    }

    private sealed class FakeClassRepo : IClassRepository
    {
        public Task<(IReadOnlyList<Class> Items, int TotalCount)> GetPagedAsync(int? sportId, int? courseId, int? coachId, string? status, string? search, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<Class>, int)>(([], 0));
        public Task<Class?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<Class?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<IReadOnlyList<Room>> GetEligibleRoomsAsync(int sportId, short minCapacity, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Room>>([]);
        public Task<User?> GetActiveCoachAsync(int coachId, CancellationToken ct = default) => Task.FromResult<User?>(null);
        public Task<IReadOnlyList<Session>> GetOccupiedSessionsInRangeAsync(int? roomId, int? coachId, DateTime fromUtc, DateTime toUtc, int? excludeClassId = null, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<int> GetSettingIntAsync(string key, int defaultValue, CancellationToken ct = default) => Task.FromResult(defaultValue);
        public void Add(Class cls) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
    }

    private sealed class FakeRoomRepo : IRoomRepository
    {
        public Task<(IReadOnlyList<Room> Items, int TotalCount)> GetPagedAsync(string? search, int? sportId, string? status, int? minCapacity, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<Room>, int)>(([], 0));
        public Task<Room?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult<Room?>(null);
        public Task<Room?> GetByIdWithSportsAsync(int id, CancellationToken ct = default) => Task.FromResult<Room?>(null);
        public Task<Room?> GetByIdWithEquipmentsAsync(int id, CancellationToken ct = default) => Task.FromResult<Room?>(null);
        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(false);
        public Task<IReadOnlyList<string>> GetCapacityConflictClassNamesAsync(int roomId, short newCapacity, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<string>>([]);
        public void Add(Room room) { }
    }

    private sealed class FakeRoomClosureRepo : IRoomClosureRepository
    {
        public Task<(IReadOnlyList<(RoomClosure Closure, string RoomName)> Items, int TotalCount)> GetPagedAsync(int? roomId, DateTime? fromUtc, DateTime? toUtc, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<(RoomClosure, string)>, int)>(([], 0));
        public Task<RoomClosure?> GetByIdAsync(int id, CancellationToken ct = default) => Task.FromResult<RoomClosure?>(null);
        public Task<IReadOnlyList<RoomClosure>> GetActiveOverlappingAsync(int roomId, DateTime fromUtc, DateTime toUtc, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<RoomClosure>>([]);
        public Task<List<Session>> GetAffectedScheduledSessionsAsync(int roomId, DateTime startsAtUtc, DateTime endsAtUtc, CancellationToken ct = default) => Task.FromResult(new List<Session>());
        public Task<bool> HasSessionConflictAsync(int roomId, int coachId, DateTime startsAtUtc, DateTime endsAtUtc, int? excludeSessionId = null, CancellationToken ct = default) => Task.FromResult(false);
        public void Add(RoomClosure closure) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
    }
}
