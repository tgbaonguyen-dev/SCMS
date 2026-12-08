using Microsoft.AspNetCore.Authorization;
using SCMS.Business.Common.Auth;
using SCMS.Domain.Entities;

namespace SCMS.Api.Authentication;

public sealed class PermissionAuthorizationHandler : AuthorizationHandler<PermissionRequirement>
{
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IPermissionChecker _permissionChecker;

    public PermissionAuthorizationHandler(
        ICurrentUserAccessor currentUser,
        IPermissionChecker permissionChecker)
    {
        _currentUser = currentUser;
        _permissionChecker = permissionChecker;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        PermissionRequirement requirement)
    {
        if (!_currentUser.IsAuthenticated)
        {
            return;
        }

        if (_currentUser.RoleCode == RoleCodes.Manager)
        {
            context.Succeed(requirement);
            return;
        }

        if (_currentUser.RoleCode == RoleCodes.Member)
        {
            if (requirement.AllowMember)
            {
                context.Succeed(requirement);
            }

            return;
        }

        if (await _permissionChecker.HasAnyPermissionAsync(requirement.PermissionCodes))
        {
            context.Succeed(requirement);
        }
    }
}
