using Microsoft.Extensions.Logging.Abstractions;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Time;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Business.Services.Training.Core;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Training;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Tests;

public class TrainingCoreServiceTests
{
    [Fact]
    public void IsSessionEditableFollowsStartAndCutoffWindow()
    {
        // Session on 2026-12-03 18:00 Vietnam time (11:00 UTC).
        var session = new Session
        {
            Status = SessionStatuses.Scheduled,
            StartsAt = new DateTime(2026, 12, 3, 11, 0, 0, DateTimeKind.Utc)
        };

        // Before start: not editable.
        Assert.False(TrainingCoreService.IsSessionEditable(session, new DateTime(2026, 12, 3, 10, 59, 0, DateTimeKind.Utc)));
        // After start, before 23:59 Vietnam time (16:59 UTC): editable.
        Assert.True(TrainingCoreService.IsSessionEditable(session, new DateTime(2026, 12, 3, 11, 0, 0, DateTimeKind.Utc)));
        Assert.True(TrainingCoreService.IsSessionEditable(session, new DateTime(2026, 12, 3, 16, 59, 59, DateTimeKind.Utc)));
        // From 00:00 next day Vietnam time (17:00 UTC): cutoff passed.
        Assert.False(TrainingCoreService.IsSessionEditable(session, new DateTime(2026, 12, 3, 17, 0, 0, DateTimeKind.Utc)));
    }

    [Fact]
    public void IsSessionEditableReturnsFalseWhenLockedOrCancelled()
    {
        DateTime now = new DateTime(2026, 12, 3, 12, 0, 0, DateTimeKind.Utc);
        var locked = new Session
        {
            Status = SessionStatuses.Scheduled,
            StartsAt = new DateTime(2026, 12, 3, 11, 0, 0, DateTimeKind.Utc),
            AttendanceLockedAt = now
        };
        var cancelled = new Session
        {
            Status = SessionStatuses.Cancelled,
            StartsAt = new DateTime(2026, 12, 3, 11, 0, 0, DateTimeKind.Utc)
        };

        Assert.False(TrainingCoreService.IsSessionEditable(locked, now));
        Assert.False(TrainingCoreService.IsSessionEditable(cancelled, now));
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
    public void UpdateTrainingPlanValidatorEnforcesUc44Lengths()
    {
        var validator = new UpdateTrainingPlanRequestValidator();

        Assert.False(validator.Validate(new UpdateTrainingPlanRequest
        {
            Title = new string('a', 151),
            Content = "Nội dung",
            EffectiveDate = new DateOnly(2026, 12, 5)
        }).IsValid);
        Assert.False(validator.Validate(new UpdateTrainingPlanRequest
        {
            Title = "Tiêu đề",
            Content = new string('a', 10001),
            EffectiveDate = new DateOnly(2026, 12, 5)
        }).IsValid);
        Assert.False(validator.Validate(new UpdateTrainingPlanRequest
        {
            Title = "   ",
            Content = "Nội dung",
            EffectiveDate = new DateOnly(2026, 12, 5)
        }).IsValid);
        Assert.False(validator.Validate(new UpdateTrainingPlanRequest
        {
            Title = "Tiêu đề",
            Content = "Nội dung",
            EffectiveDate = new DateOnly(2026, 12, 5),
            EffectiveTo = new DateOnly(2026, 12, 4)
        }).IsValid);
        Assert.True(validator.Validate(new UpdateTrainingPlanRequest
        {
            Title = new string('a', 150),
            Content = new string('a', 10000),
            EffectiveDate = new DateOnly(2026, 12, 5)
        }).IsValid);
    }

    [Fact]
    public void ProgressNoteValidatorsRejectWhitespaceAndTooLongContent()
    {
        var createValidator = new CreateProgressNoteRequestValidator();
        var updateValidator = new UpdateProgressNoteRequestValidator();

        Assert.False(createValidator.Validate(new CreateProgressNoteRequest { MemberId = 10, Content = "   " }).IsValid);
        Assert.False(createValidator.Validate(new CreateProgressNoteRequest { MemberId = 10, Content = new string('a', 2001) }).IsValid);
        Assert.False(createValidator.Validate(new CreateProgressNoteRequest { MemberId = 0, Content = "Tốt" }).IsValid);
        Assert.True(createValidator.Validate(new CreateProgressNoteRequest { MemberId = 10, Content = new string('a', 2000) }).IsValid);

        Assert.False(updateValidator.Validate(new UpdateProgressNoteRequest { Content = "" }).IsValid);
        Assert.False(updateValidator.Validate(new UpdateProgressNoteRequest { Content = new string('a', 2001) }).IsValid);
        Assert.True(updateValidator.Validate(new UpdateProgressNoteRequest { Content = "Bơi đều tay hơn" }).IsValid);
    }

    [Fact]
    public async Task SaveSessionAttendancesDoesNotDuplicateWhenRepoPerformsFixup()
    {
        Session session = CreateStartedSession();
        var repo = new FakeTrainingCoreRepository { Session = session };
        var service = CreateService(repo);

        SessionAttendanceResponse response = await service.SaveSessionAttendancesAsync(5, new SaveAttendancesRequest
        {
            Items = [new AttendanceItemInput { MemberId = 10, Status = "PRESENT" }]
        });

        Assert.Single(session.Attendances);
        Assert.Single(response.Items);
        Assert.Equal("PRESENT", response.Items[0].Status);
        Assert.True(response.IsEditable);
    }

    [Fact]
    public async Task SaveSessionAttendancesUsesTrackedQueryAndGetUsesReadOnlyQuery()
    {
        var repo = new FakeTrainingCoreRepository { Session = CreateStartedSession() };
        var service = CreateService(repo);

        await service.GetSessionAttendancesAsync(5);
        await service.SaveSessionAttendancesAsync(5, new SaveAttendancesRequest
        {
            Items = [new AttendanceItemInput { MemberId = 10, Status = "PRESENT" }]
        });
        await service.GetSessionResultsAsync(5);
        await service.SaveSessionResultsAsync(5, new SaveSessionResultsRequest
        {
            Items = [new SessionResultItemInput { MemberId = 10, CompletionLevel = 3 }]
        });

        Assert.Equal(
            [
                "GetSessionWithRosterAndAttendanceAsync",
                "GetSessionWithRosterAndAttendanceForUpdateAsync",
                "GetSessionWithRosterAndResultsAsync",
                "GetSessionWithRosterAndResultsForUpdateAsync"
            ],
            repo.SessionQueries);
    }

    [Fact]
    public async Task SaveSessionAttendancesRejectsCancelledSession()
    {
        Session session = CreateStartedSession();
        session.Status = SessionStatuses.Cancelled;
        var service = CreateService(new FakeTrainingCoreRepository { Session = session });

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() => service.SaveSessionAttendancesAsync(5, PresentRequest(null)));

        Assert.Contains("Buổi học đã hủy", ex.Message);
    }

