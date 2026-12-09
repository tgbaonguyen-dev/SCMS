namespace SCMS.Business.Services.Identity;

public sealed record SendChangeEmailOtpRequest(
    string? CurrentPassword,
    string? NewEmail);

public sealed record DeskSendChangeEmailOtpRequest(
    string? NewEmail);

public sealed record ConfirmChangeEmailRequest(
    string? NewEmail,
    string? OtpCode);
