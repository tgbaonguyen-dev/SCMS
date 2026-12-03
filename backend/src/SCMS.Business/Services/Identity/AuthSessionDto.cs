namespace SCMS.Business.Services.Identity;

public sealed record AuthSessionDto(
    string AccessToken, string RefreshToken, DateTime ExpiresAt,
    bool MustChangePassword, AuthUserDto User, IReadOnlyList<string> Permissions);
