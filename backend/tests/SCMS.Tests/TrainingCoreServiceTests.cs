using SCMS.Business.Services.Training.Core;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public class TrainingCoreServiceTests
{
    [Fact]
    public void IsSessionEditableReturnsFalseAfterCutoffOrWhenLocked()
    {
        var yesterday = new Session { StartsAt = DateTime.UtcNow.AddDays(-2) };
        var lockedToday = new Session { StartsAt = DateTime.UtcNow, AttendanceLockedAt = DateTime.UtcNow };
        var upcoming = new Session { StartsAt = DateTime.UtcNow.AddDays(1) };

        Assert.False(TrainingCoreService.IsSessionEditable(yesterday));
        Assert.False(TrainingCoreService.IsSessionEditable(lockedToday));
        Assert.True(TrainingCoreService.IsSessionEditable(upcoming));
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
}
