using SCMS.Business.Services.Membership.Memberships;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Business.Services.Training.Extended;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public class CodexAuditFixesTests
{
    [Fact]
    public void AdjustMembershipDaysValidator_EnforcesReasonLengthBetween5And500()
    {
        var validator = new AdjustMembershipDaysRequestValidator();

        var tooShort = validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 7, Reason = "1234" });
        Assert.False(tooShort.IsValid);

        var ok = validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 7, Reason = "Bù bảo trì sân" });
        Assert.True(ok.IsValid);

        var tooLong = validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 7, Reason = new string('a', 501) });
        Assert.False(tooLong.IsValid);
    }

    [Fact]
    public void SaveBodyMeasurementValidator_RejectsMoreThanOneDecimalPlace()
    {
        var validator = new SaveBodyMeasurementRequestValidator();

        var invalid = validator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)),
            WeightKg = 65.25m
        });
        Assert.False(invalid.IsValid);

        var valid = validator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)),
            WeightKg = 65.5m,
            BodyFatPct = 18.2m
        });
        Assert.True(valid.IsValid);
    }

    [Fact]
    public void SessionOverrideRequest_SupportsOptionalRoomAndTimeOverrides()
    {
        var req = new PreviewScheduleRequest
        {
            CourseId = 1,
            CoachId = 2,
            RoomId = 3,
            StartDate = new DateOnly(2026, 12, 20),
            DaysOfWeek = [1, 3, 5],
            StartTime = new TimeOnly(8, 0),
            EndTime = new TimeOnly(9, 30),
            SessionOverrides =
            [
                new SessionOverrideRequest
                {
                    SeqNo = 2,
                    RoomId = 4,
                    StartTime = new TimeOnly(10, 0),
                    EndTime = new TimeOnly(11, 30)
                }
            ]
        };

        Assert.Single(req.SessionOverrides);
        Assert.Equal((short)2, req.SessionOverrides[0].SeqNo);
        Assert.Equal(4, req.SessionOverrides[0].RoomId);
    }
}
