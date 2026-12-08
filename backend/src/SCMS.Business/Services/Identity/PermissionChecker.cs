using Microsoft.Extensions.Caching.Memory;
using SCMS.Business.Common.Auth;
using SCMS.Data.Repositories.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Identity;

public class PermissionChecker : IPermissionChecker
{
    private static readonly TimeSpan _cacheDuration = TimeSpan.FromMinutes(5);

    private readonly RolePermissionRepository _repository;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IMemoryCache _cache;

    public PermissionChecker(
        RolePermissionRepository repository,
        ICurrentUserAccessor currentUser,
        IMemoryCache cache)
    {
        _repository = repository;
        _currentUser = currentUser;
        _cache = cache;
    }

    public Task<bool> HasPermissionAsync(string permissionCode, CancellationToken ct = default)
        => HasAnyPermissionAsync([permissionCode], ct);

    public async Task<bool> HasAnyPermissionAsync(
        IReadOnlyCollection<string> permissionCodes,
        CancellationToken ct = default)
    {
        if (!_currentUser.IsAuthenticated || permissionCodes.Count == 0)
        {
            return false;
        }

        if (_currentUser.RoleCode == RoleCodes.Manager)
        {
            return true;
        }

        if (_currentUser.RoleCode != RoleCodes.Coach && _currentUser.RoleCode != RoleCodes.Receptionist)
        {
            return false;
        }

        HashSet<string> enabled = await GetEnabledForRoleAsync(_currentUser.RoleCode, ct);
        foreach (string code in permissionCodes)
        {
            if (enabled.Contains(code))
            {
                return true;
            }
        }

        return false;
    }

    public void InvalidateRole(string roleCode)
    {
        _cache.Remove(CacheKey(roleCode));
    }

    private async Task<HashSet<string>> GetEnabledForRoleAsync(string roleCode, CancellationToken ct)
    {
        string key = CacheKey(roleCode);
        if (_cache.TryGetValue(key, out HashSet<string>? cached) && cached != null)
        {
            return cached;
        }

        List<string> codes = await _repository.GetEnabledCodesByRoleAsync(roleCode, ct);
        var set = new HashSet<string>(codes, StringComparer.Ordinal);
        _cache.Set(key, set, _cacheDuration);
        return set;
    }

    private static string CacheKey(string roleCode) => $"scms:rbac:role:{roleCode}";
}
