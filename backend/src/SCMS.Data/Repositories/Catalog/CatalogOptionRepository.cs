using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Catalog;

public interface ICatalogOptionRepository<T> where T : class, ICatalogOption
{
    Task<List<T>> ListAsync(CancellationToken ct);
    Task<T?> FindAsync(int id, CancellationToken ct);
    void Add(T option);
    void Remove(T option);
    void Log(AuditLog entry);
}

public sealed class CatalogOptionRepository<T>(AppDbContext db) : ICatalogOptionRepository<T>
    where T : class, ICatalogOption
{
    public Task<List<T>> ListAsync(CancellationToken ct) =>
        db.Set<T>().AsNoTracking().OrderBy(x => x.Name).ToListAsync(ct);

    public Task<T?> FindAsync(int id, CancellationToken ct) =>
        db.Set<T>().SingleOrDefaultAsync(x => x.Id == id, ct);

    public void Add(T option) => db.Set<T>().Add(option);
    public void Remove(T option) => db.Set<T>().Remove(option);
    public void Log(AuditLog entry) => db.AuditLogs.Add(entry);
}
