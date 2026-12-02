namespace SCMS.Business.Services.Identity;

public sealed record ActivateAccountRequest(string? VerificationToken, string? Password, string? ConfirmPassword);
