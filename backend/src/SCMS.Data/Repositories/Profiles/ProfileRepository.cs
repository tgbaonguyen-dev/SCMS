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
        return _db.Users
            .Include(u => u.Role)
            .Include(u => u.MemberProfile)
            .FirstOrDefaultAsync(u => u.Id == userId, ct);
    }

    public Task<User?> GetCoachWithProfileAsync(int userId, CancellationToken ct = default)
    {
        return _db.Users
            .Include(u => u.Role)
            .Include(u => u.CoachProfile)
            .FirstOrDefaultAsync(u => u.Id == userId && u.Role.Code == "COACH", ct);
    }

    public void AddCoachProfile(CoachProfile profile)
    {
        _db.CoachProfiles.Add(profile);
    }
}
