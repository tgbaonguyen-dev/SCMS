using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Public;

public class PublicCoachDto
{
    public int Id { get; init; }
    public string FullName { get; init; } = string.Empty;
    public string? AvatarUrl { get; init; }
    public string? Bio { get; init; }
    public short? YearsExperience { get; init; }
    public string? Specialties { get; init; }
    public IReadOnlyList<string> Certifications { get; init; } = [];
    public double? AvgRating { get; init; }
    public int ReviewCount { get; init; }

    public static PublicCoachDto From(User coach, int reviewCount, double? avgRating, int minReviewsForRating)
    {
        return new PublicCoachDto
        {
            Id = coach.Id,
            FullName = coach.FullName,
            AvatarUrl = coach.CoachProfile?.PhotoUrl,
            Bio = coach.CoachProfile?.Bio,
            YearsExperience = coach.CoachProfile?.YearsExperience,
            Specialties = coach.CoachProfile?.Specialties,
            Certifications = coach.CoachProfile?.Certifications ?? [],
            // UC19/UC48: only display average coach rating once reviewCount >= 3.
            AvgRating = reviewCount >= minReviewsForRating && avgRating.HasValue
                ? Math.Round(avgRating.Value, 1)
                : null,
            ReviewCount = reviewCount
        };
    }
}
