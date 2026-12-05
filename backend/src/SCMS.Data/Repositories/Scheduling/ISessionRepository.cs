using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Scheduling;

public interface ISessionRepository
{
    Task<IReadOnlyList<Session>> GetCalendarAsync(
        DateTime? fromUtc,
        DateTime? toUtc,
        int? roomId,
        int? coachId,
        int? classId,
        CancellationToken ct = default);

    Task<Session?> GetByIdForUpdateAsync(int id, CancellationToken ct = default);

    Task<Session?> GetByIdDetailAsync(int id, CancellationToken ct = default);

    void AddNotifications(IEnumerable<Notification> notifications);

    void AddAuditLog(AuditLog log);
}
