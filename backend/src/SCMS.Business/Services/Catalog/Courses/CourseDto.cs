using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog.Courses;

public class CourseDto
{
    public int Id { get; init; }
    public int SportId { get; init; }
    public string SportName { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string? Level { get; init; }
    public short StandardSessions { get; init; }
    public short? MinStudents { get; init; }
    public string LearningOutcomes { get; init; } = string.Empty;
    public string Syllabus { get; init; } = string.Empty;
    public long SuggestedPrice { get; init; }
    public string Status { get; init; } = string.Empty;
    public int ClassCount { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }

    public static CourseDto From(Course course, string sportName, int classCount = 0)
    {
        return new CourseDto
        {
            Id = course.Id,
            SportId = course.SportId,
            SportName = sportName,
            Name = course.Name,
            Level = course.Level,
            StandardSessions = course.StandardSessions,
            MinStudents = course.MinCapacity,
            LearningOutcomes = course.LearningOutcome,
            Syllabus = course.Syllabus,
            SuggestedPrice = course.SuggestedPrice,
            Status = course.Status,
            ClassCount = classCount,
            CreatedAt = course.CreatedAt,
            UpdatedAt = course.UpdatedAt
        };
    }
}
