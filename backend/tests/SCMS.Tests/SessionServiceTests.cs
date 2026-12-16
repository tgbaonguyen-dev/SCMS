using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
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

        var service = CreateService(new FakeSessionRepo { Session = session }, new FakeRoomRepo(), new FakeHolidayRepo(), new FakeUow());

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
            Room = BuildRoom(7, 20),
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
        var service = CreateService(sessionRepo, new FakeRoomRepo(), new FakeHolidayRepo(), uow);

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

    [Fact]
    public async Task CancelAsyncRejectsSessionThatAlreadyStartedEvenInEmergency()
    {
        Session session = BuildSession(DateTime.UtcNow.AddMinutes(-10));
        var service = CreateService(new FakeSessionRepo { Session = session }, new FakeRoomRepo(), new FakeHolidayRepo(), new FakeUow());

        await Assert.ThrowsAsync<BusinessException>(() => service.CancelAsync(10, new CancelSessionRequest
        {
            IsEmergency = true,
            Reason = "Mất điện toàn khu"
        }));
    }

    [Fact]
    public void CancelValidatorRequiresReasonFrom5To500Characters()
    {
        var validator = new CancelSessionRequestValidator();

        Assert.False(validator.Validate(new CancelSessionRequest { Reason = "" }).IsValid);
        Assert.False(validator.Validate(new CancelSessionRequest { Reason = "ốm" }).IsValid);
        Assert.False(validator.Validate(new CancelSessionRequest { Reason = new string('a', 501) }).IsValid);
        Assert.True(validator.Validate(new CancelSessionRequest { Reason = "HLV ốm đột xuất" }).IsValid);
    }

    [Fact]
    public void RescheduleValidatorRequiresReasonOnlyWhenEmergency()
    {
        var validator = new RescheduleSessionRequestValidator();
        DateTime start = DateTime.UtcNow.AddDays(3);

        var noReason = new RescheduleSessionRequest { NewRoomId = 1, NewStartsAt = start, NewEndsAt = start.AddHours(1), Reason = "" };
        Assert.True(validator.Validate(noReason).IsValid);

        noReason.IsEmergency = true;
        Assert.False(validator.Validate(noReason).IsValid);

        var shortReason = new RescheduleSessionRequest { NewRoomId = 1, NewStartsAt = start, NewEndsAt = start.AddHours(1), Reason = "abc" };
        Assert.False(validator.Validate(shortReason).IsValid);
    }

    [Fact]
    public async Task RescheduleAsyncMovesSessionAndNotifiesParticipants()
    {
        Session session = BuildSession(DateTime.UtcNow.AddDays(2));
        var sessionRepo = new FakeSessionRepo { Session = session };
        var uow = new FakeUow();
        var service = CreateService(sessionRepo, new FakeRoomRepo { Room = BuildRoom(sportId: 7, capacity: 20) }, new FakeHolidayRepo(), uow);
        DateTime newStart = DateTime.UtcNow.AddDays(3);

        await service.RescheduleAsync(10, new RescheduleSessionRequest
        {
            NewRoomId = 3,
            NewStartsAt = newStart,
            NewEndsAt = newStart.AddMinutes(90),
            Reason = "Đổi phòng to hơn"
        });

        Assert.Equal(3, session.RoomId);
        Assert.Equal(newStart, session.StartsAt);
        Assert.Equal(2, sessionRepo.Notifications.Count);
        Assert.Equal(1, uow.SaveCalls);
    }

    [Fact]
    public async Task RescheduleAsyncRejectsNewStartInThePast()
    {
        Session session = BuildSession(DateTime.UtcNow.AddDays(2));
        var uow = new FakeUow();
        var service = CreateService(new FakeSessionRepo { Session = session }, new FakeRoomRepo { Room = BuildRoom(7, 20) }, new FakeHolidayRepo(), uow);
        DateTime newStart = DateTime.UtcNow.AddHours(-2);

        await Assert.ThrowsAsync<BusinessException>(() => service.RescheduleAsync(10, new RescheduleSessionRequest
        {
            NewRoomId = 3,
            NewStartsAt = newStart,
            NewEndsAt = newStart.AddMinutes(60)
        }));
        Assert.Equal(0, uow.SaveCalls);
    }

    [Theory]
    [InlineData(29)]
    [InlineData(241)]
    public async Task RescheduleAsyncRejectsDurationOutside30To240Minutes(int minutes)
    {
        Session session = BuildSession(DateTime.UtcNow.AddDays(2));
        var service = CreateService(new FakeSessionRepo { Session = session }, new FakeRoomRepo { Room = BuildRoom(7, 20) }, new FakeHolidayRepo(), new FakeUow());
        DateTime newStart = DateTime.UtcNow.AddDays(3);

        await Assert.ThrowsAsync<BusinessException>(() => service.RescheduleAsync(10, new RescheduleSessionRequest
        {
            NewRoomId = 3,
            NewStartsAt = newStart,
            NewEndsAt = newStart.AddMinutes(minutes)
        }));
    }

    [Fact]
    public async Task RescheduleAsyncRejectsHolidayDate()
    {
        Session session = BuildSession(DateTime.UtcNow.AddDays(2));
        var service = CreateService(
            new FakeSessionRepo { Session = session },
            new FakeRoomRepo { Room = BuildRoom(7, 20) },
            new FakeHolidayRepo { HasOverlap = true },
            new FakeUow());
        DateTime newStart = DateTime.UtcNow.AddDays(3);

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() => service.RescheduleAsync(10, new RescheduleSessionRequest
        {
            NewRoomId = 3,
            NewStartsAt = newStart,
            NewEndsAt = newStart.AddMinutes(60)
        }));
        Assert.Contains("nghỉ lễ", ex.Message);
    }

    [Fact]
    public async Task RescheduleAsyncRejectsDraftSession()
    {
        Session session = BuildSession(DateTime.UtcNow.AddDays(2));
        session.Status = SessionStatuses.Draft;
        var service = CreateService(new FakeSessionRepo { Session = session }, new FakeRoomRepo { Room = BuildRoom(7, 20) }, new FakeHolidayRepo(), new FakeUow());
        DateTime newStart = DateTime.UtcNow.AddDays(3);

        await Assert.ThrowsAsync<BusinessException>(() => service.RescheduleAsync(10, new RescheduleSessionRequest
        {
            NewRoomId = 3,
            NewStartsAt = newStart,
            NewEndsAt = newStart.AddMinutes(60)
        }));
    }

    [Fact]
    public async Task RescheduleAsyncWithin12HoursRequiresEmergency()
    {
        Session session = BuildSession(DateTime.UtcNow.AddHours(5));
        var service = CreateService(new FakeSessionRepo { Session = session }, new FakeRoomRepo { Room = BuildRoom(7, 20) }, new FakeHolidayRepo(), new FakeUow());
        DateTime newStart = DateTime.UtcNow.AddDays(1);

        await Assert.ThrowsAsync<BusinessException>(() => service.RescheduleAsync(10, new RescheduleSessionRequest
        {
            NewRoomId = 3,
            NewStartsAt = newStart,
            NewEndsAt = newStart.AddMinutes(60)
        }));
    }

    [Fact]
    public async Task RescheduleAsyncRejectsOtherSportEvenWithEmergency()
    {
        DateTime newStart = DateTime.UtcNow.AddDays(3);
        var request = new RescheduleSessionRequest
        {
            NewRoomId = 3,
            NewStartsAt = newStart,
            NewEndsAt = newStart.AddMinutes(60),
            Reason = "Hồ bơi bảo trì gấp"
        };

        Session normal = BuildSession(DateTime.UtcNow.AddDays(2));
        var normalService = CreateService(new FakeSessionRepo { Session = normal }, new FakeRoomRepo { Room = BuildRoom(99, 20) }, new FakeHolidayRepo(), new FakeUow());
        await Assert.ThrowsAsync<BusinessException>(() => normalService.RescheduleAsync(10, request));

        Session emergency = BuildSession(DateTime.UtcNow.AddDays(2));
        var uow = new FakeUow();
        var emergencyService = CreateService(new FakeSessionRepo { Session = emergency }, new FakeRoomRepo { Room = BuildRoom(99, 20) }, new FakeHolidayRepo(), uow);
        request.IsEmergency = true;
        await Assert.ThrowsAsync<BusinessException>(() => emergencyService.RescheduleAsync(10, request));
        Assert.False(emergency.IsEmergency);
        Assert.Equal(0, uow.SaveCalls);
    }

    private static Session BuildSession(DateTime startsAt)
    {
        return new Session
        {
            Id = 10,
            ClassId = 1,
            SeqNo = 1,
            CoachId = 5,
            RoomId = 2,
            Room = BuildRoom(2, 20),
            StartsAt = startsAt,
            EndsAt = startsAt.AddHours(1),
            Status = SessionStatuses.Scheduled,
            Class = new Class
            {
                Id = 1,
                Name = "Yoga",
                Capacity = 15,
                Course = new Course { Id = 1, SportId = 7 },
                Enrollments = [new Enrollment { MemberId = 20, Status = EnrollmentStatuses.Enrolled }]
            }
        };
    }

    private static Room BuildRoom(int sportId, short capacity)
    {
        return new Room
        {
            Id = 3,
            Name = "Phòng 3",
            Capacity = capacity,
            Status = ActiveStatuses.Active,
            Sports = [new Sport { Id = sportId, Name = "Môn" }]
        };
    }

    private static SessionService CreateService(
        FakeSessionRepo sessionRepo,
        FakeRoomRepo roomRepo,
        FakeHolidayRepo holidayRepo,
        FakeUow uow,
        FakeClassRepo? classRepo = null)
    {
        return new SessionService(
            sessionRepo,
            classRepo ?? new FakeClassRepo(),
            roomRepo,
            new FakeRoomClosureRepo(),
            holidayRepo,
            uow,
            new FakeUser(),
            new RescheduleSessionRequestValidator(),
            new CancelSessionRequestValidator(),
            new SubstituteCoachRequestValidator(),
            NullLogger<SessionService>.Instance);
    }

    private sealed class FakeUser : ICurrentUserAccessor
    {
        public int UserId => 1;
        public string RoleCode => RoleCodes.Manager;
        public bool IsAuthenticated => true;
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
        public List<AuditLog> AuditLogs { get; } = [];
        public Task<IReadOnlyList<Session>> GetCalendarAsync(DateTime? fromUtc, DateTime? toUtc, int? roomId, int? coachId, int? classId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<Session?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(Session);
        public Task<Session?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult(Session);
        public void AddNotifications(IEnumerable<Notification> notifications) => Notifications.AddRange(notifications);
        public void AddAuditLog(AuditLog log) => AuditLogs.Add(log);
    }

    private sealed class FakeClassRepo : IClassRepository
    {
        public User? ActiveCoach { get; set; }
        public Task<(IReadOnlyList<Class> Items, int TotalCount)> GetPagedAsync(int? sportId, int? courseId, int? coachId, string? status, string? search, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<Class>, int)>(([], 0));
        public Task<Class?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<Class?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<Class?>(null);
        public Task<IReadOnlyList<Room>> GetEligibleRoomsAsync(int sportId, short minCapacity, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Room>>([]);
        public Task<List<int>> GetSharedClassIdsAsync(int classId, CancellationToken ct) => Task.FromResult<List<int>>([]);

        public Task<string?> FindScheduleConflictAsync(int classId, DateTime start, DateTime end, int excludeId, CancellationToken ct) => Task.FromResult<string?>(null);

        public Task<User?> GetActiveCoachAsync(int coachId, CancellationToken ct = default) => Task.FromResult(ActiveCoach);
        public Task<IReadOnlyList<Session>> GetOccupiedSessionsInRangeAsync(int? roomId, int? coachId, DateTime fromUtc, DateTime toUtc, int? excludeClassId = null, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<int> GetSettingIntAsync(string key, int defaultValue, CancellationToken ct = default) => Task.FromResult(defaultValue);
        public void Add(Class cls) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeHolidayRepo : IHolidayClosureRepository
    {
        public bool HasOverlap { get; set; }
        public Task<bool> HasStartedSessionAsync(DateTime dayStart, DateTime now, CancellationToken ct) => Task.FromResult(false);

        public Task<IReadOnlyList<HolidayClosure>> GetByYearAsync(int? year, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<HolidayClosure>>([]);
        public Task<IReadOnlyList<HolidayClosure>> GetFromDateAsync(DateOnly fromDate, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<HolidayClosure>>([]);
        public Task<HolidayClosure?> GetByIdAsync(int id, CancellationToken ct = default) => Task.FromResult<HolidayClosure?>(null);
        public Task<bool> HasOverlapAsync(DateOnly startDate, DateOnly endDate, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(HasOverlap);
        public Task<List<Session>> GetAffectedScheduledSessionsAsync(DateTime startsAtUtc, DateTime endsAtUtc, CancellationToken ct = default) => Task.FromResult(new List<Session>());
        public Task<Session?> GetSessionForPushAsync(int sessionId, CancellationToken ct = default) => Task.FromResult<Session?>(null);
        public void Add(HolidayClosure closure) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeRoomRepo : IRoomRepository
    {
        public Room? Room { get; set; }
        public Task<(IReadOnlyList<Room> Items, int TotalCount)> GetPagedAsync(string? search, int? sportId, string? status, int? minCapacity, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<Room>, int)>(([], 0));
        public Task<Room?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult(Room);
        public Task<Room?> GetByIdWithSportsAsync(int id, CancellationToken ct = default) => Task.FromResult<Room?>(null);
        public Task<Room?> GetByIdWithEquipmentsAsync(int id, CancellationToken ct = default) => Task.FromResult<Room?>(null);
        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(false);
        public Task<IReadOnlyList<string>> GetCapacityConflictClassNamesAsync(int roomId, short newCapacity, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<string>>([]);
        public Task<IReadOnlyList<string>> GetRemovedSportConflictClassNamesAsync(int roomId, IReadOnlyCollection<int> removedSportIds, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<string>>([]);
        public void Add(Room room) { }
        public void AddAuditLog(AuditLog log) { }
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
        public void AddAuditLog(AuditLog log) { }
    }
}
