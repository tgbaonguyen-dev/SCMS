namespace SCMS.Data.Repositories.Identity;

public sealed record MemberActiveClassRow(int Id, string Name, int EnrollmentId, DateTime? FirstStart, bool PaidClass);

public sealed record MemberDetailRow(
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
    string? InjuryNote,
    string? HealthAnswers,
    bool HasHealthFlag,
    string? HealthNote,
    DateTime? HealthDeclaredAt,
    string? EmergencyContactName,
    string? EmergencyContactPhone,
    bool AiConsent,
    string MembershipStatus,
    DateOnly? MembershipEndDate,
    List<MemberActiveClassRow> ActiveClasses,
    bool HasActiveMembership,
    int? CurrentMembershipId = null);
