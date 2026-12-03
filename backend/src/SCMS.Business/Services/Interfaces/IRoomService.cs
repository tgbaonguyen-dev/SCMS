using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Rooms;

namespace SCMS.Business.Services.Interfaces;

public interface IRoomService
{
    Task<PagedResult<RoomListItemDto>> GetListAsync(
        string? search,
        int? sportId,
        string? status,
        int? minCapacity,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<RoomDetailDto> GetByIdAsync(int id, CancellationToken ct = default);

    Task<RoomDetailDto> CreateAsync(CreateRoomRequest request, CancellationToken ct = default);

    Task<RoomDetailDto> UpdateAsync(int id, UpdateRoomRequest request, CancellationToken ct = default);

    Task<IReadOnlyList<RoomEquipmentItemDto>> SyncEquipmentAsync(
        int roomId,
        SyncRoomEquipmentRequest request,
        CancellationToken ct = default);
}
