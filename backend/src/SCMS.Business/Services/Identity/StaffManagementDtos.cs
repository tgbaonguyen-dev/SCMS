namespace SCMS.Business.Services.Identity;

public sealed record StaffDirectoryItemDto(
    int Id,
    string FullName,
    string Email,
    string? Phone,
    string RoleCode,
    string Status,
    bool MustChangePassword,
    string? LockReason,
    string? Specialty,
    int[] SportIds,
    string? Assignment,
    DateTime CreatedAt);

public sealed record CreateStaffRequest(
    string? FullName,
    string? Email,
    string? Phone,
    string? RoleCode)
{
    public int[]? SportIds { get; init; }
}

public sealed record UpdateStaffRequest(
    string? FullName,
    string? Phone)
{
    public int[]? SportIds { get; init; }
}

public sealed record AccountReasonRequest(string? Reason);

public sealed record AccountOptionalReasonRequest(string? Reason = null);

public sealed record StaffTemporaryPasswordResponse(
    StaffDirectoryItemDto Staff,
    string TemporaryPassword);
