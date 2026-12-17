using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Scheduling.Classes;

public class ClassDetailDto
{
    public int Id { get; init; }
    public short StandardSessions { get; init; }
    public int CourseId { get; init; }
    public string CourseName { get; init; } = string.Empty;
    public int SportId { get; init; }
    public string SportName { get; init; } = string.Empty;
    public string? Level { get; init; }
    public string LearningOutcomes { get; init; } = string.Empty;
    public string Syllabus { get; init; } = string.Empty;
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
    public string? CancelReason { get; init; }
    public IReadOnlyList<ClassSessionItemDto> Sessions { get; init; } = [];
    public IReadOnlyList<ClassRosterItemDto> Roster { get; init; } = [];
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }

    public static ClassDetailDto From(
        Class c,
        bool includeHealthInfo,
        bool? includeHealthFlag = null,
        bool? includeInjuryNote = null)
    {
        int occupied = c.Enrollments.Count(e =>
            e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment);

        return new ClassDetailDto
        {
            Id = c.Id,
            CourseId = c.CourseId,
            StandardSessions = c.Course?.StandardSessions ?? 0,
            CourseName = c.Course?.Name ?? string.Empty,
            SportId = c.Course?.SportId ?? 0,
            SportName = c.Course?.Sport?.Name ?? string.Empty,
            Level = c.Course?.Level,
            LearningOutcomes = c.Course?.LearningOutcome ?? string.Empty,
            Syllabus = c.Course?.Syllabus ?? string.Empty,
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
            Status = c.Status,
            CancelReason = c.CancelReason,
            Sessions = c.Sessions.OrderBy(s => s.StartsAt).Select(ClassSessionItemDto.From).ToList(),
            Roster = c.Enrollments
                .Where(e => e.Status == EnrollmentStatuses.Enrolled)
                .OrderBy(e => e.Member?.FullName)
                .Select(e => ClassRosterItemDto.From(e, includeHealthInfo, includeHealthFlag, includeInjuryNote))
                .ToList(),
            CreatedAt = c.CreatedAt,
            UpdatedAt = c.UpdatedAt
        };
    }
}
