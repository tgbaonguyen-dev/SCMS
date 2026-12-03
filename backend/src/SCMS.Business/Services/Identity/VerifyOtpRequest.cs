namespace SCMS.Business.Services.Identity;

public sealed record VerifyOtpRequest(string? Email, string? OtpCode);
