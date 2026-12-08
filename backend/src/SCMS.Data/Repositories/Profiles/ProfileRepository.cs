using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Profiles;

public class ProfileRepository : IProfileRepository
{
    private readonly AppDbContext _db;

    public ProfileRepository(AppDbContext db)
    {
        _db = db;
    }

    public Task<User?> GetMemberWithProfileAsync(int userId, CancellationToken ct = default)
    {
        // Read-only: used by GET /profile.
        return _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .Include(u => u.MemberProfile)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);
    }

    public Task<User?> GetMemberWithProfileForUpdateAsync(int userId, CancellationToken ct = default)
    {
        // Tracked: ProfileService changes the user and profile and then saves.
        return _db.Users
            .Include(u => u.Role)
            .Include(u => u.MemberProfile)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);
    }

    public Task<User?> GetCoachWithProfileAsync(int userId, CancellationToken ct = default)
    {
        // Read-only: used by GET coach profile.
        return _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .Include(u => u.CoachProfile)
            .FirstOrDefaultAsync(u => u.Id == userId && u.Role.Code == RoleCodes.Coach, ct);
    }

    public Task<User?> GetCoachWithProfileForUpdateAsync(int userId, CancellationToken ct = default)
    {
        // Tracked: ProfileService changes the coach profile and then saves.
        return _db.Users
            .Include(u => u.Role)
            .Include(u => u.CoachProfile)
            .FirstOrDefaultAsync(u => u.Id == userId && u.Role.Code == RoleCodes.Coach, ct);
    }

    public void AddCoachProfile(CoachProfile profile)
    {
        _db.CoachProfiles.Add(profile);
    }
}
