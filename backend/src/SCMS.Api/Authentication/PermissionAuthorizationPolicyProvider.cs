using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;

namespace SCMS.Api.Authentication;

public sealed class PermissionAuthorizationPolicyProvider : IAuthorizationPolicyProvider
{
    private readonly DefaultAuthorizationPolicyProvider _fallback;

    public PermissionAuthorizationPolicyProvider(IOptions<AuthorizationOptions> options)
    {
        _fallback = new DefaultAuthorizationPolicyProvider(options);
    }

    public Task<AuthorizationPolicy> GetDefaultPolicyAsync()
        => _fallback.GetDefaultPolicyAsync();

    public Task<AuthorizationPolicy?> GetFallbackPolicyAsync()
        => _fallback.GetFallbackPolicyAsync();

    public Task<AuthorizationPolicy?> GetPolicyAsync(string policyName)
    {
        if (!policyName.StartsWith(RequirePermissionAttribute.PolicyPrefix, StringComparison.Ordinal))
        {
            return _fallback.GetPolicyAsync(policyName);
        }

        string payload = policyName[RequirePermissionAttribute.PolicyPrefix.Length..];
        int separatorIndex = payload.IndexOf(':');
        if (separatorIndex <= 0 || separatorIndex == payload.Length - 1)
        {
            return _fallback.GetPolicyAsync(policyName);
        }

        bool allowMember = payload[..separatorIndex] == "M";
        string[] codes = payload[(separatorIndex + 1)..]
            .Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (codes.Length == 0)
        {
            return _fallback.GetPolicyAsync(policyName);
        }

        AuthorizationPolicy policy = new AuthorizationPolicyBuilder()
            .RequireAuthenticatedUser()
            .AddRequirements(new PermissionRequirement(codes, allowMember))
            .Build();

        return Task.FromResult<AuthorizationPolicy?>(policy);
    }
}
