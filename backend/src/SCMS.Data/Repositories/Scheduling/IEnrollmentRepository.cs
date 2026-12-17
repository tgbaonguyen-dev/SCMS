using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Scheduling;

public interface IEnrollmentRepository
{
    Task<Class?> GetClassForEnrollmentAsync(int classId, CancellationToken ct = default);

    Task<User?> GetActiveMemberAsync(int memberId, CancellationToken ct = default);

    Task<IReadOnlyList<Enrollment>> GetMemberActiveEnrollmentsWithSessionsAsync(
        int memberId,
        CancellationToken ct = default);

    Task<Enrollment?> GetByIdForUpdateAsync(int id, CancellationToken ct = default);

    Task<bool> OrderCodeExistsAsync(string orderCode, CancellationToken ct = default);

    Task<IReadOnlyList<Class>> GetUnreviewedClassesAsync(int memberId, CancellationToken ct);
    Task<IReadOnlyList<Session>> GetMemberSessionsAsync(
        int memberId,
        DateTime? fromUtc,
        DateTime? toUtc,
        CancellationToken ct = default);

    Task<IReadOnlyList<Order>> GetMemberPendingOrdersAsync(int memberId, CancellationToken ct = default);

    Task<SCMS.Domain.Entities.Membership?> GetMemberActiveMembershipAsync(int memberId, CancellationToken ct = default);

    Task<IReadOnlyList<Enrollment>> GetMemberAwaitingChoiceEnrollmentsAsync(int memberId, CancellationToken ct = default);

    Task<IReadOnlyList<Session>> GetCoachSessionsAsync(
        int coachId,
        DateTime? fromUtc,
        DateTime? toUtc,
        CancellationToken ct = default);

    /// <summary>
    /// Returns, per class id, the start time (UTC) of its first session that is not cancelled (UC28 cancel rule).
    /// </summary>
    Task<IReadOnlyDictionary<int, DateTime>> GetFirstActiveSessionStartsAsync(
        IReadOnlyCollection<int> classIds,
        CancellationToken ct = default);

    /// <summary>
    /// Returns true if the enrollment (or any predecessor in its transfer chain) has a recognized paid/resolved order.
    /// </summary>
    Task<bool> HasRecognizedPaymentInChainAsync(int enrollmentId, CancellationToken ct = default);

    /// <summary>
    /// Returns the recognized paid amount for the enrollment (or its transfer chain, capped by target class price when transferred).
    /// </summary>
    Task<long> GetRecognizedPaidAmountAsync(int enrollmentId, CancellationToken ct = default);

    void Add(Enrollment enrollment);

    void AddOrder(Order order);

    void AddNotification(Notification notification);

    void AddAuditLog(AuditLog log);
}
