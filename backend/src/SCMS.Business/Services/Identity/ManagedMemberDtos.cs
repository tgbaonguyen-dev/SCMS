namespace SCMS.Business.Services.Identity;

public sealed record ManagedMemberActiveClassDto(int Id, string Name, int EnrollmentId, DateTime? FirstStart, DateTime? RefundDeadline);

public sealed record ManagedMemberDetailDto(
    int Id,
    string MemberCode,
    string Email,
    string FullName,
    string? Phone,
    string Status,
    string? LockReason,
    DateOnly DateOfBirth,
    string Gender,
    string? AvatarUrl,
    string? TrainingGoal,
    string? InjuryNotes,
    IReadOnlyList<bool?>? HealthDeclaration,
    bool HasHealthFlag,
    string? HealthNote,
    DateTime? HealthDeclaredAt,
    string? EmergencyContactName,
    string? EmergencyContactPhone,
    bool AiConsent,
    string MembershipStatus,
    DateOnly? MembershipEndDate,
    int ActiveClassCount,
    IReadOnlyList<ManagedMemberActiveClassDto> ActiveClasses,
    int MaxPurchaseDays,
    bool CheckInEligible,
    int? CurrentMembershipId = null);

public sealed record UpdateManagedMemberRequest(
    string? FullName,
    DateOnly? DateOfBirth,
    string? Gender,
    string? Phone,
    string? AvatarUrl = null,
    string? TrainingGoal = null,
    string? InjuryNotes = null,
    string? EmergencyContactName = null,
    string? EmergencyContactPhone = null)
    : MemberProfileRequest(FullName, DateOfBirth, Gender, Phone);
