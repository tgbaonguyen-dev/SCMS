namespace SCMS.Business.Common.Auth;

/// <summary>
/// Checks dynamic staff permissions stored in role_permissions (with in-memory caching).
/// </summary>
public interface IPermissionChecker
{
    Task<bool> HasPermissionAsync(string permissionCode, CancellationToken ct = default);

    Task<bool> HasAnyPermissionAsync(IReadOnlyCollection<string> permissionCodes, CancellationToken ct = default);

    void InvalidateRole(string roleCode);
}
