using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Catalog.Closures;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class ClosureServiceTests
{
    [Fact]
    public async Task RoomClosureCreateRejectsInvalidTimeRange()
    {
        var service = CreateRoomClosureService(new FakeRoomClosureRepo(), new FakeRoomRepo(), new FakeUow());
        var now = DateTime.UtcNow;

        await Assert.ThrowsAsync<ValidationException>(() => service.CreateAsync(new CreateRoomClosureRequest
        {
            RoomId = 1,
            ClosureType = ClosureTypes.Maintenance,
            StartsAt = now.AddHours(2),
            EndsAt = now.AddHours(1)
        }));
    }

    [Fact]
    public async Task RoomClosureCreateCancelsAffectedSessionAndNotifiesMembers()
    {
        DateOnly futureDay = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(14);
        DateTime sessionStart = futureDay.ToDateTime(new TimeOnly(2, 0), DateTimeKind.Utc);
        DateTime sessionEnd = futureDay.ToDateTime(new TimeOnly(3, 0), DateTimeKind.Utc);
        DateTime closureStart = futureDay.ToDateTime(new TimeOnly(1, 0), DateTimeKind.Utc);
        DateTime closureEnd = futureDay.ToDateTime(new TimeOnly(5, 0), DateTimeKind.Utc);

        var session = new Session
        {
            Id = 50,
            ClassId = 10,
            SeqNo = 2,
            RoomId = 1,
            CoachId = 5,
            StartsAt = sessionStart,
            EndsAt = sessionEnd,
            Status = SessionStatuses.Scheduled,
            Room = new Room { Id = 1, Name = "Studio A" },
            Coach = new User { Id = 5, FullName = "Coach A" },
            Class = new Class
            {
                Id = 10,
                Name = "Yoga Sáng",
                Enrollments = [new Enrollment { MemberId = 20, Status = EnrollmentStatuses.Enrolled }]
            }
        };

        var closureRepo = new FakeRoomClosureRepo { Affected = [session] };
        var roomRepo = new FakeRoomRepo { Room = new Room { Id = 1, Name = "Studio A" } };
        var uow = new FakeUow();
        var service = CreateRoomClosureService(closureRepo, roomRepo, uow);

        RoomClosureDto dto = await service.CreateAsync(new CreateRoomClosureRequest
        {
            RoomId = 1,
            ClosureType = ClosureTypes.Maintenance,
            StartsAt = closureStart,
            EndsAt = closureEnd,
            Reason = "Bảo trì điều hòa",
            SessionActions = [new SessionClosureActionInput { SessionId = 50, Action = "CANCEL", Reason = "Bảo trì điều hòa" }]
        });

        Assert.Equal(ClosureStatuses.Active, dto.Status);
        Assert.Equal(SessionStatuses.Cancelled, session.Status);
        Assert.Equal(2, closureRepo.Notifications.Count); // 1 member + 1 coach
        Assert.Equal(3, uow.SaveCalls);
    }

    [Fact]
    public async Task HolidayClosureCreatePushesSessionToEndAndExtendsClassEndDate()
    {
        DateOnly baseDay = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(14);
        int daysUntilMonday = ((int)DayOfWeek.Monday - (int)baseDay.DayOfWeek + 7) % 7;
        DateOnly monday = baseDay.AddDays(daysUntilMonday);
        DateOnly wednesday = monday.AddDays(2);
        DateOnly friday = monday.AddDays(4);
        DateOnly nextMonday = monday.AddDays(7);

        var cls = new Class
        {
            Id = 11,
            Name = "Bơi T2-4-6",
            Course = new Course { SportId = 1 },
            DaysOfWeek = [1, 3, 5],
            StartTime = new TimeOnly(8, 0),
            EndTime = new TimeOnly(9, 0),
            StartDate = monday,
            EndDate = friday,
            Enrollments = [new Enrollment { MemberId = 30, Status = EnrollmentStatuses.Enrolled }]
        };
        var affected = new Session
        {
            Id = 60,
            ClassId = 11,
            SeqNo = 2,
            RoomId = 1,
            CoachId = 5,
            StartsAt = wednesday.ToDateTime(new TimeOnly(1, 0), DateTimeKind.Utc),
            EndsAt = wednesday.ToDateTime(new TimeOnly(2, 0), DateTimeKind.Utc),
            Status = SessionStatuses.Scheduled,
            Class = cls,
            Room = new Room { Id = 1, Name = "Hồ bơi 1" },
            Coach = new User { Id = 5, FullName = "Coach B" }
        };
        cls.Sessions.Add(affected);

        var holidayRepo = new FakeHolidayRepo { Affected = [affected] };
        var roomClosureRepo = new FakeRoomClosureRepo();
        var uow = new FakeUow();
        var service = new HolidayClosureService(
            holidayRepo,
            roomClosureRepo,
            new FakeRoomRepo { Room = new Room { Id = 1, Status = ActiveStatuses.Active, Capacity = 20, Sports = [new Sport { Id = 1 }] } },
            new FakeClassRepo(),
            uow,
            new FakeCurrentUser(),
            new PreviewHolidayClosureConflictsRequestValidator(),
            new CreateHolidayClosureRequestValidator(),
            new UpdateHolidayClosureRequestValidator(),
            new PushHolidaySessionRequestValidator(),
            NullLogger<HolidayClosureService>.Instance);

        await service.CreateAsync(new CreateHolidayClosureRequest
        {
            Name = "Nghỉ bảo trì",
            StartDate = wednesday,
            EndDate = wednesday,
            SessionActions = [new SessionClosureActionInput { SessionId = 60, Action = "PUSH_TO_END" }]
        });

        // Next Mon/Wed/Fri after Friday is the following Monday (UTC+7 08:00 -> UTC 01:00)
        Assert.Equal(nextMonday, cls.EndDate);
        Assert.Equal(nextMonday.ToDateTime(new TimeOnly(1, 0), DateTimeKind.Utc), affected.StartsAt);
        Assert.Equal(3, uow.SaveCalls);
    }

    private static RoomClosureService CreateRoomClosureService(
        FakeRoomClosureRepo closureRepo,
        FakeRoomRepo roomRepo,
        FakeUow uow)
    {
        return new RoomClosureService(
            closureRepo,
            roomRepo,
            new FakeHolidayRepo(),
            new FakeClassRepo(),
            uow,
            new FakeCurrentUser(),
            new PreviewRoomClosureConflictsRequestValidator(),
            new CreateRoomClosureRequestValidator(),
            new UpdateRoomClosureRequestValidator(),
            NullLogger<RoomClosureService>.Instance);
    }

    private sealed class FakeCurrentUser : ICurrentUserAccessor
    {
        public int UserId => 1;
        public string RoleCode => "MANAGER";
        public bool IsAuthenticated => true;
    }

    private sealed class FakeUow : IUnitOfWork
    {
        public int SaveCalls { get; private set; }
        public Task<int> SaveChangesAsync(CancellationToken ct = default)
        {
            SaveCalls++;
            return Task.FromResult(1);
        }
    }

    private sealed class FakeRoomClosureRepo : IRoomClosureRepository
    {
        public List<Session> Affected { get; set; } = [];
        public List<Notification> Notifications { get; } = [];

        public Task<(IReadOnlyList<(RoomClosure Closure, string RoomName)> Items, int TotalCount)> GetPagedAsync(
            int? roomId, DateTime? fromUtc, DateTime? toUtc, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<(RoomClosure, string)>, int)>(([], 0));

        public Task<RoomClosure?> GetByIdAsync(int id, CancellationToken ct = default) => Task.FromResult<RoomClosure?>(null);

        public Task<IReadOnlyList<RoomClosure>> GetActiveOverlappingAsync(int roomId, DateTime fromUtc, DateTime toUtc, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<RoomClosure>>([]);

        public Task<List<Session>> GetAffectedScheduledSessionsAsync(int roomId, DateTime startsAtUtc, DateTime endsAtUtc, CancellationToken ct = default)
            => Task.FromResult(Affected);

        public Task<bool> HasSessionConflictAsync(int roomId, int coachId, DateTime startsAtUtc, DateTime endsAtUtc, int? excludeSessionId = null, CancellationToken ct = default)
            => Task.FromResult(false);

        public void Add(RoomClosure closure) => closure.Id = 7;
        public void AddNotifications(IEnumerable<Notification> notifications) => Notifications.AddRange(notifications);
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeHolidayRepo : IHolidayClosureRepository
    {
        public List<Session> Affected { get; set; } = [];
        public List<Notification> Notifications { get; } = [];

        public Task<bool> HasStartedSessionAsync(DateTime dayStart, DateTime now, CancellationToken ct) => Task.FromResult(false);

        public Task<IReadOnlyList<HolidayClosure>> GetByYearAsync(int? year, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<HolidayClosure>>([]);

        public Task<IReadOnlyList<HolidayClosure>> GetFromDateAsync(DateOnly fromDate, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<HolidayClosure>>([]);

        public Task<HolidayClosure?> GetByIdAsync(int id, CancellationToken ct = default)
            => Task.FromResult<HolidayClosure?>(null);

        public Task<bool> HasOverlapAsync(DateOnly startDate, DateOnly endDate, int? excludeId = null, CancellationToken ct = default)
            => Task.FromResult(false);

        public Task<List<Session>> GetAffectedScheduledSessionsAsync(DateTime startsAtUtc, DateTime endsAtUtc, CancellationToken ct = default)
            => Task.FromResult(Affected);

        public Task<Session?> GetSessionForPushAsync(int sessionId, CancellationToken ct = default)
            => Task.FromResult<Session?>(null);

        public void Add(HolidayClosure closure) => closure.Id = 8;
        public void AddNotifications(IEnumerable<Notification> notifications) => Notifications.AddRange(notifications);
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeRoomRepo : IRoomRepository
    {
        public Room? Room { get; set; }

        public Task<(IReadOnlyList<Room> Items, int TotalCount)> GetPagedAsync(string? search, int? sportId, string? status, int? minCapacity, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<Room>, int)>(([], 0));
        public Task<Room?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult(Room);
        public Task<Room?> GetByIdWithSportsAsync(int id, CancellationToken ct = default) => Task.FromResult(Room);
        public Task<Room?> GetByIdWithEquipmentsAsync(int id, CancellationToken ct = default) => Task.FromResult(Room);
        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(false);
        public Task<IReadOnlyList<string>> GetCapacityConflictClassNamesAsync(int roomId, short newCapacity, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<string>>([]);
        public Task<IReadOnlyList<string>> GetRemovedSportConflictClassNamesAsync(int roomId, IReadOnlyCollection<int> removedSportIds, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<string>>([]);
        public void Add(Room room) { }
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
