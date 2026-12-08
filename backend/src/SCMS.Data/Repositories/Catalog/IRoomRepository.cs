using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Catalog;

public interface IRoomRepository
{
    Task<(IReadOnlyList<Room> Items, int TotalCount)> GetPagedAsync(
        string? search,
        int? sportId,
        string? status,
        int? minCapacity,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<Room?> GetByIdDetailAsync(int id, CancellationToken ct = default);

    Task<Room?> GetByIdWithSportsAsync(int id, CancellationToken ct = default);

    Task<Room?> GetByIdWithEquipmentsAsync(int id, CancellationToken ct = default);

    Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default);

    /// <summary>
    /// BR-14: returns names of active/upcoming classes whose capacity or active enrollment count
    /// exceeds the proposed lower room capacity.
    /// </summary>
    Task<IReadOnlyList<string>> GetCapacityConflictClassNamesAsync(
        int roomId,
        short newCapacity,
        CancellationToken ct = default);

    /// <summary>
    /// BR-15: returns names of active/upcoming classes whose sport is being removed from this room.
    /// </summary>
    Task<IReadOnlyList<string>> GetRemovedSportConflictClassNamesAsync(
        int roomId,
        IReadOnlyCollection<int> removedSportIds,
        CancellationToken ct = default);

    /// <summary>
    /// Returns names of active OPEN/ONGOING classes or classes with upcoming SCHEDULED sessions in this room.
    /// </summary>
    Task<IReadOnlyList<string>> GetActiveClassNamesInRoomAsync(int roomId, CancellationToken ct = default)
        => Task.FromResult<IReadOnlyList<string>>([]);

    void Add(Room room);

    void AddAuditLog(AuditLog log);
}
