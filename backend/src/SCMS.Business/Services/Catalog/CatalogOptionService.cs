using System.Globalization;
using System.Text.Json;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog;

public sealed record CatalogOptionDto(int Id, string Name);
public sealed record CatalogOptionRequest(string Name);

public sealed class CatalogOptionService<T>(
    ICatalogOptionRepository<T> options, IUnitOfWork work, ICurrentUserAccessor user)
    where T : class, ICatalogOption, new()
{
    public async Task<List<CatalogOptionDto>> ListAsync(CancellationToken ct)
    {
        var rows = await options.ListAsync(ct);
        return rows.Select(row => new CatalogOptionDto(row.Id, row.Name)).ToList();
    }

    public async Task<CatalogOptionDto> CreateAsync(CatalogOptionRequest request, CancellationToken ct)
    {
        var option = new T { Name = ValidateName(request.Name) };
        options.Add(option);
        Log("CREATED", null, null, option.Name);
        await work.SaveChangesAsync(ct);
        return new CatalogOptionDto(option.Id, option.Name);
    }

    public async Task<CatalogOptionDto> RenameAsync(int id, CatalogOptionRequest request, CancellationToken ct)
    {
        var option = await FindAsync(id, ct);
        string name = ValidateName(request.Name);
        Log("UPDATED", id, option.Name, name);
        option.Name = name;
        await work.SaveChangesAsync(ct);
        return new CatalogOptionDto(id, name);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var option = await FindAsync(id, ct);
        options.Remove(option);
        Log("DELETED", id, option.Name, null);
        await work.SaveChangesAsync(ct);
    }

    private async Task<T> FindAsync(int id, CancellationToken ct) =>
        await options.FindAsync(id, ct) ?? throw new NotFoundException("Mục này đã bị xóa. Vui lòng tải lại danh mục.");

    private static string ValidateName(string name)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > T.MaxLength)
        {
            throw new BusinessException($"Vui lòng nhập tên từ 1 đến {T.MaxLength} ký tự.");
        }
        return name.Trim();
    }

    private void Log(string action, int? id, string? before, string? after)
    {
        options.Log(new AuditLog
        {
            ActorId = user.UserId,
            EntityType = T.EntityType,
            EntityId = id?.ToString(CultureInfo.InvariantCulture),
            EntityCode = Common.AuditCodeHelper.Trim50(after ?? before),
            Action = $"{T.EntityType}_{action}",
            OldValues = before == null ? null : JsonSerializer.Serialize(new { name = before }),
            NewValues = after == null ? null : JsonSerializer.Serialize(new { name = after }),
            CreatedAt = DateTime.UtcNow
        });
    }
}
