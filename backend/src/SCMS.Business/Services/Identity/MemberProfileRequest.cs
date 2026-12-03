namespace SCMS.Business.Services.Identity;

public abstract record MemberProfileRequest(
    string? FullName,
    DateOnly? DateOfBirth,
    string? Gender,
    string? Phone);
