using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog.Sports;

public class SportDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? Description { get; init; }
    public string? ImageUrl { get; init; }
    public string Status { get; init; } = string.Empty;
    public int CourseCount { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }

    public static SportDto From(Sport sport, int courseCount = 0)
    {
        return new SportDto
        {
            Id = sport.Id,
            Name = sport.Name,
            Description = sport.Description,
            ImageUrl = sport.ImageUrl,
            Status = sport.Status,
            CourseCount = courseCount,
            CreatedAt = sport.CreatedAt,
            UpdatedAt = sport.UpdatedAt
        };
    }
}
