using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Identity;

public class SessionRepository
{
    private readonly AppDbContext _db;

    public SessionRepository(AppDbContext db)
    {
        _db = db;
    }

    public Task<int?> GetUserIdByHashAsync(string hash, CancellationToken ct = default)
    {
        return _db.RefreshTokens.AsNoTracking().Where(session => session.TokenHash == hash)
            .Select(session => (int?)session.UserId).SingleOrDefaultAsync(ct);
    }

    public Task<RefreshToken?> GetAsync(int userId, long id, CancellationToken ct = default)
    {
        return _db.RefreshTokens.SingleOrDefaultAsync(session => session.UserId == userId && session.Id == id, ct);
    }

    public Task<RefreshToken?> GetByHashAsync(string hash, CancellationToken ct = default)
    {
        return _db.RefreshTokens.SingleOrDefaultAsync(session => session.TokenHash == hash, ct);
    }

    public Task<SessionIdentity?> GetIdentityAsync(int userId, long id, DateTime now, CancellationToken ct = default)
    {
        return _db.RefreshTokens.AsNoTracking()
            .Where(session => session.UserId == userId && session.Id == id && session.RevokedAt == null &&
                session.ExpiresAt > now && session.User.Status == AccountStatusCodes.Active)
            .Select(session => new SessionIdentity(session.User.Role.Code, session.User.MustChangePassword, session.TokenHash))
            .SingleOrDefaultAsync(ct);
    }

    public async Task RevokeActiveAsync(int userId, long? keepId, DateTime now, CancellationToken ct = default)
    {
        var sessions = await _db.RefreshTokens
            .Where(session => session.UserId == userId && session.RevokedAt == null && session.ExpiresAt > now)
            .Where(session => keepId == null || session.Id != keepId)
            .ToListAsync(ct);

        foreach (RefreshToken session in sessions)
        {
            session.RevokedAt = now;
        }
    }

    public void Add(RefreshToken session)
    {
        _db.RefreshTokens.Add(session);
    }
}