    [Theory]
    [InlineData(RoleCodes.Coach)]
    [InlineData(RoleCodes.Manager)]
    public async Task SaveSessionAttendancesRejectsSessionThatHasNotStarted(string role)
    {
        Session session = CreateStartedSession();
        session.StartsAt = DateTime.UtcNow.AddHours(2);
        var service = CreateService(new FakeTrainingCoreRepository { Session = session }, new StubCurrentUser(1, role));

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(
            () => service.SaveSessionAttendancesAsync(5, PresentRequest("Quản lý nhập bù")));

        Assert.Contains("Chưa đến giờ học", ex.Message);
    }

    [Fact]
    public async Task GetSessionAttendancesStillReturnsDataForFutureSessionAsNotEditable()
    {
        Session session = CreateStartedSession();
        session.StartsAt = DateTime.UtcNow.AddDays(1);
        var service = CreateService(new FakeTrainingCoreRepository { Session = session });

        SessionAttendanceResponse response = await service.GetSessionAttendancesAsync(5);

        Assert.False(response.IsEditable);
        Assert.Single(response.Items);
    }

    [Fact]
    public async Task SaveSessionAttendancesAfterCutoffIsForbiddenForCoach()
    {
        Session session = CreateStartedSession();
        session.StartsAt = DateTime.UtcNow.AddDays(-2);
        var service = CreateService(new FakeTrainingCoreRepository { Session = session });

        await Assert.ThrowsAsync<ForbiddenException>(() => service.SaveSessionAttendancesAsync(5, PresentRequest("Sửa giúp học viên")));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("  ab  ")]
    public async Task SaveSessionAttendancesAfterCutoffRequiresManagerReasonOfAtLeastFiveChars(string? reason)
    {
        Session session = CreateStartedSession();
        session.StartsAt = DateTime.UtcNow.AddDays(-2);
        var repo = new FakeTrainingCoreRepository { Session = session };
        var service = CreateService(repo, new StubCurrentUser(99, RoleCodes.Manager));

        await Assert.ThrowsAsync<BusinessException>(() => service.SaveSessionAttendancesAsync(5, PresentRequest(reason)));
        Assert.Empty(repo.AuditLogs);
    }

    [Fact]
    public async Task SaveSessionAttendancesAfterCutoffRejectsReasonLongerThan500Chars()
    {
        Session session = CreateStartedSession();
        session.StartsAt = DateTime.UtcNow.AddDays(-2);
        var service = CreateService(new FakeTrainingCoreRepository { Session = session }, new StubCurrentUser(99, RoleCodes.Manager));

        await Assert.ThrowsAsync<BusinessException>(() => service.SaveSessionAttendancesAsync(5, PresentRequest(new string('a', 501))));
    }

