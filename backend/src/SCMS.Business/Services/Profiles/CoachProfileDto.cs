using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Profiles;

public class CoachProfileDto
{
    public int UserId { get; init; }
    public string Email { get; init; } = string.Empty;
    public string FullName { get; init; } = string.Empty;
    public string? AvatarUrl { get; init; }
    public string? Bio { get; init; }
    public short? YearsExperience { get; init; }
    public string? Specialties { get; init; }
    public IReadOnlyList<string> Certifications { get; init; } = [];
    public DateTime UpdatedAt { get; init; }

    public static CoachProfileDto From(User user)
    {
        CoachProfile? p = user.CoachProfile;
        return new CoachProfileDto
        {
            UserId = user.Id,
            Email = user.Email,
            FullName = user.FullName,
            AvatarUrl = p?.PhotoUrl,
            Bio = p?.Bio,
            YearsExperience = p?.YearsExperience,
            Specialties = p?.Specialties,
            Certifications = p?.Certifications ?? [],
            UpdatedAt = p?.UpdatedAt ?? user.UpdatedAt
        };
    }
}
