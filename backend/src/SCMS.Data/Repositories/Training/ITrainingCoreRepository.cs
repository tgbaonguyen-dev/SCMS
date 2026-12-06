using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Training;

public interface ITrainingCoreRepository
{
    // Read-only (AsNoTracking) session + roster + attendance, used by GET endpoints.
    Task<Session?> GetSessionWithRosterAndAttendanceAsync(int sessionId, CancellationToken ct = default);

    // Tracked session + roster + attendance, used when saving attendance.
    Task<Session?> GetSessionWithRosterAndAttendanceForUpdateAsync(int sessionId, CancellationToken ct = default);

    // Read-only (AsNoTracking) session + roster + attendance + results, used by GET endpoints.
    Task<Session?> GetSessionWithRosterAndResultsAsync(int sessionId, CancellationToken ct = default);

    // Tracked session + roster + attendance + results, used when saving results.
    Task<Session?> GetSessionWithRosterAndResultsForUpdateAsync(int sessionId, CancellationToken ct = default);

    Task<Class?> GetClassForTrainingAsync(int classId, CancellationToken ct = default);

    // Returns the main coach of a non-deleted class, or null when the class does not exist.
    Task<int?> GetClassCoachIdAsync(int classId, CancellationToken ct = default);

    Task<bool> IsMemberEnrolledAsync(int classId, int memberId, CancellationToken ct = default);

    Task<IReadOnlyList<int>> GetEnrolledMemberIdsAsync(int classId, CancellationToken ct = default);

    // True when the coach is assigned (as substitute) to any non-cancelled session of the class.
    Task<bool> IsSubstituteCoachOfClassAsync(int classId, int coachId, CancellationToken ct = default);

    Task<IReadOnlyList<TrainingPlan>> GetTrainingPlansAsync(
        int classId,
        int? memberId,
        bool restrictToMemberId,
        CancellationToken ct = default);

    // Read-only (AsNoTracking) plan with class and versions.
    Task<TrainingPlan?> GetTrainingPlanWithVersionsAsync(int id, CancellationToken ct = default);

    // Tracked plan with class and versions, used when adding a new version.
    Task<TrainingPlan?> GetTrainingPlanWithVersionsForUpdateAsync(int id, CancellationToken ct = default);

    Task<(IReadOnlyList<ProgressNote> Items, int TotalCount)> GetProgressNotesPagedAsync(
        int classId,
        int? memberId,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<ProgressNote?> GetProgressNoteForUpdateAsync(int id, CancellationToken ct = default);

    Task<Enrollment?> GetEnrolledMemberWithProfileAsync(int classId, int memberId, CancellationToken ct = default);

    Task<bool> IsSubstituteCoachBetweenAsync(
        int classId,
        int coachId,
        DateTime fromUtc,
        DateTime toUtcExclusive,
        CancellationToken ct = default);

    Task<string> GetSettingStringAsync(string key, string defaultValue, CancellationToken ct = default);

    void AddAttendance(Attendance attendance);

    void AddSessionResult(SessionResult result);

    void AddTrainingPlan(TrainingPlan plan);

    void AddTrainingPlanVersion(TrainingPlanVersion version);

    void AddProgressNote(ProgressNote note);

    void AddNotifications(IEnumerable<Notification> notifications);

    void AddAuditLog(AuditLog entry);
}
