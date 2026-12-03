using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Training;

public interface ITrainingCoreRepository
{
    Task<Session?> GetSessionWithRosterAndAttendanceAsync(int sessionId, CancellationToken ct = default);

    Task<Session?> GetSessionWithRosterAndResultsAsync(int sessionId, CancellationToken ct = default);

    Task<Class?> GetClassForTrainingAsync(int classId, CancellationToken ct = default);

    Task<IReadOnlyList<TrainingPlan>> GetTrainingPlansAsync(
        int classId,
        int? memberId,
        bool restrictToMemberId,
        CancellationToken ct = default);

    Task<TrainingPlan?> GetTrainingPlanWithVersionsAsync(int id, CancellationToken ct = default);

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

    void AddAttendance(Attendance attendance);

    void AddSessionResult(SessionResult result);

    void AddTrainingPlan(TrainingPlan plan);

    void AddTrainingPlanVersion(TrainingPlanVersion version);

    void AddProgressNote(ProgressNote note);
}
