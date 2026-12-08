using Microsoft.AspNetCore.Mvc.Filters;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Data.Repositories.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Api.Authentication;

// Member self-service and manager access are controlled by the endpoint's role policy.
[AttributeUsage(AttributeTargets.Method)]
public sealed class ReceptionPermissionAttribute : ActionFilterAttribute
{
    private readonly string _permission;

    public ReceptionPermissionAttribute(string permission)
    {
        _permission = permission;
    }

    public override async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        IServiceProvider services = context.HttpContext.RequestServices;
        ICurrentUserAccessor user = services.GetRequiredService<ICurrentUserAccessor>();
        if (user.RoleCode == RoleCodes.Receptionist)
        {
            AccountRepository accounts = services.GetRequiredService<AccountRepository>();
            CancellationToken ct = context.HttpContext.RequestAborted;
            AccountIdentity? identity = await accounts.GetIdentityAsync(user.UserId, ct);
            if (identity == null || identity.RoleCode != RoleCodes.Receptionist ||
                !(await accounts.GetPermissionsAsync(identity.RoleId, identity.RoleCode, ct)).Contains(_permission))
            {
                throw new ForbiddenException();
            }
        }
        await next();
    }
}
