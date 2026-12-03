namespace SCMS.Business.Common.Auth;

/// <summary>
/// Exposes the authenticated user identity to services.
/// Reads JWT claims when auth middleware is active; falls back to dev headers (X-Dev-User-Id / X-Dev-User-Role)
/// while Identity/JWT middleware is being developed in parallel.
/// </summary>
public interface ICurrentUserAccessor
{
    int UserId { get; }
    string RoleCode { get; }
    bool IsAuthenticated { get; }
}
