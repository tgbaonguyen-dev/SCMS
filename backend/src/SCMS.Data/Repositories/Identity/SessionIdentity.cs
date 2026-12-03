namespace SCMS.Data.Repositories.Identity;

public sealed record SessionIdentity(string RoleCode, bool MustChangePassword, string TokenHash);
