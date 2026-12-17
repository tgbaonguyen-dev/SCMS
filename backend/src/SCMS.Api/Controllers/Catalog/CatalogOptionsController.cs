using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Services.Catalog;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Catalog;

[ApiController]
[Authorize(Roles = RoleCodes.Manager)]
public abstract class CatalogOptionsController<T>(CatalogOptionService<T> service) : ControllerBase
    where T : class, ICatalogOption, new()
{
    [HttpGet]
    public async Task<ActionResult<List<CatalogOptionDto>>> List(CancellationToken ct) =>
        Ok(await service.ListAsync(ct));

    [HttpPost]
    public async Task<ActionResult<CatalogOptionDto>> Create(CatalogOptionRequest request, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await service.CreateAsync(request, ct));

    [HttpPut("{id:int}")]
    public async Task<ActionResult<CatalogOptionDto>> Rename(int id, CatalogOptionRequest request, CancellationToken ct) =>
        Ok(await service.RenameAsync(id, request, ct));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await service.DeleteAsync(id, ct);
        return NoContent();
    }
}

[Route("api/room-types")]
public sealed class RoomTypesController(CatalogOptionService<RoomType> service)
    : CatalogOptionsController<RoomType>(service);

[Route("api/equipment-units")]
public sealed class EquipmentUnitsController(CatalogOptionService<EquipmentUnit> service)
    : CatalogOptionsController<EquipmentUnit>(service);
