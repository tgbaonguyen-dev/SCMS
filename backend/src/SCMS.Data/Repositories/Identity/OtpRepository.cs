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

    public Task LockEmailAsync(string email, CancellationToken ct = default)
    {
        // Locks an email even before an account or an OTP row exists.
        return _db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(128911, hashtext(lower({email})))", ct);
    }

    public Task<OtpCode?> GetLatestAsync(string email, string purpose, CancellationToken ct = default)
    {
        return _db.OtpCodes
            .FromSqlInterpolated($"SELECT * FROM otp_codes WHERE lower(btrim(email)) = lower({email}) AND purpose = {purpose}")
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
