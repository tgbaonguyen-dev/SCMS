using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Sports;

namespace SCMS.Business.Services.Interfaces;

public interface ISportService
{
    Task<PagedResult<SportDto>> GetListAsync(
        string? search,
        string? status,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<SportDto> GetByIdAsync(int id, CancellationToken ct = default);

    Task<SportDto> CreateAsync(CreateSportRequest request, CancellationToken ct = default);

    Task<SportDto> UpdateAsync(int id, UpdateSportRequest request, CancellationToken ct = default);

    Task DeleteAsync(int id, CancellationToken ct = default);
}
