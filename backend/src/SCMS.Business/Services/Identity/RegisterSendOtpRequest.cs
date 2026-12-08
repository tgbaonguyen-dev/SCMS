namespace SCMS.Business.Services.Identity;

public sealed record RegisterSendOtpRequest(
    string? Email,
    string? FullName,
    DateOnly? DateOfBirth,
    string? Gender,
    string? Phone) : MemberProfileRequest(FullName, DateOfBirth, Gender, Phone);
