using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Rooms;

using SCMS.Business.Services.Interfaces;
namespace SCMS.Api.Controllers.Catalog;

[ApiController]
[Route("api/rooms")]
public class RoomsController : ControllerBase
{
    private readonly IRoomService _roomService;

    public RoomsController(IRoomService roomService)
    {
        _roomService = roomService;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<RoomListItemDto>>> GetList(
        [FromQuery] string? search,
        [FromQuery] int? sportId,
        [FromQuery] string? status,
        [FromQuery] int? minCapacity,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<RoomListItemDto> result = await _roomService.GetListAsync(
            search, sportId, status, minCapacity, page, pageSize, ct);
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<RoomDetailDto>> GetById(int id, CancellationToken ct)
    {
        RoomDetailDto room = await _roomService.GetByIdAsync(id, ct);
        return Ok(room);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPost]
    public async Task<ActionResult<RoomDetailDto>> Create([FromBody] CreateRoomRequest request, CancellationToken ct)
    {
        RoomDetailDto created = await _roomService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPut("{id:int}")]
    public async Task<ActionResult<RoomDetailDto>> Update(int id, [FromBody] UpdateRoomRequest request, CancellationToken ct)
    {
        RoomDetailDto updated = await _roomService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    // TODO: enforce MANAGER role once Identity/RBAC middleware is merged.
    [HttpPut("{id:int}/equipment")]
    public async Task<ActionResult<IReadOnlyList<RoomEquipmentItemDto>>> SyncEquipment(
        int id,
        [FromBody] SyncRoomEquipmentRequest request,
        CancellationToken ct)
    {
        IReadOnlyList<RoomEquipmentItemDto> updated = await _roomService.SyncEquipmentAsync(id, request, ct);
        return Ok(updated);
    }
}