    [Fact]
    public async Task ManagerOverrideAfterCutoffSavesAndWritesAuditLog()
    {
        Session session = CreateStartedSession();
        session.StartsAt = DateTime.UtcNow.AddDays(-2);
        var repo = new FakeTrainingCoreRepository { Session = session };
        var service = CreateService(repo, new StubCurrentUser(99, RoleCodes.Manager));

        await service.SaveSessionAttendancesAsync(5, PresentRequest("  HLV báo nhầm học viên vắng  "));

        Assert.Single(session.Attendances);
        AuditLog log = Assert.Single(repo.AuditLogs);
        Assert.Equal("ATTENDANCE_OVERRIDE", log.Action);
        Assert.Equal("HLV báo nhầm học viên vắng", log.Reason);
        Assert.Equal(99, log.ActorId);
        Assert.Contains("PRESENT", log.NewValues);
    }

    [Fact]
    public async Task SaveSessionResultsDoesNotDuplicateWhenRepoPerformsFixup()
    {
        Session session = CreateStartedSession();
        session.Attendances.Add(new Attendance { SessionId = 5, MemberId = 10, Status = AttendanceStatuses.Present });
        var repo = new FakeTrainingCoreRepository { Session = session };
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
    public async Task SaveSessionResultsRequiresAttendanceFirst()
    {
        var service = CreateService(new FakeTrainingCoreRepository { Session = CreateStartedSession() });

        await Assert.ThrowsAsync<BusinessException>(() => service.SaveSessionResultsAsync(5, new SaveSessionResultsRequest
        {
            Items = [new SessionResultItemInput { MemberId = 10, CompletionLevel = 4 }]
        }));
    }

    [Fact]
    public async Task SaveSessionResultsRejectsAbsentMember()
    {
        Session session = CreateStartedSession();
        session.Attendances.Add(new Attendance { SessionId = 5, MemberId = 10, Status = AttendanceStatuses.Absent });
        var service = CreateService(new FakeTrainingCoreRepository { Session = session });

        await Assert.ThrowsAsync<BusinessException>(() => service.SaveSessionResultsAsync(5, new SaveSessionResultsRequest
        {
            Items = [new SessionResultItemInput { MemberId = 10, CompletionLevel = 4 }]
        }));
    }

    [Fact]
    public async Task UpdateTrainingPlanDoesNotDuplicateVersionWhenRepoPerformsFixup()
    {
        TrainingPlan plan = CreatePlan(memberId: null);
        var repo = new FakeTrainingCoreRepository { Plan = plan };
        var service = CreateService(repo);

        TrainingPlanDto response = await service.UpdateTrainingPlanAsync(7, new UpdateTrainingPlanRequest
        {
            Title = "v2",
            Content = "Updated",
            EffectiveDate = new DateOnly(2026, 12, 5),
            EffectiveTo = new DateOnly(2026, 12, 20)
        });

        Assert.Equal(2, plan.TrainingPlanVersions.Count);
        Assert.Equal(2, response.CurrentVersionNo);
        Assert.Equal("v2", response.Title);
        TrainingPlanVersion latestVersion = plan.TrainingPlanVersions.Single(v => v.VersionNo == 2);
        Assert.Equal(latestVersion.CreatedAt, response.UpdatedAt);
        Assert.Equal(["GetTrainingPlanWithVersionsForUpdateAsync"], repo.PlanQueries);
    }

    [Fact]
    public async Task UpdateTrainingPlanRejectsBlankTitleWithValidationError()
    {
        var service = CreateService(new FakeTrainingCoreRepository { Plan = CreatePlan(memberId: null) });

        await Assert.ThrowsAsync<ValidationException>(() => service.UpdateTrainingPlanAsync(7, new UpdateTrainingPlanRequest
        {
            Title = "   ",
            Content = "Updated",
            EffectiveDate = new DateOnly(2026, 12, 5)
        }));
    }

    [Fact]
    public async Task UpdateTrainingPlanRejectsEffectiveDateOutsideClass()
    {
        var service = CreateService(new FakeTrainingCoreRepository { Plan = CreatePlan(memberId: null) });

        BusinessException ex = await Assert.ThrowsAsync<BusinessException>(() => service.UpdateTrainingPlanAsync(7, new UpdateTrainingPlanRequest
        {
            Title = "v2",
            Content = "Updated",
            EffectiveDate = new DateOnly(2027, 1, 5),
            EffectiveTo = new DateOnly(2027, 1, 10)
        }));

        Assert.Contains("thời gian của lớp", ex.Message);
    }

    [Fact]
    public async Task GetTrainingPlanVersionsUsesReadOnlyQuery()
    {
        var repo = new FakeTrainingCoreRepository { Plan = CreatePlan(memberId: null) };
        var service = CreateService(repo);

        IReadOnlyList<TrainingPlanVersionDto> versions = await service.GetTrainingPlanVersionsAsync(7);

        Assert.Single(versions);
        Assert.Equal(["GetTrainingPlanWithVersionsAsync"], repo.PlanQueries);
    }

    [Fact]
    public async Task GetTrainingPlanVersionsReturnsOnlyCurrentVersionToMember()
    {
        TrainingPlan plan = CreatePlan(memberId: null);
        plan.TrainingPlanVersions.Add(new TrainingPlanVersion
        {
            Id = 2,
            PlanId = 7,
            VersionNo = 2,
            Title = "v2",
            Content = "Updated",
            EffectiveFrom = new DateOnly(2026, 12, 10),
            EffectiveTo = new DateOnly(2026, 12, 31)
        });
        var repo = new FakeTrainingCoreRepository { Plan = plan };
        repo.EnrolledMemberIds.Add(10);

        IReadOnlyList<TrainingPlanVersionDto> memberView =
            await CreateService(repo, new StubCurrentUser(10, RoleCodes.Member)).GetTrainingPlanVersionsAsync(7);
        IReadOnlyList<TrainingPlanVersionDto> coachView = await CreateService(repo).GetTrainingPlanVersionsAsync(7);

        Assert.Equal(2, Assert.Single(memberView).VersionNo);
        Assert.Equal(2, coachView.Count);
    }

    [Theory]
    [InlineData(151, 5)]
    [InlineData(10, 21)]
    public async Task SaveSessionResultsRejectsTooLongMetricNameOrUnit(int nameLength, int unitLength)
    {
        var service = CreateService(new FakeTrainingCoreRepository());

        await Assert.ThrowsAsync<ValidationException>(() => service.SaveSessionResultsAsync(5, new SaveSessionResultsRequest
        {
            Items =
            [
                new SessionResultItemInput
                {
                    MemberId = 10,
                    CompletionLevel = 4,
                    Metrics = [new SessionResultMetricDto { Name = new string('a', nameLength), Value = "90", Unit = new string('s', unitLength) }]
                }
            ]
        }));
    }

    [Fact]
    public async Task GetTrainingPlanVersionsRejectsMemberWhoIsNotEnrolled()
    {
        var repo = new FakeTrainingCoreRepository { Plan = CreatePlan(memberId: null) };
        var service = CreateService(repo, new StubCurrentUser(10, RoleCodes.Member));

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetTrainingPlanVersionsAsync(7));
    }

