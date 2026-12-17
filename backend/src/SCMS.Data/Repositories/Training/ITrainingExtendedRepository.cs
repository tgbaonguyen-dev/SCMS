using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Training;

public interface ITrainingExtendedRepository
{
    Task<(IReadOnlyList<CoachMessage> Items, int TotalCount)> GetMessagesPagedAsync(
        int classId,
        int? restrictToMemberId,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<CoachMessage?> GetMessageDetailAsync(int id, CancellationToken ct = default);

    Task<CoachMessageRecipient?> GetMessageRecipientAsync(int messageId, int memberId, CancellationToken ct = default);

    Task<IReadOnlyList<Attendance>> GetMemberClassAttendancesAsync(int classId, int memberId, CancellationToken ct = default);

    Task<IReadOnlyList<SessionResult>> GetMemberClassResultsAsync(int classId, int memberId, CancellationToken ct = default);

    Task<Class?> GetClassForReviewAsync(int classId, CancellationToken ct = default);

    Task<bool> HasMemberReviewedClassAsync(int classId, int memberId, CancellationToken ct = default);

    Task<ClassReview?> GetMemberClassReviewAsync(int classId, int memberId, CancellationToken ct = default);

    Task<(IReadOnlyList<ClassReview> Items, int TotalCount, double? AverageClassRating, double? AverageCoachRating)> GetReviewsPagedAsync(
        int? classId,
        int? coachId,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<IReadOnlyList<ClassReview>> GetCoachReviewsAsync(int coachId, int? classId, CancellationToken ct = default);

    Task<IReadOnlyList<BodyMeasurement>> GetBodyMeasurementsAsync(
        int memberId,
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken ct = default);

    Task<BodyMeasurement?> GetBodyMeasurementForUpdateAsync(int id, CancellationToken ct = default);

    // Latest measurement of a member (used as anonymized AI context when the member gave aiConsent).
    Task<BodyMeasurement?> GetLatestBodyMeasurementAsync(int memberId, CancellationToken ct = default);

    // UC50: true when the member has an ENROLLED enrollment in a class the coach leads,
    // or in a class where the coach substitutes a non-cancelled session inside [fromUtc, toUtcExclusive).
    Task<bool> IsMemberInCoachScopeAsync(
        int coachId,
        int memberId,
        DateTime fromUtc,
        DateTime toUtcExclusive,
        CancellationToken ct = default);

    // Last sessions of a class that already took place (not cancelled, ended before nowUtc), newest first,
    // with attendance and results loaded. Used for the anonymized class summary sent to AI.
    Task<IReadOnlyList<Session>> GetRecentHeldSessionsAsync(
        int classId,
        DateTime nowUtc,
        int take,
        CancellationToken ct = default);

    Task<int> CountCoachAiRequestsSinceAsync(int coachId, DateTime sinceUtc, CancellationToken ct = default);

    Task<int> CountAllAiRequestsSinceAsync(DateTime sinceUtc, CancellationToken ct = default);

    Task<Class?> GetClassForAiAsync(int classId, CancellationToken ct = default);

    Task<(IReadOnlyList<AiRecommendation> Items, int TotalCount)> GetAiRecommendationsPagedAsync(
        int? coachId,
        int? classId,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<AiRecommendation?> GetAiRecommendationByIdAsync(int id, CancellationToken ct = default);

    Task<AiRecommendation?> GetAiRecommendationForUpdateAsync(int id, CancellationToken ct = default);

    Task<bool> MemberExistsAsync(int memberId, CancellationToken ct = default);

    Task<ClassReview?> GetReviewDetailAsync(int reviewId, CancellationToken ct = default);

    Task<TrainingPlan?> GetTrainingPlanByIdAsync(int planId, CancellationToken ct = default);

    void AddMessage(CoachMessage message);

    void AddNotifications(IEnumerable<Notification> notifications);

    void AddReview(ClassReview review);

    void AddBodyMeasurement(BodyMeasurement measurement);

    void AddAiRecommendation(AiRecommendation recommendation);
}
