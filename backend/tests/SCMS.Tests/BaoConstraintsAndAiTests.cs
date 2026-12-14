using SCMS.Business.Common;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Time;
using SCMS.Business.Services.Audit;
using SCMS.Business.Services.Identity;
using SCMS.Business.Services.Scheduling;
using SCMS.Business.Services.Scheduling.Classes;
using Xunit;

namespace SCMS.Tests;

public class BaoConstraintsAndAiTests
{
    private const string _sampleOpeningHours = """
        [
          {"day":1,"open":"06:00","close":"21:00","closed":false},
          {"day":2,"open":"06:00","close":"21:00","closed":false},
          {"day":7,"open":"07:00","close":"18:00","closed":true}
        ]
        """;

    [Fact]
    public void AuditCodeHelper_Trim50_TruncatesLongStringsSafely()
    {
        Assert.Null(AuditCodeHelper.Trim50(null));
        Assert.Null(AuditCodeHelper.Trim50("   "));
        Assert.Equal("Bơi Ếch K01", AuditCodeHelper.Trim50("  Bơi Ếch K01  "));

        string longName = new('A', 120);
        string? trimmed = AuditCodeHelper.Trim50(longName);
        Assert.NotNull(trimmed);
        Assert.Equal(50, trimmed!.Length);
    }

    [Fact]
    public void OpeningHoursHelper_ValidatesOpenClosedAndBounds()
    {
        Assert.Null(OpeningHoursHelper.ValidateSlot(_sampleOpeningHours, 1, new TimeOnly(8, 0), new TimeOnly(9, 30)));
        Assert.Null(OpeningHoursHelper.ValidateSlot(null, 1, new TimeOnly(2, 0), new TimeOnly(3, 0)));

        string? tooEarly = OpeningHoursHelper.ValidateSlot(_sampleOpeningHours, 1, new TimeOnly(5, 0), new TimeOnly(6, 30));
        Assert.NotNull(tooEarly);

        string? closedDay = OpeningHoursHelper.ValidateSlot(_sampleOpeningHours, 7, new TimeOnly(9, 0), new TimeOnly(10, 0));
        Assert.NotNull(closedDay);
        Assert.Contains("đóng cửa", closedDay);
    }

    [Fact]
    public void SettingRules_ValidatesAiGovernanceSettings()
    {
        SettingRules.Validate("ai.enabled", "true");
        SettingRules.Validate("ai.enabled", "false");
        Assert.Throws<ValidationException>(() => SettingRules.Validate("ai.enabled", "yes"));

        SettingRules.Validate("ai.daily_limit_global", "100");
        Assert.Throws<ValidationException>(() => SettingRules.Validate("ai.daily_limit_global", "0"));
        Assert.Throws<ValidationException>(() => SettingRules.Validate("ai.daily_limit_global", "501"));
    }

    [Fact]
    public void CreateClassValidator_EnforcesFutureDateAndDurationBounds()
    {
        var validator = new CreateClassRequestValidator();
        DateOnly tomorrow = ScheduleTimeHelper.TodayVietnam().AddDays(1);

        var valid = new CreateClassRequest
        {
            CourseId = 1,
            Name = "Bơi Ếch Cơ Bản K02",
            CoachId = 2,
            RoomId = 3,
            MaxStudents = 12,
            Price = 1200000,
            StartDate = tomorrow,
            DaysOfWeek = [1, 3, 5],
            StartTime = new TimeOnly(8, 0),
            EndTime = new TimeOnly(9, 30)
        };
        Assert.True(validator.Validate(valid).IsValid);

        valid.StartDate = ScheduleTimeHelper.TodayVietnam();
        Assert.False(validator.Validate(valid).IsValid);

        valid.StartDate = tomorrow;
        valid.EndTime = new TimeOnly(8, 20);
        Assert.False(validator.Validate(valid).IsValid);

        valid.EndTime = new TimeOnly(12, 30);
        Assert.False(validator.Validate(valid).IsValid);
    }

    [Fact]
    public void GeminiPrompt_Includes3dAudienceAndAntiRepetition()
    {
        var req = new AiExerciseRequest
        {
            SportName = "Bơi lội",
            Level = "ADVANCED",
            AgeGroup = "MIDDLE_AGED",
            TimeSlot = "EVENING",
            SessionFocus = "RECOVERY",
            ExerciseCount = 7,
            RecentExerciseNames = ["Bơi sải 25m", "Đạp chân ván 50m"]
        };

        string prompt = GeminiAiClient.BuildUserPrompt(req, "Swimming");
        Assert.Contains("Target level: ADVANCED", prompt);
        Assert.Contains("Age group (anonymized): MIDDLE_AGED", prompt);
        Assert.Contains("Session time slot: EVENING", prompt);
        Assert.Contains("Session focus: RECOVERY", prompt);
        Assert.Contains("Requested exercise count: 7", prompt);
        Assert.Contains("Bơi sải 25m", prompt);
    }

    [Fact]
    public void SettingRules_AcceptsMemberCancelRefundHours()
    {
        SettingRules.Validate("policy.member_cancel_refund_hours", "24");
        SettingRules.Validate("policy.member_cancel_refund_hours", "0");
        SettingRules.Validate("policy.member_cancel_refund_hours", "168");
        Assert.Throws<ValidationException>(() => SettingRules.Validate("policy.member_cancel_refund_hours", "200"));
        Assert.Throws<ValidationException>(() => SettingRules.Validate("policy.member_cancel_refund_hours", "-1"));
    }

    [Fact]
    public void UpdateMemberValidator_RejectsUnsafeAvatarUrlSchemes()
    {
        DateOnly today = new(2026, 12, 14);
        AuthInputValidator.Validate(
            new UpdateManagedMemberRequest("Nguyễn Văn An", new DateOnly(1998, 5, 1), "MALE", null, "/uploads/avatars/an.jpg"),
            today);
        AuthInputValidator.Validate(
            new UpdateManagedMemberRequest("Nguyễn Văn An", new DateOnly(1998, 5, 1), "MALE", null, "https://cdn.kinetra.vn/avatars/an.jpg"),
            today);
        Assert.Throws<ValidationException>(() => AuthInputValidator.Validate(
            new UpdateManagedMemberRequest("Nguyễn Văn An", new DateOnly(1998, 5, 1), "MALE", null, "javascript:alert(1)"),
            today));
        Assert.Throws<ValidationException>(() => AuthInputValidator.Validate(
            new UpdateManagedMemberRequest("Nguyễn Văn An", new DateOnly(1998, 5, 1), "MALE", null, "http://insecure.example.com/a.jpg"),
            today));
    }
}
