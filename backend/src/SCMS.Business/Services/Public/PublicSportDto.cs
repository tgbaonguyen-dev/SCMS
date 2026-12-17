using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Public;

public class PublicSportDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? Description { get; init; }
    public string? ImageUrl { get; init; }

    public int OpenClassCount { get; init; }

    public static PublicSportDto From(Sport s, int openClassCount)
    {
        return new PublicSportDto
        {
            Id = s.Id,
            Name = s.Name,
            Description = s.Description,
            ImageUrl = s.ImageUrl,
            OpenClassCount = openClassCount
        };
    }
}
