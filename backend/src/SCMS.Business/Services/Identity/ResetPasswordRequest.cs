namespace SCMS.Business.Services.Identity;

public sealed record ResetPasswordRequest(string? VerificationToken, string? NewPassword, string? ConfirmPassword);
