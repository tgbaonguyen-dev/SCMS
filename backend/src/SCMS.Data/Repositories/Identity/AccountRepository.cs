using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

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

    public Task LockEmailAsync(string email, CancellationToken ct = default)
    {
        // Locks an email even before an account or an OTP row exists.
        return _db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(128911, hashtext(lower({email})))", ct);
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

    public Task<string?> GetPendingActivationEmailAsync(int memberId, CancellationToken ct)
    {
        return _db.MemberProfiles.AsNoTracking()
            .Where(profile => profile.UserId == memberId && profile.User.Status == AccountStatusCodes.PendingActivation)
            .Select(profile => profile.User.Email)
            .SingleOrDefaultAsync(ct);
    }

    public async Task<(List<MemberLookupRow> Items, int Total)> SearchMembersAsync(
        string search, string? membershipStatus, int? classId, string? status, int page, int pageSize, CancellationToken ct)
    {
        var profiles = _db.MemberProfiles.AsNoTracking().AsQueryable();
        if (search.Length > 0)
        {
            profiles = profiles.Where(profile => profile.MemberCode.ToLower().Contains(search) ||
                profile.User.FullName.ToLower().Contains(search) || profile.User.Email.ToLower().Contains(search) ||
                (profile.User.Phone != null && profile.User.Phone.Contains(search)));
        }

        if (!string.IsNullOrEmpty(status))
        {
            profiles = profiles.Where(profile => profile.User.Status == status);
        }

        var activeEnrollments = _db.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled &&
            e.Class.DeletedAt == null && (e.Class.Status == ClassStatuses.Open || e.Class.Status == ClassStatuses.Ongoing));
        if (classId.HasValue)
        {
            profiles = profiles.Where(profile => activeEnrollments.Any(e =>
                e.MemberId == profile.UserId && e.ClassId == classId.Value));
        }

        // Show the effective plan first, then the nearest paid future plan, then the most recently expired one.
        var query = profiles.Select(profile => new
        {
            Profile = profile,
            Current = profile.User.MembershipMembers
                .Where(m => m.Status == MembershipStatuses.Active || m.Status == MembershipStatuses.PendingStart ||
                    m.Status == MembershipStatuses.Expired)
                .OrderBy(m => m.Status == MembershipStatuses.Active ? 0 : m.Status == MembershipStatuses.PendingStart ? 1 : 2)
                .ThenBy(m => m.Status == MembershipStatuses.PendingStart ? m.StartDate : DateOnly.MaxValue)
                .ThenByDescending(m => m.EndDate).ThenBy(m => m.Id)
                .Select(m => new { m.Status, m.EndDate }).FirstOrDefault()
        });
        if (!string.IsNullOrEmpty(membershipStatus))
        {
            query = membershipStatus == "NONE"
                ? query.Where(row => row.Current == null)
                : query.Where(row => row.Current != null && row.Current.Status == membershipStatus);
        }

        int total = await query.CountAsync(ct);
        var items = await query.OrderBy(row => row.Profile.User.FullName).ThenBy(row => row.Profile.UserId)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(row => new MemberLookupRow(row.Profile.UserId, row.Profile.MemberCode, row.Profile.User.FullName,
                row.Profile.User.Email, row.Profile.User.Phone, row.Profile.User.Status,
                row.Current == null ? "NONE" : row.Current.Status, row.Current == null ? null : row.Current.EndDate,
                activeEnrollments.Count(e => e.MemberId == row.Profile.UserId))).ToListAsync(ct);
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
