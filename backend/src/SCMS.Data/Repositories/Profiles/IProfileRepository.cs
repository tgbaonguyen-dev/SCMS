using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Profiles;

public interface IProfileRepository
{
    /// <summary>Read-only (AsNoTracking) member with profile.</summary>
    Task<User?> GetMemberWithProfileAsync(int userId, CancellationToken ct = default);

    /// <summary>Tracked member with profile, used when the profile is updated.</summary>
    Task<User?> GetMemberWithProfileForUpdateAsync(int userId, CancellationToken ct = default);

    /// <summary>Read-only (AsNoTracking) coach with public profile.</summary>
    Task<User?> GetCoachWithProfileAsync(int userId, CancellationToken ct = default);

    /// <summary>Tracked coach with public profile, used when the profile is updated.</summary>
    Task<User?> GetCoachWithProfileForUpdateAsync(int userId, CancellationToken ct = default);

    void AddCoachProfile(CoachProfile profile);
}
