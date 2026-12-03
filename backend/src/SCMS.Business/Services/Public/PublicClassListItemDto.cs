using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Public;

public class PublicClassListItemDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public int CourseId { get; init; }
    public string CourseName { get; init; } = string.Empty;
    public int SportId { get; init; }
    public string SportName { get; init; } = string.Empty;
    public string? Level { get; init; }
    public int CoachId { get; init; }
    public string CoachName { get; init; } = string.Empty;
    public string RoomName { get; init; } = string.Empty;
    public short MaxStudents { get; init; }
    public int SeatsLeft { get; init; }
    public string SeatBadge { get; init; } = "AVAILABLE";
    public long Price { get; init; }
    public DateOnly StartDate { get; init; }
    public DateOnly EndDate { get; init; }
    public IReadOnlyList<short> DaysOfWeek { get; init; } = [];
    public TimeOnly StartTime { get; init; }
    public TimeOnly EndTime { get; init; }

    public static PublicClassListItemDto From(Class c, int almostFullThresholdPct)
    {
        int occupied = c.Enrollments.Count(e =>
            e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment);
        int seatsLeft = Math.Max(0, c.Capacity - occupied);

        return new PublicClassListItemDto
        {
            Id = c.Id,
            Name = c.Name,
            CourseId = c.CourseId,
            CourseName = c.Course?.Name ?? string.Empty,
            SportId = c.Course?.SportId ?? 0,
            SportName = c.Course?.Sport?.Name ?? string.Empty,
            Level = c.Course?.Level,
            CoachId = c.CoachId,
            CoachName = c.Coach?.FullName ?? string.Empty,
            RoomName = c.Room?.Name ?? string.Empty,
            MaxStudents = c.Capacity,
            SeatsLeft = seatsLeft,
            SeatBadge = ComputeSeatBadge(seatsLeft, c.Capacity, almostFullThresholdPct),
            Price = c.Price,
            StartDate = c.StartDate,
            EndDate = c.EndDate,
            DaysOfWeek = c.DaysOfWeek ?? [],
            StartTime = c.StartTime,
            EndTime = c.EndTime
        };
    }

    public static string ComputeSeatBadge(int seatsLeft, short capacity, int almostFullThresholdPct)
    {
        if (seatsLeft <= 0)
        {
            return "FULL";
        }

        if (capacity > 0 && seatsLeft * 100 <= capacity * almostFullThresholdPct)
        {
            return "ALMOST_FULL";
        }

        return "AVAILABLE";
    }
}
