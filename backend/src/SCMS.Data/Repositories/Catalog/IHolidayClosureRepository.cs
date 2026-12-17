using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Catalog;

public interface IHolidayClosureRepository
{
    Task<bool> HasStartedSessionAsync(DateTime dayStart, DateTime now, CancellationToken ct);

    Task<IReadOnlyList<HolidayClosure>> GetByYearAsync(int? year, CancellationToken ct = default);

    Task<IReadOnlyList<HolidayClosure>> GetFromDateAsync(DateOnly fromDate, CancellationToken ct = default);

    Task<HolidayClosure?> GetByIdAsync(int id, CancellationToken ct = default);

    Task<bool> HasOverlapAsync(DateOnly startDate, DateOnly endDate, int? excludeId = null, CancellationToken ct = default);

    Task<List<Session>> GetAffectedScheduledSessionsAsync(
        DateTime startsAtUtc,
        DateTime endsAtUtc,
        CancellationToken ct = default);

    Task<Session?> GetSessionForPushAsync(int sessionId, CancellationToken ct = default);

    void Add(HolidayClosure closure);

    void AddNotifications(IEnumerable<Notification> notifications);

    void AddAuditLog(AuditLog log);
}
