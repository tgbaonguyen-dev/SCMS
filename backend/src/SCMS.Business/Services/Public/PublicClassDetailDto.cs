using SCMS.Business.Common.Time;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Public;

public class PublicClassDetailDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string CourseName { get; init; } = string.Empty;
    public string SportName { get; init; } = string.Empty;
    public string? Level { get; init; }
    public string LearningOutcomes { get; init; } = string.Empty;
    public string Syllabus { get; init; } = string.Empty;
    public int CoachId { get; init; }
    public string CoachName { get; init; } = string.Empty;
    public string RoomName { get; init; } = string.Empty;
    public short MaxStudents { get; init; }
    public int SeatsLeft { get; init; }
    public string SeatBadge { get; init; } = "AVAILABLE";
    public DateTime? RefundDeadline { get; init; }
    public long Price { get; init; }
    public DateOnly StartDate { get; init; }
    public DateOnly EndDate { get; init; }
    public IReadOnlyList<short> DaysOfWeek { get; init; } = [];
    public TimeOnly StartTime { get; init; }
    public TimeOnly EndTime { get; init; }
    public string Status { get; init; } = string.Empty;
    public IReadOnlyList<ClassSessionItemDto> Sessions { get; init; } = [];

    public static PublicClassDetailDto From(Class c, int almostFullThresholdPct, int refundHours)
    {
        int occupied = c.Enrollments.Count(e =>
            e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment);
        int seatsLeft = Math.Max(0, c.Capacity - occupied);

        return new PublicClassDetailDto
        {
            Id = c.Id,
            Name = c.Name,
            CourseName = c.Course?.Name ?? string.Empty,
            SportName = c.Course?.Sport?.Name ?? string.Empty,
            Level = c.Course?.Level,
            LearningOutcomes = c.Course?.LearningOutcome ?? string.Empty,
            Syllabus = c.Course?.Syllabus ?? string.Empty,
            CoachId = c.CoachId,
            CoachName = c.Coach?.FullName ?? string.Empty,
            RoomName = c.Room?.Name ?? string.Empty,
            MaxStudents = c.Capacity,
            SeatsLeft = seatsLeft,
            SeatBadge = PublicClassListItemDto.ComputeSeatBadge(seatsLeft, c.Capacity, almostFullThresholdPct),
            RefundDeadline = c.Price > 0
                ? ScheduleTimeHelper.GetFirstActiveSessionStart(c.Sessions)?.AddHours(-refundHours)
                : null,
            Price = c.Price,
            StartDate = c.StartDate,
            EndDate = c.EndDate,
            DaysOfWeek = c.DaysOfWeek ?? [],
            StartTime = c.StartTime,
            EndTime = c.EndTime,
            Status = c.Status,
            Sessions = c.Sessions.OrderBy(s => s.StartsAt).ThenBy(s => s.SeqNo).Select(ClassSessionItemDto.From).ToList()
        };
    }
}
