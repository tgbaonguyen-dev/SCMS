namespace SCMS.Business.Common.Auth;

/// <summary>
/// Fallback checker used only when unit tests construct services directly without DI.
/// Production and WebApplicationFactory requests always resolve PermissionChecker.
/// </summary>
public sealed class AllowAllPermissionChecker : IPermissionChecker
{
    public static readonly AllowAllPermissionChecker Instance = new();

    private AllowAllPermissionChecker()
    {
    }

    public Task<bool> HasPermissionAsync(string permissionCode, CancellationToken ct = default)
        => Task.FromResult(true);

    public Task<bool> HasAnyPermissionAsync(IReadOnlyCollection<string> permissionCodes, CancellationToken ct = default)
        => Task.FromResult(true);

    public void InvalidateRole(string roleCode)
    {
    }
}
