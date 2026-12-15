using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class ClassServiceTests
{
    [Fact]
    public void GenerateSlotsSkipsHolidayAndFollowsIsoDaysOfWeek()
    {
        // Mon 2026-12-07, Wed 2026-12-09 (holiday!), Fri 2026-12-11, Mon 2026-12-14
        var holidays = new List<HolidayClosure>
        {
            new HolidayClosure
            {
                Id = 1,
                Name = "Holiday",
                StartDate = new DateOnly(2026, 12, 9),
                EndDate = new DateOnly(2026, 12, 9)
            }
        };

        List<ScheduleSlotDto> slots = ClassService.GenerateSlots(
            startDate: new DateOnly(2026, 12, 7),
            daysOfWeek: [1, 3, 5],
            startTime: new TimeOnly(18, 0),
            endTime: new TimeOnly(19, 30),
            standardSessions: 3,
            holidays: holidays);

        Assert.Equal(3, slots.Count);
        Assert.Equal(new DateOnly(2026, 12, 7), slots[0].Date);
        Assert.Equal(new DateOnly(2026, 12, 11), slots[1].Date);
        Assert.Equal(new DateOnly(2026, 12, 14), slots[2].Date);
        Assert.Equal(new DateTime(2026, 12, 7, 11, 0, 0, DateTimeKind.Utc), slots[0].StartsAt);
        Assert.Equal(new DateTime(2026, 12, 7, 12, 30, 0, DateTimeKind.Utc), slots[0].EndsAt);
    }

    [Fact]
    public void CreateClassValidatorRejectsNonIsoDayOfWeek()
    {
        var validator = new CreateClassRequestValidator();
        var result = validator.Validate(new CreateClassRequest
        {
            CourseId = 1,
            Name = "Yoga Sáng",
            CoachId = 2,
            RoomId = 3,
            MaxStudents = 20,
            Price = 1000000,
            StartDate = new DateOnly(2026, 12, 7),
            DaysOfWeek = [0, 8],
            StartTime = new TimeOnly(7, 0),
            EndTime = new TimeOnly(8, 0)
        });

        Assert.False(result.IsValid);
    }

    [Fact]
    public async Task GetByIdAsyncForbidsCoachWhoDoesNotTeachTheClass()
    {
        var service = CreateService(BuildClass(), new FakeUser(77, RoleCodes.Coach));

        ForbiddenException ex = await Assert.ThrowsAsync<ForbiddenException>(() => service.GetByIdAsync(1));

        Assert.Equal("Bạn không có quyền xem lớp này", ex.Message);
    }

    [Fact]
    public async Task GetByIdAsyncShowsHealthInfoToClassCoach()
    {
        var service = CreateService(BuildClass(), new FakeUser(5, RoleCodes.Coach));

        ClassDetailDto dto = await service.GetByIdAsync(1);

        Assert.True(dto.Roster[0].HasHealthFlag);
        Assert.True(dto.Roster[0].AiConsent);
    }

    [Fact]
    public async Task GetByIdAsyncAllowsSubstituteCoachWithoutHealthInfo()
    {
        Class cls = BuildClass();
        cls.Sessions.Add(new Session { Id = 2, SeqNo = 2, CoachId = 8, IsSubstitute = true, Status = SessionStatuses.Scheduled });
        var service = CreateService(cls, new FakeUser(8, RoleCodes.Coach));

        ClassDetailDto dto = await service.GetByIdAsync(1);

        Assert.Equal(1, dto.Id);
        Assert.Null(dto.Roster[0].HasHealthFlag);
        Assert.Null(dto.Roster[0].AiConsent);
    }

    [Fact]
    public async Task GetByIdAsyncShowsHealthInfoToSubstituteCoachOnTeachingDay()
    {
        Class cls = BuildClass();
        DateTime nowUtc = DateTime.UtcNow;
        cls.Sessions.Add(new Session
        {
            Id = 2,
            SeqNo = 2,
            CoachId = 8,
            IsSubstitute = true,
            Status = SessionStatuses.Scheduled,
            StartsAt = nowUtc,
            EndsAt = nowUtc.AddHours(1)
        });
        var service = CreateService(cls, new FakeUser(8, RoleCodes.Coach));

        ClassDetailDto dto = await service.GetByIdAsync(1);

        Assert.True(dto.Roster[0].HasHealthFlag);
        Assert.True(dto.Roster[0].AiConsent);
    }

    [Theory]
    [InlineData(RoleCodes.Manager, true)]
    [InlineData(RoleCodes.Receptionist, false)]
    public async Task GetByIdAsyncKeepsAccessForManagerAndReceptionist(string role, bool expectHealth)
    {
        var service = CreateService(BuildClass(), new FakeUser(1, role));

        ClassDetailDto dto = await service.GetByIdAsync(1);

        Assert.Equal(expectHealth, dto.Roster[0].HasHealthFlag.HasValue);
        Assert.Equal(expectHealth, dto.Roster[0].AiConsent.HasValue);
    }

    private static Class BuildClass()
    {
        var cls = new Class
        {
            Id = 1,
            Name = "Bơi Sáng",
            CoachId = 5,
            Capacity = 10,
            Status = ClassStatuses.Open
        };
        cls.Sessions.Add(new Session { Id = 1, SeqNo = 1, CoachId = 5, Status = SessionStatuses.Scheduled });
        cls.Enrollments.Add(new Enrollment
        {
            Id = 1,
            MemberId = 20,
            Status = EnrollmentStatuses.Enrolled,
            Member = new User { Id = 20, FullName = "HV A", MemberProfile = new MemberProfile { HasHealthFlag = true, AiConsent = true } }
        });
        return cls;
    }

    private static ClassService CreateService(Class cls, FakeUser user)
    {
        return new ClassService(
            new FakeClassRepo { Class = cls },
            null!,
            null!,
            null!,
            null!,
            new FakeUow(),
            user,
            new PreviewScheduleRequestValidator(),
            new CreateClassRequestValidator(),
            new UpdateClassRequestValidator(),
            new ChangeClassCoachRequestValidator(),
            new CancelClassRequestValidator(),
            NullLogger<ClassService>.Instance);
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
        public Task<int> SaveChangesAsync(CancellationToken ct = default) => Task.FromResult(1);
    }

    private sealed class FakeClassRepo : IClassRepository
    {
        public Class? Class { get; set; }
        public Task<(IReadOnlyList<Class> Items, int TotalCount)> GetPagedAsync(int? sportId, int? courseId, int? coachId, string? status, string? search, int page, int pageSize, CancellationToken ct = default)
            => Task.FromResult<(IReadOnlyList<Class>, int)>(([], 0));
        public Task<Class?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult(Class);
        public Task<Class?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(Class);
        public Task<IReadOnlyList<Room>> GetEligibleRoomsAsync(int sportId, short minCapacity, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Room>>([]);
        public Task<List<int>> GetSharedClassIdsAsync(int classId, CancellationToken ct) => Task.FromResult<List<int>>([]);

        public Task<string?> FindScheduleConflictAsync(int classId, DateTime start, DateTime end, int excludeId, CancellationToken ct) => Task.FromResult<string?>(null);

        public Task<User?> GetActiveCoachAsync(int coachId, CancellationToken ct = default) => Task.FromResult<User?>(null);
        public Task<IReadOnlyList<Session>> GetOccupiedSessionsInRangeAsync(int? roomId, int? coachId, DateTime fromUtc, DateTime toUtc, int? excludeClassId = null, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<int> GetSettingIntAsync(string key, int defaultValue, CancellationToken ct = default) => Task.FromResult(defaultValue);
        public List<AuditLog> AuditLogs { get; } = [];
        public void Add(Class cls) { }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddAuditLog(AuditLog log) => AuditLogs.Add(log);
    }
}
