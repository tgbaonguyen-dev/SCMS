using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Scheduling.Classes;

public class ClassListItemDto
{
    public int Id { get; init; }
    public int CourseId { get; init; }
    public string CourseName { get; init; } = string.Empty;
    public int SportId { get; init; }
    public string SportName { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public int CoachId { get; init; }
    public string CoachName { get; init; } = string.Empty;
    public int RoomId { get; init; }
    public string RoomName { get; init; } = string.Empty;
    public short MaxStudents { get; init; }
    public int EnrolledCount { get; init; }
    public int SeatsLeft { get; init; }
    public long Price { get; init; }
    public DateOnly StartDate { get; init; }
    public DateOnly EndDate { get; init; }
    public IReadOnlyList<short> DaysOfWeek { get; init; } = [];
    public TimeOnly StartTime { get; init; }
    public TimeOnly EndTime { get; init; }
    public string Status { get; init; } = string.Empty;

    public static ClassListItemDto From(Class c)
    {
        int occupied = c.Enrollments.Count(e =>
            e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment);

        return new ClassListItemDto
        {
            Id = c.Id,
            CourseId = c.CourseId,
            CourseName = c.Course?.Name ?? string.Empty,
            SportId = c.Course?.SportId ?? 0,
            SportName = c.Course?.Sport?.Name ?? string.Empty,
            Name = c.Name,
            CoachId = c.CoachId,
            CoachName = c.Coach?.FullName ?? string.Empty,
            RoomId = c.RoomId,
            RoomName = c.Room?.Name ?? string.Empty,
            MaxStudents = c.Capacity,
            EnrolledCount = occupied,
            SeatsLeft = Math.Max(0, c.Capacity - occupied),
            Price = c.Price,
            StartDate = c.StartDate,
            EndDate = c.EndDate,
            DaysOfWeek = c.DaysOfWeek ?? [],
            StartTime = c.StartTime,
            EndTime = c.EndTime,
            Status = c.Status
        };
    }
}
