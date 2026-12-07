using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Identity;

public class AccountRepository
{
    private readonly AppDbContext _db;

    public AccountRepository(AppDbContext db)
    {
        _db = db;
    }

    public Task<IDbContextTransaction> BeginTransactionAsync(CancellationToken ct = default)
    {
        return _db.Database.BeginTransactionAsync(ct);
    }

    public async Task<User?> GetByEmailForUpdateAsync(string email, CancellationToken ct = default)
    {
        var users = await _db.Users
            .FromSqlInterpolated($"SELECT * FROM users WHERE lower(btrim(email)) = lower({email}) FOR UPDATE")
            .ToListAsync(ct);
        return users.SingleOrDefault();
    }

    public async Task<User?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
    {
        var users = await _db.Users
            .FromSqlInterpolated($"SELECT * FROM users WHERE id = {id} FOR UPDATE")
            .ToListAsync(ct);
        return users.SingleOrDefault();
    }

    public Task<AccountIdentity?> GetIdentityAsync(int id, CancellationToken ct = default)
    {
        return _db.Users.AsNoTracking()
            .Where(user => user.Id == id && user.Status == AccountStatusCodes.Active)
            .Select(user => new AccountIdentity(
                user.Id, user.Email, user.FullName, user.Phone, user.RoleId, user.Role.Code,
                user.MemberProfile == null ? null : user.MemberProfile.MemberCode, user.MustChangePassword))
            .SingleOrDefaultAsync(ct);
    }

    public Task<string[]> GetPermissionsAsync(short roleId, string roleCode, CancellationToken ct = default)
    {
        if (roleCode == RoleCodes.Manager)
        {
            return _db.Permissions.AsNoTracking()
                .OrderBy(permission => permission.Code)
                .Select(permission => permission.Code)
                .ToArrayAsync(ct);
        }

        return _db.RolePermissions.AsNoTracking()
            .Where(permission => permission.RoleId == roleId && permission.IsEnabled)
            .OrderBy(permission => permission.Permission.Code)
            .Select(permission => permission.Permission.Code)
            .ToArrayAsync(ct);
    }

    public Task<short> GetMemberRoleIdAsync(CancellationToken ct = default)
    {
        return _db.Roles.AsNoTracking()
            .Where(role => role.Code == RoleCodes.Member)
            .Select(role => role.Id)
            .SingleAsync(ct);
    }

    public Task LockMemberCodeAllocationAsync(CancellationToken ct = default)
    {
        return _db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(128910, 0)", ct);
    }

    public Task<bool> MemberCodeExistsAsync(string code, CancellationToken ct = default)
    {
        return _db.MemberProfiles.AsNoTracking().AnyAsync(profile => profile.MemberCode == code, ct);
    }

    public Task<Dictionary<string, string>> GetSettingsAsync(CancellationToken ct = default)
    {
        return _db.SystemSettings.AsNoTracking()
            .Where(setting => setting.Key.StartsWith("auth."))
            .Select(setting => new { setting.Key, setting.Value })
            .ToDictionaryAsync(setting => setting.Key, setting => setting.Value, ct);
    }

    public async Task<(List<MemberLookupRow> Items, int Total)> SearchMembersAsync(
        string search, int page, int pageSize, CancellationToken ct)
    {
        var query = _db.MemberProfiles.AsNoTracking().AsQueryable();
        if (search.Length > 0)
        {
            query = query.Where(profile => profile.MemberCode.ToLower().Contains(search) ||
                profile.User.FullName.ToLower().Contains(search) || profile.User.Email.ToLower().Contains(search) ||
                (profile.User.Phone != null && profile.User.Phone.Contains(search)));
        }

        int total = await query.CountAsync(ct);
        var items = await query.OrderBy(profile => profile.User.FullName).ThenBy(profile => profile.UserId)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(profile => new MemberLookupRow(profile.UserId, profile.MemberCode, profile.User.FullName,
                profile.User.Email, profile.User.Phone, profile.User.Status)).ToListAsync(ct);
        return (items, total);
    }

    public void Add(User user)
    {
        _db.Users.Add(user);
    }

    public void AddAuditLog(AuditLog entry)
    {
        _db.AuditLogs.Add(entry);
    }
}
