using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Identity;

public class OtpRepository
{
    private readonly AppDbContext _db;

    public OtpRepository(AppDbContext db)
    {
        _db = db;
    }

    public Task<OtpCode?> GetLatestAsync(string email, string purpose, CancellationToken ct = default)
    {
        return _db.OtpCodes
            .FromSqlInterpolated($"SELECT * FROM otp_codes WHERE lower(btrim(email)) = lower({email}) AND purpose = {purpose}")
            .OrderByDescending(otp => otp.CreatedAt).ThenByDescending(otp => otp.Id)
            .FirstOrDefaultAsync(ct);
    }

    public Task<OtpCode?> GetLatestForUserAsync(string email, string purpose, int userId, CancellationToken ct = default)
    {
        return _db.OtpCodes
            .FromSqlInterpolated($"SELECT * FROM otp_codes WHERE lower(btrim(email)) = lower({email}) AND purpose = {purpose} AND user_id = {userId}")
            .OrderByDescending(otp => otp.CreatedAt).ThenByDescending(otp => otp.Id)
            .FirstOrDefaultAsync(ct);
    }

    public Task<OtpCode?> GetLatestActiveForUserAsync(int userId, string purpose, CancellationToken ct = default)
    {
        return _db.OtpCodes
            .Where(otp => otp.UserId == userId && otp.Purpose == purpose && otp.ConsumedAt == null)
            .OrderByDescending(otp => otp.CreatedAt).ThenByDescending(otp => otp.Id)
            .FirstOrDefaultAsync(ct);
    }

    public Task<string?> GetEmailAsync(long id, CancellationToken ct = default)
    {
        return _db.OtpCodes.AsNoTracking().Where(otp => otp.Id == id)
            .Select(otp => otp.Email).SingleOrDefaultAsync(ct);
    }

    public Task<string?> GetDeliverableEmailAsync(long id, DateTime now, CancellationToken ct = default)
    {
        return _db.OtpCodes.AsNoTracking()
            .Where(otp => otp.Id == id && otp.ConsumedAt == null && otp.VerifiedAt == null &&
                otp.ExpiresAt > now && otp.User != null && otp.User.Status == AccountStatusCodes.Active &&
                otp.User.Email.Trim().ToLower() == otp.Email)
            .Select(otp => otp.Email).SingleOrDefaultAsync(ct);
    }

    public void Add(OtpCode otp)
    {
        _db.OtpCodes.Add(otp);
    }
}
