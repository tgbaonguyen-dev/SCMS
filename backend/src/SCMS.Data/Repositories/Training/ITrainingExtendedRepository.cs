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

    Task<(IReadOnlyList<ClassReview> Items, int TotalCount)> GetReviewsPagedAsync(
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

    Task<int> CountCoachAiRequestsSinceAsync(int coachId, DateTime sinceUtc, CancellationToken ct = default);

    Task<int> CountAllAiRequestsSinceAsync(DateTime sinceUtc, CancellationToken ct = default);

    Task<Class?> GetClassForAiAsync(int classId, CancellationToken ct = default);

    Task<(IReadOnlyList<AiRecommendation> Items, int TotalCount)> GetAiRecommendationsPagedAsync(
        int coachId,
        int? classId,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<AiRecommendation?> GetAiRecommendationByIdAsync(int id, CancellationToken ct = default);

    void AddMessage(CoachMessage message);

    void AddNotifications(IEnumerable<Notification> notifications);

    void AddReview(ClassReview review);

    void AddBodyMeasurement(BodyMeasurement measurement);

    void AddAiRecommendation(AiRecommendation recommendation);
}
