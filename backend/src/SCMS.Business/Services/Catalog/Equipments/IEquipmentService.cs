using SCMS.Business.Common.Pagination;

namespace SCMS.Business.Services.Catalog.Equipments;

public interface IEquipmentService
{
    Task<PagedResult<EquipmentDto>> GetListAsync(
        string? search,
        string? category,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<EquipmentDto> GetByIdAsync(int id, CancellationToken ct = default);

    Task<EquipmentDto> CreateAsync(CreateEquipmentRequest request, CancellationToken ct = default);

    Task<EquipmentDto> UpdateAsync(int id, UpdateEquipmentRequest request, CancellationToken ct = default);
}
