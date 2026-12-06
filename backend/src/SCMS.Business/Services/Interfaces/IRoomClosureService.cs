using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Closures;

namespace SCMS.Business.Services.Interfaces;

public interface IRoomClosureService
{
    Task<PagedResult<RoomClosureDto>> GetListAsync(
        int? roomId,
        DateOnly? fromDate,
        DateOnly? toDate,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<ClosureConflictPreviewDto> PreviewConflictsAsync(
        PreviewRoomClosureConflictsRequest request,
        CancellationToken ct = default);

    Task<RoomClosureDto> CreateAsync(CreateRoomClosureRequest request, CancellationToken ct = default);

    Task<RoomClosureDto> UpdateAsync(int id, UpdateRoomClosureRequest request, CancellationToken ct = default);

    Task<ClosureConflictPreviewDto> GetAffectedSessionsAsync(int id, CancellationToken ct = default);

    Task CancelAsync(int id, CancellationToken ct = default);
}
