namespace SCMS.Business.Services.Identity;

public sealed record AuthUserDto(
    int Id, string Email, string FullName, string? Phone, string RoleCode,
    string? MemberCode, bool MustChangePassword, IReadOnlyList<string> Permissions);
