using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Scheduling;

public interface IClassRepository
{
    Task<(IReadOnlyList<Class> Items, int TotalCount)> GetPagedAsync(
        int? sportId,
        int? courseId,
        int? coachId,
        string? status,
        string? search,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<Class?> GetByIdDetailAsync(int id, CancellationToken ct = default);

    Task<Class?> GetByIdForUpdateAsync(int id, CancellationToken ct = default);

    Task<IReadOnlyList<Room>> GetEligibleRoomsAsync(int sportId, short minCapacity, CancellationToken ct = default);

    Task<List<int>> GetSharedClassIdsAsync(int classId, CancellationToken ct);

    Task<string?> FindScheduleConflictAsync(int classId, DateTime start, DateTime end, int excludeId, CancellationToken ct);

    Task<User?> GetActiveCoachAsync(int coachId, CancellationToken ct = default);

    Task<IReadOnlyList<Session>> GetOccupiedSessionsInRangeAsync(
        int? roomId,
        int? coachId,
        DateTime fromUtc,
        DateTime toUtc,
        int? excludeClassId = null,
        CancellationToken ct = default);

    Task<int> GetSettingIntAsync(string key, int defaultValue, CancellationToken ct = default);

    Task<string?> GetSettingStringAsync(string key, CancellationToken ct = default) => Task.FromResult<string?>(null);

    void Add(Class cls);

    void AddNotifications(IEnumerable<Notification> notifications);

    void AddAuditLog(AuditLog log);
}