    [Fact]
    public async Task GetTrainingPlanVersionsRejectsMemberReadingAnotherMembersPlan()
    {
        var repo = new FakeTrainingCoreRepository { Plan = CreatePlan(memberId: 11) };
        repo.EnrolledMemberIds.Add(10);
        var service = CreateService(repo, new StubCurrentUser(10, RoleCodes.Member));

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetTrainingPlanVersionsAsync(7));
    }

    [Fact]
    public async Task DeleteTrainingPlanSoftDeletesForClassOwner()
    {
        TrainingPlan plan = CreatePlan(memberId: null);
        var repo = new FakeTrainingCoreRepository { Plan = plan };
        var uow = new StubUnitOfWork();
        var service = new TrainingCoreService(
            repo,
            uow,
            new StubCurrentUser(1, RoleCodes.Coach),
            new CreateTrainingPlanRequestValidator(),
            new UpdateTrainingPlanRequestValidator(),
            new CreateProgressNoteRequestValidator(),
            new UpdateProgressNoteRequestValidator(),
            new SaveSessionResultsRequestValidator(),
            NullLogger<TrainingCoreService>.Instance);

        await service.DeleteTrainingPlanAsync(7);

        Assert.NotNull(plan.DeletedAt);
        Assert.Equal(1, uow.SaveChangesCalls);
    }

    [Fact]
    public async Task DeleteTrainingPlanThrowsNotFoundWhenMissing()
    {
        var service = CreateService(new FakeTrainingCoreRepository { Plan = null });

        await Assert.ThrowsAsync<NotFoundException>(() => service.DeleteTrainingPlanAsync(7));
    }

    [Fact]
    public async Task DeleteTrainingPlanRejectsNonOwnerCoach()
    {
        TrainingPlan plan = CreatePlan(memberId: null);
        plan.Class.CoachId = 99;
        var service = CreateService(new FakeTrainingCoreRepository { Plan = plan });

        await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteTrainingPlanAsync(7));
        Assert.Null(plan.DeletedAt);
    }

    [Theory]
    [InlineData(ClassStatuses.Finished)]
    [InlineData(ClassStatuses.Cancelled)]
    public async Task DeleteTrainingPlanRejectsFinishedOrCancelledClass(string status)
    {
        TrainingPlan plan = CreatePlan(memberId: null);
        plan.Class.Status = status;
        var service = CreateService(new FakeTrainingCoreRepository { Plan = plan });

        await Assert.ThrowsAsync<BusinessException>(() => service.DeleteTrainingPlanAsync(7));
        Assert.Null(plan.DeletedAt);
    }

    [Fact]
    public async Task GetTrainingPlansRejectsMemberWhoIsNotEnrolled()
    {
        var repo = new FakeTrainingCoreRepository { ClassCoachId = 1 };
        var service = CreateService(repo, new StubCurrentUser(10, RoleCodes.Member));

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetTrainingPlansAsync(3, null));
    }

    [Fact]
    public async Task GetTrainingPlansForEnrolledMemberRestrictsToClassWideAndOwnPlans()
    {
        var repo = new FakeTrainingCoreRepository { ClassCoachId = 1 };
        repo.EnrolledMemberIds.Add(10);
        var service = CreateService(repo, new StubCurrentUser(10, RoleCodes.Member));

        await service.GetTrainingPlansAsync(3, memberId: 11);

        Assert.Equal(10, repo.LastPlansMemberId);
        Assert.True(repo.LastPlansRestrictToMember);
    }

    [Fact]
    public async Task GetTrainingPlansReturnsNotFoundForUnknownClass()
    {
        var service = CreateService(new FakeTrainingCoreRepository { ClassCoachId = null });

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetTrainingPlansAsync(3, null));
    }

    [Fact]
    public async Task GetTrainingPlansRejectsCoachOfAnotherClassUnlessSubstitute()
    {
        var notSubstitute = new FakeTrainingCoreRepository { ClassCoachId = 2 };
        await Assert.ThrowsAsync<ForbiddenException>(() => CreateService(notSubstitute).GetTrainingPlansAsync(3, null));

        var substitute = new FakeTrainingCoreRepository { ClassCoachId = 2, IsSubstituteOfClass = true };
        IReadOnlyList<TrainingPlanDto> plans = await CreateService(substitute).GetTrainingPlansAsync(3, null);
        Assert.Empty(plans);
    }

    [Fact]
    public async Task GetTrainingPlansAllowsManagerForAnyClass()
    {
        var repo = new FakeTrainingCoreRepository { ClassCoachId = 2 };

        await CreateService(repo, new StubCurrentUser(99, RoleCodes.Manager)).GetTrainingPlansAsync(3, null);

        Assert.False(repo.LastPlansRestrictToMember);
    }

    [Fact]
    public async Task GetProgressNotesForMemberShowsOnlyOwnNotes()
    {
        var repo = new FakeTrainingCoreRepository { ClassCoachId = 1 };
        repo.EnrolledMemberIds.Add(10);
        var service = CreateService(repo, new StubCurrentUser(10, RoleCodes.Member));

        await service.GetProgressNotesAsync(3, memberId: 11, page: 1, pageSize: 20);

        Assert.Equal(10, repo.LastNotesMemberId);
    }

    [Fact]
    public async Task GetProgressNotesRejectsMemberWhoIsNotEnrolled()
    {
        var service = CreateService(new FakeTrainingCoreRepository { ClassCoachId = 1 }, new StubCurrentUser(10, RoleCodes.Member));

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetProgressNotesAsync(3, null, 1, 20));
    }

    [Fact]
    public async Task GetProgressNotesRejectsCoachOfAnotherClass()
    {
        var service = CreateService(new FakeTrainingCoreRepository { ClassCoachId = 2 });

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetProgressNotesAsync(3, null, 1, 20));
    }

    [Fact]
    public async Task CreateProgressNoteRejectsMemberWithoutEnrollment()
    {
        var repo = new FakeTrainingCoreRepository
        {
            ClassForTraining = new Class
            {
                Id = 3,
                CoachId = 1,
                Enrollments = [new Enrollment { MemberId = 10, Status = EnrollmentStatuses.Enrolled }]
            }
        };
        var service = CreateService(repo);

        await Assert.ThrowsAsync<BusinessException>(() => service.CreateProgressNoteAsync(3, new CreateProgressNoteRequest
        {
            MemberId = 77,
            Content = "Tiến bộ tốt"
        }));
        Assert.Empty(repo.AddedNotes);
    }

    [Fact]
    public async Task CreateProgressNoteSavesForEnrolledMember()
    {
        var repo = new FakeTrainingCoreRepository
        {
            ClassForTraining = new Class
            {
                Id = 3,
                CoachId = 1,
                Enrollments = [new Enrollment { MemberId = 10, Status = EnrollmentStatuses.Enrolled }]
            }
        };
        var service = CreateService(repo);

        await service.CreateProgressNoteAsync(3, new CreateProgressNoteRequest { MemberId = 10, Content = "  Tiến bộ tốt  " });

        ProgressNote note = Assert.Single(repo.AddedNotes);
        Assert.Equal("Tiến bộ tốt", note.Content);
    }

    [Fact]
    public async Task CreateProgressNoteRejectsWhitespaceContent()
    {
        var service = CreateService(new FakeTrainingCoreRepository());

        await Assert.ThrowsAsync<ValidationException>(() => service.CreateProgressNoteAsync(3, new CreateProgressNoteRequest
        {
            MemberId = 10,
            Content = "    "
        }));
    }

    [Fact]
    public async Task UpdateProgressNoteRejectsCoachAfter24Hours()
    {
        var repo = new FakeTrainingCoreRepository
        {
            NoteForUpdate = new ProgressNote { Id = 4, CoachId = 1, Content = "Cũ", CreatedAt = DateTime.UtcNow.AddHours(-25) }
        };
        var service = CreateService(repo);

        await Assert.ThrowsAsync<BusinessException>(() => service.UpdateProgressNoteAsync(4, new UpdateProgressNoteRequest { Content = "Mới" }));
        await Assert.ThrowsAsync<BusinessException>(() => service.DeleteProgressNoteAsync(4));
    }

    [Fact]
    public async Task UpdateProgressNoteAllowsAuthorWithin24Hours()
    {
        var note = new ProgressNote { Id = 4, CoachId = 1, Content = "Cũ", CreatedAt = DateTime.UtcNow.AddHours(-2) };
        var service = CreateService(new FakeTrainingCoreRepository { NoteForUpdate = note });

        await service.UpdateProgressNoteAsync(4, new UpdateProgressNoteRequest { Content = "Mới" });

        Assert.Equal("Mới", note.Content);
    }

    [Fact]
    public async Task GetClassMemberProfileReturnsGoalAndHealthForAssignedCoach()
    {
        Enrollment enrollment = CreateEnrollment(classCoachId: 1);
        var repo = new FakeTrainingCoreRepository { EnrolledMember = enrollment, ClassForTraining = enrollment.Class };
        var service = CreateService(repo);

        ClassMemberProfileDto dto = await service.GetClassMemberProfileAsync(3, 10);

        Assert.Equal("Nguyen Van A", dto.FullName);
        Assert.Equal("HV00010", dto.MemberCode);
        Assert.Equal("FEMALE", dto.Gender);
        Assert.Equal(2000, dto.BirthYear);
        Assert.Equal("Giam 5kg", dto.TrainingGoal);
        Assert.Equal("Dau goi", dto.InjuryNote);
        Assert.True(dto.HasHealthFlag);
        Assert.NotNull(dto.HealthDeclaration);
        Assert.Equal(9, dto.HealthDeclaration!.Count);
        Assert.True(dto.HealthDeclaration[8]);
        Assert.False(dto.HealthDeclaration[0]);
    }

    [Fact]
    public async Task GetClassMemberProfilePreservesNullEntriesInParQDeclaration()
    {
        Enrollment enrollment = CreateEnrollment(classCoachId: 1);
        enrollment.Member!.MemberProfile!.HealthAnswers = "[false,null,false,null,null,false,false,null,true]";
        var repo = new FakeTrainingCoreRepository { EnrolledMember = enrollment, ClassForTraining = enrollment.Class };
        var service = CreateService(repo);

        ClassMemberProfileDto dto = await service.GetClassMemberProfileAsync(3, 10);

        Assert.NotNull(dto.HealthDeclaration);
        Assert.Equal(9, dto.HealthDeclaration!.Count);
        Assert.False(dto.HealthDeclaration[0]);
        Assert.Null(dto.HealthDeclaration[1]);
        Assert.Null(dto.HealthDeclaration[7]);
        Assert.True(dto.HealthDeclaration[8]);
    }

    [Fact]
    public async Task GetClassMemberProfileChecksClassAccessBeforeMembership()
    {
        // Another coach asking for a member that is not in the class must get 403, not 404.
        var repo = new FakeTrainingCoreRepository { ClassForTraining = new Class { Id = 3, CoachId = 2 } };
        var service = CreateService(repo);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetClassMemberProfileAsync(3, 99));
    }

    [Fact]
    public async Task GetClassMemberProfileReturnsNotFoundWhenClassDoesNotExist()
    {
        var service = CreateService(new FakeTrainingCoreRepository());

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetClassMemberProfileAsync(404, 10));
    }

    [Fact]
    public async Task GetClassMemberProfileRejectsCoachOfAnotherClass()
    {
        Enrollment enrollment = CreateEnrollment(classCoachId: 2);
        var repo = new FakeTrainingCoreRepository { EnrolledMember = enrollment, ClassForTraining = enrollment.Class };
        var service = CreateService(repo);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetClassMemberProfileAsync(3, 10));
    }

    [Fact]
    public async Task GetClassMemberProfileAllowsSubstituteCoachOnTeachingDay()
    {
        Enrollment enrollment = CreateEnrollment(classCoachId: 2);
        var repo = new FakeTrainingCoreRepository
        {
            EnrolledMember = enrollment,
            ClassForTraining = enrollment.Class,
            IsSubstituteToday = true
        };
        var service = CreateService(repo);

        ClassMemberProfileDto dto = await service.GetClassMemberProfileAsync(3, 10);

        Assert.Equal("Giam 5kg", dto.TrainingGoal);
    }

    [Fact]
    public async Task GetClassMemberProfileReturnsNotFoundWhenMemberIsNotEnrolled()
    {
        var repo = new FakeTrainingCoreRepository { ClassForTraining = new Class { Id = 3, CoachId = 1 } };
        var service = CreateService(repo);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetClassMemberProfileAsync(3, 99));
    }

    [Fact]
    public void CalculateAgeCountsFullYearsOnly()
    {
        var dateOfBirth = new DateOnly(2000, 12, 10);

        Assert.Equal(25, ScheduleTimeHelper.CalculateAge(dateOfBirth, new DateOnly(2026, 12, 9)));
        Assert.Equal(26, ScheduleTimeHelper.CalculateAge(dateOfBirth, new DateOnly(2026, 12, 10)));
    }

    [Fact]
    public void ClassRosterHidesTrainingGoalWithoutHealthAccess()
    {
        Enrollment enrollment = CreateEnrollment(classCoachId: 1);

        ClassRosterItemDto coachView = ClassRosterItemDto.From(enrollment, includeHealthInfo: true);
        ClassRosterItemDto receptionView = ClassRosterItemDto.From(enrollment, includeHealthInfo: false);

        Assert.Equal("Giam 5kg", coachView.TrainingGoal);
        Assert.Equal("FEMALE", coachView.Gender);
        Assert.NotNull(coachView.Age);
        Assert.Null(receptionView.TrainingGoal);
        Assert.Null(receptionView.InjuryNote);
        Assert.Equal("FEMALE", receptionView.Gender);
    }

    // A scheduled session that started at 00:00 today (Vietnam time), so it is inside the recording window.
    private static Session CreateStartedSession()
    {
        var member = new User { Id = 10, FullName = "Nguyen Van A" };
        return new Session
        {
            Id = 5,
            CoachId = 1,
            Status = SessionStatuses.Scheduled,
            StartsAt = ScheduleTimeHelper.VietnamDayStartUtc(ScheduleTimeHelper.TodayVietnam()),
            Class = new Class
            {
                Id = 3,
                CoachId = 1,
                Enrollments = [new Enrollment { MemberId = 10, Member = member, Status = EnrollmentStatuses.Enrolled }]
            }
        };
    }

    private static SaveAttendancesRequest PresentRequest(string? overrideReason)
    {
        return new SaveAttendancesRequest
        {
            Items = [new AttendanceItemInput { MemberId = 10, Status = "PRESENT" }],
            OverrideReason = overrideReason
        };
    }

    private static TrainingPlan CreatePlan(int? memberId)
    {
        return new TrainingPlan
        {
            Id = 7,
            ClassId = 3,
            MemberId = memberId,
            Class = new Class
            {
                Id = 3,
                CoachId = 1,
                Status = ClassStatuses.Ongoing,
                StartDate = new DateOnly(2026, 12, 1),
                EndDate = new DateOnly(2026, 12, 31)
            },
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
    }

    private static Enrollment CreateEnrollment(int classCoachId)
    {
        return new Enrollment
        {
            Id = 1,
            ClassId = 3,
            MemberId = 10,
            Status = EnrollmentStatuses.Enrolled,
            Class = new Class { Id = 3, CoachId = classCoachId },
            Member = new User
            {
                Id = 10,
                FullName = "Nguyen Van A",
                MemberProfile = new MemberProfile
                {
                    UserId = 10,
                    MemberCode = "HV00010",
                    DateOfBirth = new DateOnly(2000, 1, 1),
                    Gender = "FEMALE",
                    TrainingGoal = "Giam 5kg",
                    InjuryNote = "Dau goi",
                    HasHealthFlag = true,
                    HealthAnswers = "[false,false,false,false,false,false,false,false,true]"
                }
            }
        };
    }

    private static TrainingCoreService CreateService(ITrainingCoreRepository repo)
    {
        return CreateService(repo, new StubCurrentUser(1, RoleCodes.Coach));
    }

    private static TrainingCoreService CreateService(ITrainingCoreRepository repo, ICurrentUserAccessor currentUser)
    {
        return new TrainingCoreService(
            repo,
            new StubUnitOfWork(),
            currentUser,
            new CreateTrainingPlanRequestValidator(),
            new UpdateTrainingPlanRequestValidator(),
            new CreateProgressNoteRequestValidator(),
            new UpdateProgressNoteRequestValidator(),
            new SaveSessionResultsRequestValidator(),
            NullLogger<TrainingCoreService>.Instance);
    }

    private sealed class FakeTrainingCoreRepository : ITrainingCoreRepository
    {
        public Session? Session { get; set; }
        public TrainingPlan? Plan { get; set; }
        public Class? ClassForTraining { get; set; }
        public int? ClassCoachId { get; set; } = 1;
        public HashSet<int> EnrolledMemberIds { get; } = [];
        public bool IsSubstituteOfClass { get; set; }
        public Enrollment? EnrolledMember { get; set; }
        public bool IsSubstituteToday { get; set; }
        public ProgressNote? NoteForUpdate { get; set; }

        public List<string> SessionQueries { get; } = [];
        public List<string> PlanQueries { get; } = [];
        public List<AuditLog> AuditLogs { get; } = [];
        public List<ProgressNote> AddedNotes { get; } = [];
        public List<Notification> AddedNotifications { get; } = [];
        public int? LastPlansMemberId { get; private set; }
        public bool LastPlansRestrictToMember { get; private set; }
        public int? LastNotesMemberId { get; private set; }

        public Task<Session?> GetSessionWithRosterAndAttendanceAsync(int sessionId, CancellationToken ct = default)
        {
            SessionQueries.Add("GetSessionWithRosterAndAttendanceAsync");
            return Task.FromResult(Session);
        }

        public Task<Session?> GetSessionWithRosterAndAttendanceForUpdateAsync(int sessionId, CancellationToken ct = default)
        {
            SessionQueries.Add("GetSessionWithRosterAndAttendanceForUpdateAsync");
            return Task.FromResult(Session);
        }

        public Task<Session?> GetSessionWithRosterAndResultsAsync(int sessionId, CancellationToken ct = default)
        {
            SessionQueries.Add("GetSessionWithRosterAndResultsAsync");
            return Task.FromResult(Session);
        }

        public Task<Session?> GetSessionWithRosterAndResultsForUpdateAsync(int sessionId, CancellationToken ct = default)
        {
            SessionQueries.Add("GetSessionWithRosterAndResultsForUpdateAsync");
            return Task.FromResult(Session);
        }


        public Task<Class?> GetClassForTrainingAsync(int classId, CancellationToken ct = default)
            => Task.FromResult(ClassForTraining);

        public Task<int?> GetClassCoachIdAsync(int classId, CancellationToken ct = default)
        {
            if (Plan != null)
            {
                return Task.FromResult<int?>(Plan.Class.CoachId);
            }

            return Task.FromResult(ClassCoachId);
        }

        public Task<bool> IsMemberEnrolledAsync(int classId, int memberId, CancellationToken ct = default)
            => Task.FromResult(EnrolledMemberIds.Contains(memberId));

        public Task<IReadOnlyList<int>> GetEnrolledMemberIdsAsync(int classId, CancellationToken ct = default)
            => Task.FromResult<IReadOnlyList<int>>(EnrolledMemberIds.ToList());

        public Task<bool> IsSubstituteCoachOfClassAsync(int classId, int coachId, CancellationToken ct = default)
            => Task.FromResult(IsSubstituteOfClass);

        public Task<IReadOnlyList<TrainingPlan>> GetTrainingPlansAsync(int classId, int? memberId, bool restrictToMemberId, CancellationToken ct = default)
        {
            LastPlansMemberId = memberId;
            LastPlansRestrictToMember = restrictToMemberId;
            return Task.FromResult<IReadOnlyList<TrainingPlan>>([]);
        }

        public Task<TrainingPlan?> GetTrainingPlanWithVersionsAsync(int id, CancellationToken ct = default)
        {
            PlanQueries.Add("GetTrainingPlanWithVersionsAsync");
            return Task.FromResult(Plan);
        }

        public Task<TrainingPlan?> GetTrainingPlanWithVersionsForUpdateAsync(int id, CancellationToken ct = default)
        {
            PlanQueries.Add("GetTrainingPlanWithVersionsForUpdateAsync");
            return Task.FromResult(Plan);
        }

        public Task<(IReadOnlyList<ProgressNote> Items, int TotalCount)> GetProgressNotesPagedAsync(int classId, int? memberId, int page, int pageSize, CancellationToken ct = default)
        {
            LastNotesMemberId = memberId;
            return Task.FromResult<(IReadOnlyList<ProgressNote>, int)>(([], 0));
        }

        public Task<ProgressNote?> GetProgressNoteForUpdateAsync(int id, CancellationToken ct = default)
            => Task.FromResult(NoteForUpdate);

        public Task<Enrollment?> GetEnrolledMemberWithProfileAsync(int classId, int memberId, CancellationToken ct = default)
            => Task.FromResult(EnrolledMember);

        public Task<bool> IsSubstituteCoachBetweenAsync(int classId, int coachId, DateTime fromUtc, DateTime toUtcExclusive, CancellationToken ct = default)
            => Task.FromResult(IsSubstituteToday);

        public Task<string> GetSettingStringAsync(string key, string defaultValue, CancellationToken ct = default)
            => Task.FromResult(defaultValue);

        // Simulate EF Core relationship fix-up attaching new child entities to the tracked parent.
        public void AddAttendance(Attendance attendance) => Session?.Attendances.Add(attendance);

        public void AddSessionResult(SessionResult result) => Session?.SessionResults.Add(result);

        public void AddTrainingPlan(TrainingPlan plan) { }

        public void AddTrainingPlanVersion(TrainingPlanVersion version) => Plan?.TrainingPlanVersions.Add(version);

        public void AddProgressNote(ProgressNote note) => AddedNotes.Add(note);

        public void AddNotifications(IEnumerable<Notification> notifications) => AddedNotifications.AddRange(notifications);

        public void AddAuditLog(AuditLog entry) => AuditLogs.Add(entry);
    }

    private sealed class StubUnitOfWork : IUnitOfWork
    {
        public int SaveChangesCalls { get; private set; }

        public Task<int> SaveChangesAsync(CancellationToken ct = default)
        {
            SaveChangesCalls++;
            return Task.FromResult(1);
        }
    }

    private sealed class StubCurrentUser : ICurrentUserAccessor
    {
        public StubCurrentUser(int userId, string roleCode)
        {
            UserId = userId;
            RoleCode = roleCode;
        }

        public int UserId { get; }
        public string RoleCode { get; }
        public bool IsAuthenticated => true;
    }
}
