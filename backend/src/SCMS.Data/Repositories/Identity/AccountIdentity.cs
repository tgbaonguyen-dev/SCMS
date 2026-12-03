namespace SCMS.Data.Repositories.Identity;

public sealed record AccountIdentity(
    int Id,
    string Email,
    string FullName,
    string? Phone,
    short RoleId,
    string RoleCode,
    string? MemberCode,
    bool MustChangePassword);
