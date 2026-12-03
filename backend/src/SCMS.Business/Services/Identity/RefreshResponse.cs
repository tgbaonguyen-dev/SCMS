namespace SCMS.Business.Services.Identity;

public sealed record RefreshResponse(string AccessToken, string RefreshToken, DateTime ExpiresAt);
