using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Identity;

public class RolePermissionRepository
{
    // Older databases still contain this grant. Profile editing is now manager-only.
    internal const string RetiredCoachEdit = "coach_profile.edit_own";
    private readonly AppDbContext _db;

    public RolePermissionRepository(AppDbContext db)
    {
        _db = db;
    }

    public Task<List<RolePermission>> GetMatrixAsync(CancellationToken ct)
        => _db.RolePermissions.AsNoTracking().Where(p => p.Permission.Code != RetiredCoachEdit).Include(p => p.Permission).Include(p => p.Role)
            .Where(p => p.Role.Code == RoleCodes.Coach || p.Role.Code == RoleCodes.Receptionist)
            .OrderBy(p => p.PermissionId).ToListAsync(ct);

    public Task<List<RolePermission>> GetForUpdateAsync(string roleCode, CancellationToken ct)
        => _db.RolePermissions.Where(p => p.Permission.Code != RetiredCoachEdit).Include(p => p.Permission).Where(p => p.Role.Code == roleCode)
            .OrderBy(p => p.PermissionId).ToListAsync(ct);

    public Task<List<string>> GetEnabledCodesByRoleAsync(string roleCode, CancellationToken ct = default)
        => _db.RolePermissions.AsNoTracking().Where(p => p.Permission.Code != RetiredCoachEdit)
            .Where(p => p.Role.Code == roleCode && p.IsEnabled)
            .Select(p => p.Permission.Code)
            .ToListAsync(ct);

    public void AddAudit(AuditLog entry) => _db.AuditLogs.Add(entry);
}
