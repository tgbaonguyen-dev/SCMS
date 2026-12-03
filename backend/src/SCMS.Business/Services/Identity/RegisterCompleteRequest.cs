namespace SCMS.Business.Services.Identity;

public sealed record RegisterCompleteRequest(
    string? VerificationToken,
    string? FullName,
    DateOnly? DateOfBirth,
    string? Gender,
    string? Phone,
    string? Password,
    string? ConfirmPassword,
    bool AiConsent) : MemberProfileRequest(FullName, DateOfBirth, Gender, Phone);
