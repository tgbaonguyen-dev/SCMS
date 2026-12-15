namespace SCMS.Data.Repositories.Identity;

public sealed record MemberLookupRow(int Id, string MemberCode, string FullName, string Email, string? Phone, string Status,
    string MembershipStatus, DateOnly? MembershipEndDate, int ActiveClassCount, bool HasDeclaration = false);
