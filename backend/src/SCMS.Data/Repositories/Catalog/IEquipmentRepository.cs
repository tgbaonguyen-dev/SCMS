using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Catalog;

public interface IEquipmentRepository
{
    Task<(IReadOnlyList<Equipment> Items, int TotalCount)> GetPagedAsync(
        string? search,
        string? category,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<Equipment?> GetByIdAsync(int id, CancellationToken ct = default);

    Task<Equipment?> GetByIdReadOnlyAsync(int id, CancellationToken ct = default);

    Task<HashSet<int>> GetExistingIdsAsync(IReadOnlyCollection<int> ids, CancellationToken ct = default);

    Task<bool> ExistsByNameAsync(string name, int? excludeId = null, CancellationToken ct = default);

    Task<bool> IsAssignedToAnyRoomAsync(int id, CancellationToken ct = default);

    Task<bool> HasSupportTicketsAsync(int id, CancellationToken ct = default);

    void Add(Equipment equipment);

    void AddAuditLog(AuditLog log);
}
