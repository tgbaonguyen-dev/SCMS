using Microsoft.AspNetCore.Authorization;

namespace SCMS.Api.Authentication;

public sealed class PermissionRequirement : IAuthorizationRequirement
{
    public PermissionRequirement(IReadOnlyList<string> permissionCodes, bool allowMember)
    {
        PermissionCodes = permissionCodes;
        AllowMember = allowMember;
    }

    public IReadOnlyList<string> PermissionCodes { get; }

    public bool AllowMember { get; }
}
