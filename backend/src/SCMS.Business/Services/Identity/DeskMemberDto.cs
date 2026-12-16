namespace SCMS.Business.Services.Identity;

public sealed record DeskMemberDto(int Id, string MemberCode, string FullName, string Email, string? Phone, string Status,
    string MembershipStatus = "NONE", DateOnly? MembershipEndDate = null, int ActiveClassCount = 0, bool? HasDeclaration = null);
