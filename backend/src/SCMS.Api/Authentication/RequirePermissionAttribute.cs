using Microsoft.AspNetCore.Authorization;

namespace SCMS.Api.Authentication;

/// <summary>
/// Enforces dynamic staff permissions stored in role_permissions (UC13 / NFR-16).
/// Implements IAuthorizeData so ASP.NET Core evaluates it alongside [Authorize(Roles = ...)]
/// without colliding with single-attribute reflection lookups for AuthorizeAttribute.
/// Managers always satisfy every permission; Members satisfy it only when AllowMember is true.
/// Passing multiple codes grants access if the caller has any one of them; stacking attributes requires all.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = true)]
public sealed class RequirePermissionAttribute : Attribute, IAuthorizeData
{
    public const string PolicyPrefix = "SCMS.Permission:";

    private readonly string[] _permissionCodes;
    private bool _allowMember;

    public RequirePermissionAttribute(params string[] permissionCodes)
    {
        if (permissionCodes == null || permissionCodes.Length == 0)
        {
            throw new ArgumentException("At least one permission code is required.", nameof(permissionCodes));
        }

        _permissionCodes = permissionCodes;
        UpdatePolicy();
    }

    public string? Policy { get; set; }

    public string? Roles { get; set; }

    public string? AuthenticationSchemes { get; set; }

    public bool AllowMember
    {
        get => _allowMember;
        set
        {
            _allowMember = value;
            UpdatePolicy();
        }
    }

    private void UpdatePolicy()
    {
        string mode = _allowMember ? "M" : "S";
        Policy = $"{PolicyPrefix}{mode}:{string.Join('|', _permissionCodes)}";
    }
}
