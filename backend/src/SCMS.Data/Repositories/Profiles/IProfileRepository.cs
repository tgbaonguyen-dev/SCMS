using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Profiles;

public interface IProfileRepository
{
    Task<User?> GetMemberWithProfileAsync(int userId, CancellationToken ct = default);

    Task<User?> GetCoachWithProfileAsync(int userId, CancellationToken ct = default);

    void AddCoachProfile(CoachProfile profile);
}
