using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Domain.Entities;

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
}
