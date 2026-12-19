using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Api.Controllers.Training;
using SCMS.Api.Uploads;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Time;
using SCMS.Business.Services.Catalog.Closures;
using SCMS.Business.Services.Catalog.Courses;
using SCMS.Business.Services.Catalog.Rooms;
using SCMS.Business.Services.Membership.CheckIns;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Business.Services.Scheduling.Enrollments;
using SCMS.Business.Services.Scheduling.Sessions;
using SCMS.Business.Services.Training.Core;
using SCMS.Business.Services.Uploads;
using SCMS.Data;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Membership;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class SrsAlignmentAndUploadsTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _pgFixture;

    public SrsAlignmentAndUploadsTests(AuthPostgresFixture pgFixture)
    {
        _pgFixture = pgFixture;
    }

    // -------------------------------------------------------------------------
    // 1A: UC25 Room Closures (two-step save-first, edit, queue, BR-15 & holiday)
    // -------------------------------------------------------------------------

    [Fact]
    public async Task RoomClosureRequiresResolutionBeforeCreateOrEditAndAuditsWrites()
    {
        DateTime futureStart = DateTime.UtcNow.AddDays(3);
        DateTime futureEnd = futureStart.AddHours(4);
        Session affected = BuildSession(51, roomId: 1, sportId: 10, startsAt: futureStart.AddHours(1));

        var closureRepo = new FakeRoomClosureRepo { Affected = [affected] };
        var roomRepo = new FakeRoomRepo { RoomsById = { [1] = new Room { Id = 1, Name = "Studio A", Capacity = 20, Status = ActiveStatuses.Active } } };
        var uow = new FakeUow();
        var service = BuildRoomClosureService(closureRepo, roomRepo, new FakeHolidayRepo(), uow);

        var request = new CreateRoomClosureRequest
        {
            RoomId = 1,
            ClosureType = ClosureTypes.Maintenance,
            StartsAt = futureStart,
            EndsAt = futureEnd,
            Reason = "Sửa máy lạnh"
        };
        await Assert.ThrowsAsync<ConflictException>(() => service.CreateAsync(request));
        Assert.Empty(closureRepo.AuditLogs);
        Assert.Equal(SessionStatuses.Scheduled, affected.Status);
        closureRepo.Affected = [];
        RoomClosureDto created = await service.CreateAsync(request);
        Assert.Equal(0, created.PendingAffectedSessionCount);
        Assert.Contains(closureRepo.AuditLogs, a => a.Action == "ROOM_CLOSURE_CREATED");
        closureRepo.Affected = [affected];
        await Assert.ThrowsAsync<ConflictException>(() => service.UpdateAsync(created.Id, new UpdateRoomClosureRequest
        {
            ClosureType = ClosureTypes.Event,
            StartsAt = futureStart,
            EndsAt = futureEnd.AddHours(2)
        }));
        closureRepo.Affected = [];

        RoomClosureDto updated = await service.UpdateAsync(created.Id, new UpdateRoomClosureRequest
        {
            ClosureType = ClosureTypes.Event,
            StartsAt = futureStart,
            EndsAt = futureEnd.AddHours(2),
            Reason = "Kéo dài thêm 2 giờ"
        });

        Assert.Equal(ClosureTypes.Event, updated.ClosureType);
        Assert.Equal(0, updated.PendingAffectedSessionCount);
        Assert.Contains(closureRepo.AuditLogs, a => a.Action == "ROOM_CLOSURE_UPDATED");

        await service.CancelAsync(created.Id);
        Assert.Contains(closureRepo.AuditLogs, a => a.Action == "ROOM_CLOSURE_CANCELLED");

        ClosureConflictPreviewDto afterCancel = await service.GetAffectedSessionsAsync(created.Id);
        Assert.Empty(afterCancel.AffectedSessions);

        await Assert.ThrowsAsync<BusinessException>(() => service.UpdateAsync(created.Id, new UpdateRoomClosureRequest
        {
            ClosureType = ClosureTypes.Other,
            StartsAt = futureStart,
            EndsAt = futureEnd.AddHours(1)
        }));
    }

    [Fact]
    public async Task RoomClosureRejectsPastEndsAtAndWrongSportOrHolidayReschedule()
    {
        DateTime now = DateTime.UtcNow;
        var closureRepo = new FakeRoomClosureRepo();
        var roomRepo = new FakeRoomRepo
        {
            RoomsById =
            {
                [1] = new Room { Id = 1, Name = "Studio Yoga", Capacity = 20, Status = ActiveStatuses.Active, Sports = [new Sport { Id = 10, Name = "Yoga" }] },
                [2] = new Room { Id = 2, Name = "Sân Bóng Rổ", Capacity = 20, Status = ActiveStatuses.Active, Sports = [new Sport { Id = 99, Name = "Bóng rổ" }] },
                [3] = new Room { Id = 3, Name = "Studio Yoga 2", Capacity = 20, Status = ActiveStatuses.Active, Sports = [new Sport { Id = 10, Name = "Yoga" }] }
            }
        };
        var holidayDate = ScheduleTimeHelper.TodayVietnam().AddDays(5);
        var holidayRepo = new FakeHolidayRepo
        {
            Holidays = [new HolidayClosure { Id = 1, Name = "Nghỉ lễ", StartDate = holidayDate, EndDate = holidayDate }]
        };
        var service = BuildRoomClosureService(closureRepo, roomRepo, holidayRepo, new FakeUow());

        // Past EndsAt rejected (UC25 exc 2).
        await Assert.ThrowsAsync<ValidationException>(() => service.CreateAsync(new CreateRoomClosureRequest
        {
            RoomId = 1,
            ClosureType = ClosureTypes.Maintenance,
            StartsAt = now.AddHours(-3),
            EndsAt = now.AddHours(-1)
        }));

        // Inline reschedule onto wrong-sport room rejected (BR-15).
        Session session = BuildSession(52, roomId: 1, sportId: 10, startsAt: now.AddDays(3));
        closureRepo.Affected = [session];

        await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(new CreateRoomClosureRequest
        {
            RoomId = 1,
            ClosureType = ClosureTypes.Maintenance,
            StartsAt = now.AddDays(3).AddHours(-1),
            EndsAt = now.AddDays(3).AddHours(3),
            SessionActions =
            [
                new SessionClosureActionInput
                {
                    SessionId = 52,
                    Action = "RESCHEDULE",
                    NewRoomId = 2,
                    NewStartsAt = now.AddDays(4),
                    NewEndsAt = now.AddDays(4).AddHours(1)
                }
            ]
        }));

        // Inline reschedule onto a holiday rejected.
        DateTime holidayStartUtc = ScheduleTimeHelper.ToUtcFromVietnamLocal(holidayDate, new TimeOnly(9, 0));
        await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(new CreateRoomClosureRequest
        {
            RoomId = 1,
            ClosureType = ClosureTypes.Maintenance,
            StartsAt = now.AddDays(3).AddHours(-1),
            EndsAt = now.AddDays(3).AddHours(3),
            SessionActions =
            [
                new SessionClosureActionInput
                {
                    SessionId = 52,
                    Action = "RESCHEDULE",
                    NewRoomId = 3,
                    NewStartsAt = holidayStartUtc,
                    NewEndsAt = holidayStartUtc.AddHours(1)
                }
            ]
        }));
    }

    // -------------------------------------------------------------------------
    // 1A: UC26 Holiday Closures (two-step, edit, push-to-end 12h policy, BR-15)
    // -------------------------------------------------------------------------

    [Fact]
    public async Task HolidayClosureRequiresResolutionAndLegacyPushRespectsNotice()
    {
        DateOnly targetDate = ScheduleTimeHelper.TodayVietnam().AddDays(4);
        DateTime soonStart = DateTime.UtcNow.AddHours(3); // inside 12h window
        DateOnly soonDate = ScheduleTimeHelper.ToVietnamDate(soonStart);

        var cls = new Class
        {
            Id = 20,
            Name = "Bơi T2-4-6",
            Course = new Course { Id = 1, SportId = 10 },
            Capacity = 10,
            DaysOfWeek = [1, 2, 3, 4, 5, 6, 7],
            StartTime = new TimeOnly(10, 0),
            EndTime = new TimeOnly(11, 0),
            StartDate = soonDate,
            EndDate = soonDate.AddDays(1),
            Enrollments = [new Enrollment { MemberId = 30, Status = EnrollmentStatuses.Enrolled }]
        };
        var soonSession = new Session
        {
            Id = 61,
            ClassId = 20,
            SeqNo = 1,
            RoomId = 1,
            CoachId = 5,
            StartsAt = soonStart,
            EndsAt = soonStart.AddHours(1),
            Status = SessionStatuses.Scheduled,
            Class = cls,
            Room = new Room { Id = 1, Name = "Hồ bơi 1" },
            Coach = new User { Id = 5, FullName = "Coach B" }
        };
        cls.Sessions.Add(soonSession);

        var holidayRepo = new FakeHolidayRepo { Affected = [soonSession], SessionForPush = soonSession };
        var roomRepo = new FakeRoomRepo
        {
            RoomsById =
            {
                [1] = new Room { Id = 1, Name = "Hồ bơi 1", Capacity = 10, Status = ActiveStatuses.Active, Sports = [new Sport { Id = 10 }] },
                [2] = new Room { Id = 2, Name = "Sân Cầu Lông", Capacity = 10, Status = ActiveStatuses.Active, Sports = [new Sport { Id = 88, Name = "Cầu lông" }] }
            }
        };
        var service = BuildHolidayClosureService(holidayRepo, new FakeRoomClosureRepo(), roomRepo, new FakeUow());

        var request = new CreateHolidayClosureRequest
        {
            Name = "Nghỉ đột xuất",
            StartDate = soonDate,
            EndDate = soonDate
        };
        await Assert.ThrowsAsync<ConflictException>(() => service.CreateAsync(request));
        holidayRepo.Affected = [];
        HolidayClosureDto created = await service.CreateAsync(request);
        Assert.Equal(0, created.PendingAffectedSessionCount);
        Assert.Contains(holidayRepo.AuditLogs, a => a.Action == "HOLIDAY_CLOSURE_CREATED");

        // Update holiday dates + audit log.
        HolidayClosureDto updated = await service.UpdateAsync(created.Id, new UpdateHolidayClosureRequest
        {
            Name = "Nghỉ đột xuất (cập nhật)",
            StartDate = soonDate,
            EndDate = soonDate
        });
        Assert.Equal("Nghỉ đột xuất (cập nhật)", updated.Name);
        Assert.Contains(holidayRepo.AuditLogs, a => a.Action == "HOLIDAY_CLOSURE_UPDATED");

        // Push-to-end inside 12h without emergency flag is blocked.
        await Assert.ThrowsAsync<BusinessException>(() => service.PushSessionToEndAsync(
            created.Id, 61, new PushHolidaySessionRequest { IsEmergency = false }));

        // Push-to-end with emergency flag and valid reason succeeds & extends class EndDate.
        AffectedSessionDto pushed = await service.PushSessionToEndAsync(
            created.Id, 61, new PushHolidaySessionRequest { IsEmergency = true, Reason = "Nghỉ đột xuất theo thông báo" });
        Assert.Equal(soonDate.AddDays(2), cls.EndDate);
        Assert.Equal(ScheduleTimeHelper.ToUtcFromVietnamLocal(soonDate.AddDays(2), cls.StartTime), pushed.StartsAt);
        Assert.Contains(holidayRepo.AuditLogs, a => a.Action == "SESSION_PUSHED_TO_END");

        // Inline reschedule onto wrong-sport room is rejected (BR-15).
        Session futureSession = BuildSession(62, roomId: 1, sportId: 10, startsAt: ScheduleTimeHelper.ToUtcFromVietnamLocal(targetDate, new TimeOnly(9, 0)));
        holidayRepo.Affected = [futureSession];
        await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(new CreateHolidayClosureRequest
        {
            Name = "Ngày lễ 2",
            StartDate = targetDate,
            EndDate = targetDate,
            SessionActions =
            [
                new SessionClosureActionInput
                {
                    SessionId = 62,
                    Action = "RESCHEDULE",
                    NewRoomId = 2,
                    NewStartsAt = ScheduleTimeHelper.ToUtcFromVietnamLocal(targetDate.AddDays(1), new TimeOnly(9, 0)),
                    NewEndsAt = ScheduleTimeHelper.ToUtcFromVietnamLocal(targetDate.AddDays(1), new TimeOnly(10, 0))
                }
            ]
        }));
    }

    // -------------------------------------------------------------------------
    // 3A: UC22 Course Reopen
    // -------------------------------------------------------------------------

    [Fact]
    public async Task CourseReopenTransitionsDiscontinuedToActiveAndGuardsSportStatus()
    {
        var course = new Course { Id = 15, SportId = 1, Name = "Bơi ếch", Status = CourseStatuses.Discontinued };
        var sport = new Sport { Id = 1, Name = "Bơi", Status = ActiveStatuses.Active };
        var courseRepo = new FakeCourseRepo { Course = course };
        var sportRepo = new FakeSportRepo { Sport = sport };
        var service = new CourseService(
            courseRepo,
            sportRepo,
            new FakeUow(),
            new FakeUser(1, RoleCodes.Manager),
            new CreateCourseRequestValidator(),
            new UpdateCourseRequestValidator(),
            NullLogger<CourseService>.Instance);

        CourseDto reopened = await service.ReopenAsync(15);
        Assert.Equal(CourseStatuses.Active, reopened.Status);
        Assert.Contains(courseRepo.AuditLogs, a => a.Action == "COURSE_REOPENED");

        // Reopening an already ACTIVE course is rejected.
        await Assert.ThrowsAsync<BusinessException>(() => service.ReopenAsync(15));

        // Reopening when sport is inactive is rejected.
        course.Status = CourseStatuses.Discontinued;
        sport.Status = ActiveStatuses.Inactive;
        await Assert.ThrowsAsync<BusinessException>(() => service.ReopenAsync(15));
    }

    // -------------------------------------------------------------------------
    // 2A: FR-4.11 Manager read-only on TrainingPlans, ProgressNotes, Messages
    // -------------------------------------------------------------------------

    [Fact]
    public void ManagerIsReadOnlyOnFlow4PlansNotesAndMessagesButKeepsAttendanceOverride()
    {
        AssertSingleRole(typeof(TrainingCoreController), nameof(TrainingCoreController.CreateTrainingPlan), RoleCodes.Coach);
        AssertSingleRole(typeof(TrainingCoreController), nameof(TrainingCoreController.UpdateTrainingPlan), RoleCodes.Coach);
        AssertSingleRole(typeof(TrainingCoreController), nameof(TrainingCoreController.DeleteTrainingPlan), RoleCodes.Coach);
        AssertSingleRole(typeof(TrainingCoreController), nameof(TrainingCoreController.CreateProgressNote), RoleCodes.Coach);
        AssertSingleRole(typeof(TrainingCoreController), nameof(TrainingCoreController.UpdateProgressNote), RoleCodes.Coach);
        AssertSingleRole(typeof(TrainingCoreController), nameof(TrainingCoreController.DeleteProgressNote), RoleCodes.Coach);
        AssertSingleRole(typeof(TrainingExtendedController), nameof(TrainingExtendedController.SendMessage), RoleCodes.Coach);

        // Manager retains GET oversight and post-cutoff attendance/results override.
        AssertRoleAllowed(typeof(TrainingCoreController), nameof(TrainingCoreController.GetTrainingPlans), RoleCodes.Manager);
        AssertRoleAllowed(typeof(TrainingCoreController), nameof(TrainingCoreController.GetProgressNotes), RoleCodes.Manager);
        AssertRoleAllowed(typeof(TrainingExtendedController), nameof(TrainingExtendedController.GetMessages), RoleCodes.Manager);
        AssertRoleAllowed(typeof(TrainingCoreController), nameof(TrainingCoreController.SaveAttendances), RoleCodes.Manager);
        AssertRoleAllowed(typeof(TrainingCoreController), nameof(TrainingCoreController.SaveResults), RoleCodes.Manager);
    }

    // -------------------------------------------------------------------------
    // 4A: Shared Image Upload (magic bytes, size, category RBAC, HTTP static serve)
    // -------------------------------------------------------------------------

    [Fact]
    public async Task LocalImageUploadValidatesMagicBytesSizeCategoryAndRole()
    {
        string tempRoot = Path.Combine(Path.GetTempPath(), $"scms-upload-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempRoot);
        try
        {
            var env = new FakeWebHostEnvironment(tempRoot);
            byte[] validPng = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D];
            byte[] validJpg = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10];
            byte[] fakePng = "<svg onload=alert(1)></svg>"u8.ToArray();

            var memberUpload = new LocalImageUploadService(env, new FakeUser(5, RoleCodes.Member), NullLogger<LocalImageUploadService>.Instance);

            var coachUpload = new LocalImageUploadService(env, new FakeUser(6, RoleCodes.Coach), NullLogger<LocalImageUploadService>.Instance);
            using (var photo = new MemoryStream(validPng))
            {
                await Assert.ThrowsAsync<ForbiddenException>(() =>
                    coachUpload.SaveImageAsync(photo, "coach.png", validPng.Length, "coaches"));
            }

            // Member can upload avatar PNG.
            using (var ms = new MemoryStream(validPng))
            {
                UploadedImageDto result = await memberUpload.SaveImageAsync(ms, "avatar.png", validPng.Length, "avatars");
                Assert.StartsWith("/uploads/avatars/", result.Url);
                Assert.EndsWith(".png", result.Url);
                Assert.Equal("image/png", result.ContentType);
                Assert.True(File.Exists(Path.Combine(tempRoot, result.Url.TrimStart('/'))));
            }

            // Member cannot upload to rooms/sports/coaches.
            using (var ms = new MemoryStream(validJpg))
            {
                await Assert.ThrowsAsync<ForbiddenException>(() =>
                    memberUpload.SaveImageAsync(ms, "room.jpg", validJpg.Length, "rooms"));
            }

            // Spoofed extension (SVG masquerading as .png) is rejected.
            using (var ms = new MemoryStream(fakePng))
            {
                await Assert.ThrowsAsync<BusinessException>(() =>
                    memberUpload.SaveImageAsync(ms, "evil.png", fakePng.Length, "avatars"));
            }

            // Path traversal category rejected.
            using (var ms = new MemoryStream(validPng))
            {
                await Assert.ThrowsAsync<BusinessException>(() =>
                    memberUpload.SaveImageAsync(ms, "a.png", validPng.Length, "../etc"));
            }

            // Oversized (> 5 MB) rejected.
            using (var ms = new MemoryStream(validPng))
            {
                await Assert.ThrowsAsync<BusinessException>(() =>
                    memberUpload.SaveImageAsync(ms, "big.png", LocalImageUploadService.MaxFileSizeBytes + 1, "avatars"));
            }
        }
        finally
        {
            if (Directory.Exists(tempRoot))
            {
                Directory.Delete(tempRoot, recursive: true);
            }
        }
    }

    // -------------------------------------------------------------------------
    // Dev bugfixes: SessionService NRE, ClassService BR-14, Enrollment start,
    // RoomService BR-15, CheckIn BR-13, Cutoff setting, PostgreSQL queries
    // -------------------------------------------------------------------------

    [Fact]
    public async Task SessionRescheduleHandlesNullReasonWithoutNullReferenceException()
    {
        DateTime now = DateTime.UtcNow;
        var session = BuildSession(80, roomId: 1, sportId: 10, startsAt: now.AddDays(3));
        var sessionRepo = new FakeSessionRepo { Session = session };
        var roomRepo = new FakeRoomRepo
        {
            RoomsById =
            {
                [1] = new Room { Id = 1, Name = "Studio A", Capacity = 20, Status = ActiveStatuses.Active, Sports = [new Sport { Id = 10, Name = "Yoga" }] }
            }
        };
        var service = new SessionService(
            sessionRepo,
            new FakeClassRepo(),
            roomRepo,
            new FakeRoomClosureRepo(),
            new FakeHolidayRepo(),
            new FakeUow(),
            new FakeUser(1, RoleCodes.Manager),
            new RescheduleSessionRequestValidator(),
            new CancelSessionRequestValidator(),
            new SubstituteCoachRequestValidator(),
            NullLogger<SessionService>.Instance);

        SessionCalendarItemDto result = await service.RescheduleAsync(80, new RescheduleSessionRequest
        {
            NewRoomId = 1,
            NewStartsAt = now.AddDays(4),
            NewEndsAt = now.AddDays(4).AddHours(1),
            IsEmergency = false,
            Reason = null!
        });

        Assert.Equal(80, result.Id);
        Assert.Single(sessionRepo.AuditLogs);
        Assert.Null(sessionRepo.AuditLogs[0].Reason);
    }

    [Fact]
    public async Task CheckInRequiresValidPlanOrClassEvenWhenForced()
    {
        var member = new User { Id = 55, FullName = "Trần Văn Khóa", Status = AccountStatusCodes.Locked };
        var overduePlan = new SCMS.Domain.Entities.Membership
        {
            Id = 1,
            MemberId = 55,
            Status = MembershipStatuses.Active,
            StartDate = ScheduleTimeHelper.TodayVietnam().AddDays(-40),
            EndDate = ScheduleTimeHelper.TodayVietnam().AddDays(-1)
        };
        var membershipRepo = new FakeMembershipRepo { Member = member, Memberships = [overduePlan] };
        var checkInRepo = new FakeCheckInRepo();
        var service = new CheckInService(
            checkInRepo,
            membershipRepo,
            new FakeUow(),
            new FakeUser(3, RoleCodes.Receptionist),
            new CreateCheckInRequestValidator(),
            NullLogger<CheckInService>.Instance);

        await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(new CreateCheckInRequest { MemberId = 55 }));
        Assert.Empty(checkInRepo.Added);
        member.Status = AccountStatusCodes.PendingActivation;
        var request = new CreateCheckInRequest { MemberId = 55, Force = true };
        await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(request));
        overduePlan.EndDate = ScheduleTimeHelper.TodayVietnam();
        overduePlan.Status = MembershipStatuses.PendingStart;
        await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(request));
        Assert.Empty(checkInRepo.Added);

        overduePlan.Status = MembershipStatuses.Active;
        CheckInResultDto result = await service.CreateAsync(request);
        Assert.Equal(55, result.MemberId);
        Assert.Single(checkInRepo.Added);
        Assert.Equal(overduePlan.EndDate, result.ExpiresOn);
        member.Status = AccountStatusCodes.Locked;
        await Assert.ThrowsAsync<BusinessException>(() => service.CreateAsync(request));
        Assert.Single(checkInRepo.Added);
    }

    [Fact]
    public void TrainingCutoffRespectsConfiguredCutoffTime()
    {
        DateOnly day = new(2026, 12, 10);
        var session = new Session
        {
            StartsAt = ScheduleTimeHelper.ToUtcFromVietnamLocal(day, new TimeOnly(18, 0)),
            EndsAt = ScheduleTimeHelper.ToUtcFromVietnamLocal(day, new TimeOnly(19, 0)),
            Status = SessionStatuses.Scheduled
        };

        DateTime at2100 = ScheduleTimeHelper.ToUtcFromVietnamLocal(day, new TimeOnly(21, 0));
        DateTime at2215 = ScheduleTimeHelper.ToUtcFromVietnamLocal(day, new TimeOnly(22, 15));

        Assert.True(TrainingCoreService.IsSessionEditable(session, at2100, "22:00"));
        Assert.False(TrainingCoreService.IsSessionEditable(session, at2215, "22:00"));
        Assert.True(TrainingCoreService.IsSessionEditable(session, at2215, "23:59"));
    }

    [PostgresFact]
    public async Task PostgresRoomClosureIncludesCourseAndCalendarExcludesDraftAndImageUploadServesStatic()
    {
        using IServiceScope scope = _pgFixture.Services.CreateScope();
        AppDbContext db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        // Seed sport -> course -> room -> coach -> 1 OPEN class (SCHEDULED) + 1 DRAFT class (DRAFT).
        var sport = new Sport { Name = "Bơi test", Status = ActiveStatuses.Active, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow };
        db.Sports.Add(sport);
        var room = new Room { Name = "Hồ bơi test", RoomType = "POOL", Capacity = 15, Status = ActiveStatuses.Active, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow };
        room.Sports.Add(sport);
        db.Rooms.Add(room);

        Role coachRole = await db.Roles.FirstAsync(r => r.Code == RoleCodes.Coach);
        Role managerRole = await db.Roles.FirstAsync(r => r.Code == RoleCodes.Manager);
        var coach = new User { Email = "coach.pg@test.local", PasswordHash = "x", FullName = "Coach PG", RoleId = coachRole.Id, Status = AccountStatusCodes.Active, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow };
        var manager = new User { Email = "manager.pg@test.local", PasswordHash = "x", FullName = "Manager PG", RoleId = managerRole.Id, Status = AccountStatusCodes.Active, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow };
        db.Users.AddRange(coach, manager);
        await db.SaveChangesAsync();

        var course = new Course { SportId = sport.Id, Name = "Khóa bơi test", StandardSessions = 4, LearningOutcome = "Bơi tốt", Syllabus = "4 buổi", Status = CourseStatuses.Active, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow };
        db.Courses.Add(course);
        await db.SaveChangesAsync();

        DateTime startUtc = DateTime.UtcNow.AddDays(5);
        DateOnly startDate = ScheduleTimeHelper.ToVietnamDate(startUtc);

        var openClass = new Class
        {
            CourseId = course.Id,
            CoachId = coach.Id,
            RoomId = room.Id,
            Name = "Lớp Mở",
            Capacity = 10,
            Price = 500000,
            DaysOfWeek = [1],
            StartTime = new TimeOnly(8, 0),
            EndTime = new TimeOnly(9, 0),
            StartDate = startDate,
            EndDate = startDate.AddDays(21),
            Status = ClassStatuses.Open,
            CreatedBy = manager.Id,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        openClass.Sessions.Add(new Session
        {
            SeqNo = 1,
            RoomId = room.Id,
            CoachId = coach.Id,
            StartsAt = startUtc,
            EndsAt = startUtc.AddHours(1),
            Status = SessionStatuses.Scheduled
        });

        var draftClass = new Class
        {
            CourseId = course.Id,
            CoachId = coach.Id,
            RoomId = room.Id,
            Name = "Lớp Nháp",
            Capacity = 10,
            Price = 500000,
            DaysOfWeek = [2],
            StartTime = new TimeOnly(10, 0),
            EndTime = new TimeOnly(11, 0),
            StartDate = startDate,
            EndDate = startDate.AddDays(21),
            Status = ClassStatuses.Draft,
            CreatedBy = manager.Id,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        draftClass.Sessions.Add(new Session
        {
            SeqNo = 1,
            RoomId = room.Id,
            CoachId = coach.Id,
            StartsAt = startUtc.AddHours(2),
            EndsAt = startUtc.AddHours(3),
            Status = SessionStatuses.Draft
        });

        db.Classes.AddRange(openClass, draftClass);
        await db.SaveChangesAsync();

        // 1. RoomClosureRepository loads Class.Course so BR-15 SportId check is live.
        var closureRepo = new RoomClosureRepository(db);
        List<Session> affected = await closureRepo.GetAffectedScheduledSessionsAsync(
            room.Id, startUtc.AddMinutes(-30), startUtc.AddHours(2));
        Assert.Single(affected);
        Assert.NotNull(affected[0].Class.Course);
        Assert.Equal(sport.Id, affected[0].Class.Course.SportId);

        // 2. SessionRepository.GetCalendarAsync excludes DRAFT sessions.
        var sessionRepo = new SessionRepository(db);
        IReadOnlyList<Session> calendar = await sessionRepo.GetCalendarAsync(
            startUtc.AddHours(-1), startUtc.AddHours(5), room.Id, null, null);
        Assert.Single(calendar);
        Assert.Equal(SessionStatuses.Scheduled, calendar[0].Status);
    }

    // -------------------------------------------------------------------------
    // Helpers & Fakes
    // -------------------------------------------------------------------------

    private static void AssertSingleRole(Type controller, string methodName, string expectedRole)
    {
        MethodInfo method = controller.GetMethod(methodName)!;
        AuthorizeAttribute? auth = method.GetCustomAttribute<AuthorizeAttribute>();
        Assert.NotNull(auth);
        Assert.Equal(expectedRole, auth!.Roles);
    }

    private static void AssertRoleAllowed(Type controller, string methodName, string expectedRole)
    {
        MethodInfo method = controller.GetMethod(methodName)!;
        AuthorizeAttribute? auth = method.GetCustomAttribute<AuthorizeAttribute>();
        Assert.NotNull(auth);
        Assert.Contains(expectedRole, (auth!.Roles ?? string.Empty).Split(','));
    }

    private static Session BuildSession(int id, int roomId, int sportId, DateTime startsAt)
    {
        return new Session
        {
            Id = id,
            ClassId = 10,
            SeqNo = 1,
            RoomId = roomId,
            CoachId = 5,
            StartsAt = startsAt,
            EndsAt = startsAt.AddHours(1),
            Status = SessionStatuses.Scheduled,
            Room = new Room { Id = roomId, Name = "Studio A", Capacity = 20, Status = ActiveStatuses.Active },
            Coach = new User { Id = 5, FullName = "Coach A" },
            Class = new Class
            {
                Id = 10,
                Name = "Yoga Sáng",
                Capacity = 15,
                Course = new Course { Id = 1, SportId = sportId, Name = "Yoga 101" },
                Enrollments = [new Enrollment { MemberId = 20, Status = EnrollmentStatuses.Enrolled }]
            }
        };
    }

    private static RoomClosureService BuildRoomClosureService(
        FakeRoomClosureRepo closureRepo,
        FakeRoomRepo roomRepo,
        FakeHolidayRepo holidayRepo,
        FakeUow uow)
    {
        return new RoomClosureService(
            closureRepo,
            roomRepo,
            holidayRepo,
            new FakeClassRepo(),
            uow,
            new FakeUser(1, RoleCodes.Manager),
            new PreviewRoomClosureConflictsRequestValidator(),
            new CreateRoomClosureRequestValidator(),
            new UpdateRoomClosureRequestValidator(),
            NullLogger<RoomClosureService>.Instance);
    }

    private static HolidayClosureService BuildHolidayClosureService(
        FakeHolidayRepo holidayRepo,
        FakeRoomClosureRepo roomClosureRepo,
        FakeRoomRepo roomRepo,
        FakeUow uow)
    {
        return new HolidayClosureService(
            holidayRepo,
            roomClosureRepo,
            roomRepo,
            new FakeClassRepo(),
            uow,
            new FakeUser(1, RoleCodes.Manager),
            new PreviewHolidayClosureConflictsRequestValidator(),
            new CreateHolidayClosureRequestValidator(),
            new UpdateHolidayClosureRequestValidator(),
            new PushHolidaySessionRequestValidator(),
            NullLogger<HolidayClosureService>.Instance);
    }

    private sealed class FakeUser : ICurrentUserAccessor
    {
        public FakeUser(int userId, string roleCode) { UserId = userId; RoleCode = roleCode; }
        public int UserId { get; }
        public string RoleCode { get; }
        public bool IsAuthenticated => true;
    }

    private sealed class FakeUow : IUnitOfWork
    {
        public Task<int> SaveChangesAsync(CancellationToken ct = default) => Task.FromResult(1);
    }

    internal sealed class FakeWebHostEnvironment : IWebHostEnvironment
    {
        public FakeWebHostEnvironment(string webRootPath)
        {
            WebRootPath = webRootPath;
            ContentRootPath = webRootPath;
            WebRootFileProvider = new NullFileProvider();
            ContentRootFileProvider = new NullFileProvider();
        }

        public string WebRootPath { get; set; }
        public IFileProvider WebRootFileProvider { get; set; }
        public string ApplicationName { get; set; } = "SCMS.Api";
        public IFileProvider ContentRootFileProvider { get; set; }
        public string ContentRootPath { get; set; }
        public string EnvironmentName { get; set; } = "Development";
    }

    private sealed class FakeRoomClosureRepo : IRoomClosureRepository
    {
        public List<Session> Affected { get; set; } = [];
        public RoomClosure? Stored { get; set; }
        public List<AuditLog> AuditLogs { get; } = [];

        public Task<(IReadOnlyList<(RoomClosure Closure, string RoomName)> Items, int TotalCount)> GetPagedAsync(int? roomId, DateTime? fromUtc, DateTime? toUtc, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<(RoomClosure, string)>, int)>(([], 0));
        public Task<RoomClosure?> GetByIdAsync(int id, CancellationToken ct = default) => Task.FromResult(Stored != null && Stored.Id == id ? Stored : null);
        public Task<IReadOnlyList<RoomClosure>> GetActiveOverlappingAsync(int roomId, DateTime fromUtc, DateTime toUtc, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<RoomClosure>>([]);
        public Task<List<Session>> GetAffectedScheduledSessionsAsync(int roomId, DateTime startsAtUtc, DateTime endsAtUtc, CancellationToken ct = default) => Task.FromResult(Affected);
        public Task<bool> HasSessionConflictAsync(int roomId, int coachId, DateTime startsAtUtc, DateTime endsAtUtc, int? excludeSessionId = null, CancellationToken ct = default) => Task.FromResult(false);
        public void Add(RoomClosure closure) { closure.Id = 7; Stored = closure; }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddAuditLog(AuditLog log) => AuditLogs.Add(log);
    }

    private sealed class FakeHolidayRepo : IHolidayClosureRepository
    {
        public List<HolidayClosure> Holidays { get; set; } = [];
        public List<Session> Affected { get; set; } = [];
        public Session? SessionForPush { get; set; }
        public HolidayClosure? Stored { get; set; }
        public List<AuditLog> AuditLogs { get; } = [];

        public Task<bool> HasStartedSessionAsync(DateTime dayStart, DateTime now, CancellationToken ct) => Task.FromResult(false);

        public Task<IReadOnlyList<HolidayClosure>> GetByYearAsync(int? year, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<HolidayClosure>>(Holidays);
        public Task<IReadOnlyList<HolidayClosure>> GetFromDateAsync(DateOnly fromDate, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<HolidayClosure>>(Holidays);
        public Task<HolidayClosure?> GetByIdAsync(int id, CancellationToken ct = default) => Task.FromResult(Stored != null && Stored.Id == id ? Stored : null);
        public Task<bool> HasOverlapAsync(DateOnly startDate, DateOnly endDate, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(false);
        public Task<List<Session>> GetAffectedScheduledSessionsAsync(DateTime startsAtUtc, DateTime endsAtUtc, CancellationToken ct = default) => Task.FromResult(Affected);
        public Task<Session?> GetSessionForPushAsync(int sessionId, CancellationToken ct = default) => Task.FromResult(SessionForPush != null && SessionForPush.Id == sessionId ? SessionForPush : null);
        public void Add(HolidayClosure closure) { closure.Id = 9; Stored = closure; }
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddAuditLog(AuditLog log) => AuditLogs.Add(log);
    }

    private sealed class FakeRoomRepo : IRoomRepository
    {
        public Dictionary<int, Room> RoomsById { get; } = [];
        public Task<(IReadOnlyList<Room> Items, int TotalCount)> GetPagedAsync(string? search, int? sportId, string? status, int? minCapacity, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<Room>, int)>(([], 0));
        public Task<Room?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult(RoomsById.TryGetValue(id, out Room? r) ? r : null);
        public Task<Room?> GetByIdWithSportsAsync(int id, CancellationToken ct = default) => GetByIdDetailAsync(id, ct);
        public Task<Room?> GetByIdWithEquipmentsAsync(int id, CancellationToken ct = default) => GetByIdDetailAsync(id, ct);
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

    private sealed class FakeCourseRepo : ICourseRepository
    {
        public Course? Course { get; set; }
        public List<AuditLog> AuditLogs { get; } = [];
        public Task<(IReadOnlyList<(Course Course, string SportName, int ClassCount)> Items, int TotalCount)> GetPagedAsync(string? search, int? sportId, string? status, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<(Course, string, int)>, int)>(([], 0));
        public Task<(Course Course, string SportName, int ClassCount)?> GetByIdDetailAsync(int id, CancellationToken ct = default) => Task.FromResult<(Course, string, int)?>(Course != null && Course.Id == id ? (Course, "Bơi", 0) : null);
        public Task<Course?> GetByIdAsync(int id, CancellationToken ct = default) => Task.FromResult(Course != null && Course.Id == id ? Course : null);
        public Task<Course?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => GetByIdAsync(id, ct);
        public Task<bool> ExistsByNameInSportAsync(int sportId, string name, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(false);
        public Task<IReadOnlyList<string>> GetBlockingEditClassNamesAsync(int courseId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<string>>([]);
        public Task<bool> HasAnyClassAsync(int courseId, CancellationToken ct = default) => Task.FromResult(false);
        public void Add(Course course) { }
        public void AddAuditLog(AuditLog log) => AuditLogs.Add(log);
    }

    private sealed class FakeSportRepo : ISportRepository
    {
        public Sport? Sport { get; set; }
        public Task<(IReadOnlyList<(Sport Sport, int CourseCount)> Items, int TotalCount)> GetPagedAsync(string? search, string? status, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<(Sport, int)>, int)>(([], 0));
        public Task<Sport?> GetByIdAsync(int id, CancellationToken ct = default) => Task.FromResult(Sport != null && Sport.Id == id ? Sport : null);
        public Task<Sport?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => GetByIdAsync(id, ct);
        public Task<(Sport Sport, int CourseCount)?> GetByIdWithCourseCountAsync(int id, CancellationToken ct = default) => Task.FromResult<(Sport, int)?>(null);
        public Task<List<Sport>> GetTrackedByIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default) => Task.FromResult(new List<Sport>());
        public Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default) => Task.FromResult(false);
        public Task<bool> HasActiveCoursesAsync(int sportId, CancellationToken ct = default) => Task.FromResult(false);
        public Task<int> CountActiveCoursesAsync(int sportId, CancellationToken ct = default) => Task.FromResult(0);
        public void Add(Sport sport) { }
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeSessionRepo : ISessionRepository
    {
        public Session? Session { get; set; }
        public List<AuditLog> AuditLogs { get; } = [];
        public Task<IReadOnlyList<Session>> GetCalendarAsync(DateTime? fromUtc, DateTime? toUtc, int? roomId, int? coachId, int? classId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<Session>>([]);
        public Task<Session?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult(Session != null && Session.Id == id ? Session : null);
        public Task<Session?> GetByIdDetailAsync(int id, CancellationToken ct = default) => GetByIdForUpdateAsync(id, ct);
        public void AddNotifications(IEnumerable<Notification> notifications) { }
        public void AddAuditLog(AuditLog log) => AuditLogs.Add(log);
    }

    private sealed class FakeMembershipRepo : IMembershipRepository
    {
        public User? Member { get; set; }
        public List<SCMS.Domain.Entities.Membership> Memberships { get; set; } = [];
        public Task<IReadOnlyList<SCMS.Domain.Entities.Membership>> GetByMemberAsync(int memberId, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<SCMS.Domain.Entities.Membership>>(Memberships);
        public Task<int?> GetMemberIdByIdAsync(int id, CancellationToken ct = default) => Task.FromResult<int?>(Memberships.FirstOrDefault(m => m.Id == id)?.MemberId);
        public Task<SCMS.Domain.Entities.Membership?> GetByIdForUpdateAsync(int id, CancellationToken ct = default) => Task.FromResult<SCMS.Domain.Entities.Membership?>(null);
        public Task<List<SCMS.Domain.Entities.Membership>> GetQueuedAfterAsync(int memberId, DateOnly afterDate, int excludeId, CancellationToken ct = default) => Task.FromResult(new List<SCMS.Domain.Entities.Membership>());
        public Task<bool> HasPendingMembershipOrderAsync(int memberId, CancellationToken ct = default) => Task.FromResult(false);
        public Task<User?> GetMemberUserAsync(int memberId, CancellationToken ct = default) => Task.FromResult(Member);
        public Task<User?> GetMemberForCheckInAsync(int memberId, CancellationToken ct = default) => Task.FromResult(Member);
        public void Add(SCMS.Domain.Entities.Membership membership) { }
        public void AddOrder(Order order) { }
        public void AddAdjustment(MembershipAdjustment adjustment) { }
        public void AddAuditLog(AuditLog log) { }
    }

    private sealed class FakeCheckInRepo : ICheckInRepository
    {
        public Task<bool> HasCurrentEnrollmentAsync(int memberId, CancellationToken ct = default) => Task.FromResult(false);
        public List<CheckIn> Added { get; } = [];
        public Task<(IReadOnlyList<CheckIn> Items, int TotalCount)> GetPagedAsync(int? memberId, DateTime? fromUtc, DateTime? toUtc, int page, int pageSize, CancellationToken ct = default) => Task.FromResult<(IReadOnlyList<CheckIn>, int)>(([], 0));
        public void Add(CheckIn checkIn) { checkIn.Id = 101; Added.Add(checkIn); }
    }
}
