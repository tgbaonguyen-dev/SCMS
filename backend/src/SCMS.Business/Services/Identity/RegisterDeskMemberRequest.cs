namespace SCMS.Business.Services.Identity;

public sealed record RegisterDeskMemberRequest(
    string? Email, string? FullName, DateOnly? DateOfBirth, string? Gender, string? Phone,
    string? EmergencyContactName, string? EmergencyContactPhone)
    : MemberProfileRequest(FullName, DateOfBirth, Gender, Phone);
