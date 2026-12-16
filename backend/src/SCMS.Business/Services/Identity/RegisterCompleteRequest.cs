namespace SCMS.Business.Services.Identity;

public sealed record RegisterCompleteRequest(
    string? VerificationToken,
    string? FullName,
    DateOnly? DateOfBirth,
    string? Gender,
    string? Phone,
    string? Password,
    string? ConfirmPassword,
    bool AiConsent,
    List<bool?>? HealthDeclaration = null,
    string? HealthNote = null) : MemberProfileRequest(FullName, DateOfBirth, Gender, Phone);
