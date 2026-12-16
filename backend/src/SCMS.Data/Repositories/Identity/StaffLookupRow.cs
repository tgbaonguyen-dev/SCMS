namespace SCMS.Data.Repositories.Identity;

public sealed record StaffLookupRow(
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
    int ActiveClassCount,
    DateTime CreatedAt);

public sealed record UpcomingCoachSessionRow(
    int SessionId,
    int ClassId,
    string ClassName,
    DateTime StartsAt,
    DateTime EndsAt);
