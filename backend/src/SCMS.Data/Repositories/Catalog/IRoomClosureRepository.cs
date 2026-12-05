using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Catalog;

public interface IRoomClosureRepository
{
    Task<(IReadOnlyList<(RoomClosure Closure, string RoomName)> Items, int TotalCount)> GetPagedAsync(
        int? roomId,
        DateTime? fromUtc,
        DateTime? toUtc,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<RoomClosure?> GetByIdAsync(int id, CancellationToken ct = default);

    Task<IReadOnlyList<RoomClosure>> GetActiveOverlappingAsync(
        int roomId,
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken ct = default);

    Task<List<Session>> GetAffectedScheduledSessionsAsync(
        int roomId,
        DateTime startsAtUtc,
        DateTime endsAtUtc,
        CancellationToken ct = default);

    Task<bool> HasSessionConflictAsync(
        int roomId,
        int coachId,
        DateTime startsAtUtc,
        DateTime endsAtUtc,
        int? excludeSessionId = null,
        CancellationToken ct = default);

    void Add(RoomClosure closure);

    void AddNotifications(IEnumerable<Notification> notifications);

    void AddAuditLog(AuditLog log);
}
