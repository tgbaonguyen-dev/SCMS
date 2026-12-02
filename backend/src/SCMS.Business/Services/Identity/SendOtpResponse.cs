namespace SCMS.Business.Services.Identity;

public sealed record SendOtpResponse(int CooldownSeconds, int ExpiresInSeconds, int MaxAttempts, string? Message = null);
