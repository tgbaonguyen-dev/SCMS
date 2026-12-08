using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Catalog.Equipments;
using SCMS.Business.Services.Interfaces;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Catalog;

[ApiController]
[Authorize]
[Route("api/equipment")]
public class EquipmentController : ControllerBase
{
    private readonly IEquipmentService _equipmentService;

    public EquipmentController(IEquipmentService equipmentService)
    {
        _equipmentService = equipmentService;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResult<EquipmentDto>>> GetList(
        [FromQuery] string? search,
        [FromQuery] string? category,
        [FromQuery] int? page,
        [FromQuery] int? pageSize,
        CancellationToken ct)
    {
        PagedResult<EquipmentDto> result = await _equipmentService.GetListAsync(search, category, page, pageSize, ct);
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<EquipmentDto>> GetById(int id, CancellationToken ct)
    {
        EquipmentDto equipment = await _equipmentService.GetByIdAsync(id, ct);
        return Ok(equipment);
    }

    [HttpPost]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<EquipmentDto>> Create([FromBody] CreateEquipmentRequest request, CancellationToken ct)
    {
        EquipmentDto created = await _equipmentService.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<EquipmentDto>> Update(int id, [FromBody] UpdateEquipmentRequest request, CancellationToken ct)
    {
        EquipmentDto updated = await _equipmentService.UpdateAsync(id, request, ct);
        return Ok(updated);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await _equipmentService.DeleteAsync(id, ct);
        return NoContent();
    }
}
