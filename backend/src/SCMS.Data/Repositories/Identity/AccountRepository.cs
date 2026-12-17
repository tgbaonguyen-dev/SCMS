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
                .Where(permission => permission.Code != RolePermissionRepository.RetiredCoachEdit)
                .OrderBy(permission => permission.Code)
                .Select(permission => permission.Code)
                .ToArrayAsync(ct);
        }

        return _db.RolePermissions.AsNoTracking()
            .Where(permission => permission.RoleId == roleId && permission.IsEnabled &&
                permission.Permission.Code != RolePermissionRepository.RetiredCoachEdit)
            .OrderBy(permission => permission.Permission.Code)
            .Select(permission => permission.Permission.Code)
            .ToArrayAsync(ct);
    }

    public Task<short> GetMemberRoleIdAsync(CancellationToken ct = default)
    {
        return GetRoleIdByCodeAsync(RoleCodes.Member, ct);
    }

    public Task<short> GetRoleIdByCodeAsync(string roleCode, CancellationToken ct = default)
    {
        return _db.Roles.AsNoTracking()
            .Where(role => role.Code == roleCode)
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

    public Task LockManagerRoleAsync(CancellationToken ct = default)
    {
        return _db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(128912, 0)", ct);
    }

    public async Task<User?> GetByIdWithDetailsForUpdateAsync(int id, CancellationToken ct = default)
    {
        var user = await GetByIdForUpdateAsync(id, ct);
        if (user is null)
        {
            return null;
        }

        await _db.Entry(user).Reference(u => u.Role).LoadAsync(ct);
        await _db.Entry(user).Reference(u => u.MemberProfile).LoadAsync(ct);
        await _db.Entry(user).Reference(u => u.CoachProfile).LoadAsync(ct);
        return user;
    }

    public Task<int> CountActiveManagersAsync(CancellationToken ct = default)
    {
        return _db.Users.AsNoTracking()
            .CountAsync(user => user.Role.Code == RoleCodes.Manager && user.Status == AccountStatusCodes.Active, ct);
    }

    public Task<List<UpcomingCoachSessionRow>> GetUpcomingCoachSessionsAsync(
        int coachId, DateTime nowUtc, CancellationToken ct = default)
    {
        return _db.Sessions.AsNoTracking()
            .Where(session => session.CoachId == coachId &&
                session.Status == SessionStatuses.Scheduled &&
                session.EndsAt > nowUtc &&
                session.Class.DeletedAt == null)
            .OrderBy(session => session.StartsAt)
            .Select(session => new UpcomingCoachSessionRow(
                session.Id, session.ClassId, session.Class.Name, session.StartsAt, session.EndsAt))
            .ToListAsync(ct);
    }

    public Task<bool> HasTeachingAssignmentAsync(int coachId, int[] sportIds, DateTime now, CancellationToken ct)
    {
        return _db.Classes.AnyAsync(c => c.DeletedAt == null && sportIds.Contains(c.Course.SportId)
            && (c.Status == ClassStatuses.Draft || c.Status == ClassStatuses.Open || c.Status == ClassStatuses.Ongoing)
            && (c.CoachId == coachId || c.Sessions.Any(s => s.CoachId == coachId
                && s.Status != SessionStatuses.Cancelled && s.EndsAt > now)), ct);
    }

    public async Task<List<Sport>> GetTeachingSportsAsync(int[] ids, CancellationToken ct)
    {
        return await _db.Sports.Where(s => ids.Contains(s.Id) && s.DeletedAt == null).ToListAsync(ct);
    }

    public async Task LoadTeachingSportsAsync(User user, CancellationToken ct)
    {
        await _db.Entry(user).Collection(u => u.TeachingSports).LoadAsync(ct);
    }

    public async Task<(List<StaffLookupRow> Items, int Total)> SearchStaffAsync(
        string? roleCode, string? status, string search, int page, int pageSize, CancellationToken ct = default)
    {
        string[] staffRoles = [RoleCodes.Coach, RoleCodes.Receptionist, RoleCodes.Manager];
        var query = _db.Users.AsNoTracking()
            .Where(user => staffRoles.Contains(user.Role.Code));

        if (!string.IsNullOrEmpty(roleCode))
        {
            query = query.Where(user => user.Role.Code == roleCode);
        }

        if (!string.IsNullOrEmpty(status))
        {
            query = query.Where(user => user.Status == status);
        }

        if (search.Length > 0)
        {
            string folded = AppDbContext.Translate(search, AppDbContext.Accents, AppDbContext.Letters);
            query = query.Where(user =>
                AppDbContext.Translate(user.FullName.ToLower(), AppDbContext.Accents, AppDbContext.Letters).Contains(folded) ||
                user.Email.ToLower().Contains(search) ||
                (user.Phone != null && user.Phone.Contains(search)));
        }

        var activeClasses = _db.Classes
            .Where(c => c.DeletedAt == null && (c.Status == ClassStatuses.Open || c.Status == ClassStatuses.Ongoing));

        int total = await query.CountAsync(ct);
        var items = await query
            .OrderBy(user => user.FullName).ThenBy(user => user.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(user => new StaffLookupRow(
                user.Id,
                user.FullName,
                user.Email,
                user.Phone,
                user.Role.Code,
                user.Status,
                user.MustChangePassword,
                user.LockReason,
                user.CoachProfile == null ? null : user.CoachProfile.Specialties,
                user.TeachingSports.Select(s => s.Id).ToArray(),
                user.Role.Code == RoleCodes.Coach ? activeClasses.Count(c => c.CoachId == user.Id) : 0,
                user.CreatedAt))
            .ToListAsync(ct);

        return (items, total);
    }

    public async Task<StaffLookupRow?> GetStaffRowByIdAsync(int id, CancellationToken ct = default)
    {
        string[] staffRoles = [RoleCodes.Coach, RoleCodes.Receptionist, RoleCodes.Manager];
        var activeClasses = _db.Classes
            .Where(c => c.DeletedAt == null && (c.Status == ClassStatuses.Open || c.Status == ClassStatuses.Ongoing));

        return await _db.Users.AsNoTracking()
            .Where(user => user.Id == id && staffRoles.Contains(user.Role.Code))
            .Select(user => new StaffLookupRow(
                user.Id,
                user.FullName,
                user.Email,
                user.Phone,
                user.Role.Code,
                user.Status,
                user.MustChangePassword,
                user.LockReason,
                user.CoachProfile == null ? null : user.CoachProfile.Specialties,
                user.TeachingSports.Select(s => s.Id).ToArray(),
                user.Role.Code == RoleCodes.Coach ? activeClasses.Count(c => c.CoachId == user.Id) : 0,
                user.CreatedAt))
            .SingleOrDefaultAsync(ct);
    }

    public async Task<MemberDetailRow?> GetMemberDetailAsync(int id, CancellationToken ct = default)
    {
        var activeEnrollments = _db.Enrollments.AsNoTracking()
            .Where(e => e.MemberId == id && e.Status == EnrollmentStatuses.Enrolled &&
                e.Class.DeletedAt == null && (e.Class.Status == ClassStatuses.Open || e.Class.Status == ClassStatuses.Ongoing))
            .OrderBy(e => e.Class.Name)
            .Select(e => new MemberActiveClassRow(e.ClassId, e.Class.Name, e.Id,
                e.Class.Status == ClassStatuses.Open
                    ? e.Class.Sessions.Where(s => s.Status != SessionStatuses.Cancelled).Min(s => (DateTime?)s.StartsAt)
                    : null, e.Class.Price > 0));

        var raw = await _db.MemberProfiles.AsNoTracking()
            .Where(profile => profile.UserId == id && profile.User.Role.Code == RoleCodes.Member)
            .Select(profile => new
            {
                profile.UserId,
                profile.MemberCode,
                profile.User.Email,
                profile.User.FullName,
                profile.User.Phone,
                profile.User.Status,
                profile.User.LockReason,
                profile.DateOfBirth,
                profile.Gender,
                profile.AvatarUrl,
                profile.TrainingGoal,
                profile.InjuryNote,
                profile.HealthAnswers,
                profile.HasHealthFlag,
                profile.HealthNote,
                profile.HealthDeclaredAt,
                profile.EmergencyContactName,
                profile.EmergencyContactPhone,
                profile.AiConsent,
                PaidThrough = profile.User.MembershipMembers
                    .Where(m => m.Status == MembershipStatuses.Active || m.Status == MembershipStatuses.PendingStart)
                    .Max(m => (DateOnly?)m.EndDate),
                Current = profile.User.MembershipMembers
                    .Where(m => m.Status == MembershipStatuses.Active || m.Status == MembershipStatuses.PendingStart ||
                        m.Status == MembershipStatuses.Expired)
                    .OrderBy(m => m.Status == MembershipStatuses.Active ? 0 : m.Status == MembershipStatuses.PendingStart ? 1 : 2)
                    .ThenBy(m => m.Status == MembershipStatuses.PendingStart ? m.StartDate : DateOnly.MaxValue)
                    .ThenByDescending(m => m.EndDate).ThenBy(m => m.Id)
                    .Select(m => new { m.Id, m.Status, m.EndDate }).FirstOrDefault()
            })
            .SingleOrDefaultAsync(ct);

        if (raw is null)
        {
            return null;
        }

        List<MemberActiveClassRow> classes = await activeEnrollments.ToListAsync(ct);
        return new MemberDetailRow(
            raw.UserId,
            raw.MemberCode,
            raw.Email,
            raw.FullName,
            raw.Phone,
            raw.Status,
            raw.LockReason,
            raw.DateOfBirth,
            raw.Gender,
            raw.AvatarUrl,
            raw.TrainingGoal,
            raw.InjuryNote,
            raw.HealthAnswers,
            raw.HasHealthFlag,
            raw.HealthNote,
            raw.HealthDeclaredAt,
            raw.EmergencyContactName,
            raw.EmergencyContactPhone,
            raw.AiConsent,
            raw.Current == null ? "NONE" : raw.Current.Status,
            raw.PaidThrough ?? raw.Current?.EndDate,
            classes,
            raw.Current?.Id);
    }

    public Task<bool> MemberCodeExistsAsync(string code, CancellationToken ct = default)
    {
        return _db.MemberProfiles.AsNoTracking().AnyAsync(profile => profile.MemberCode == code, ct);
    }

    public Task<Dictionary<string, string>> GetSettingsAsync(CancellationToken ct = default)
    {
        return _db.SystemSettings.AsNoTracking()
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
            string folded = AppDbContext.Translate(search, AppDbContext.Accents, AppDbContext.Letters);
            profiles = profiles.Where(profile => profile.MemberCode.ToLower().Contains(search) ||
                AppDbContext.Translate(profile.User.FullName.ToLower(), AppDbContext.Accents, AppDbContext.Letters).Contains(folded) || profile.User.Email.ToLower().Contains(search) ||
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
            PaidThrough = profile.User.MembershipMembers
                    .Where(m => m.Status == MembershipStatuses.Active || m.Status == MembershipStatuses.PendingStart)
                    .Max(m => (DateOnly?)m.EndDate),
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
                row.Current == null ? "NONE" : row.Current.Status, row.PaidThrough ?? (row.Current == null ? null : row.Current.EndDate),
                activeEnrollments.Count(e => e.MemberId == row.Profile.UserId), row.Profile.HealthDeclaredAt != null)).ToListAsync(ct);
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
