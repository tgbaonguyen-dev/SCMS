namespace SCMS.Data.Common;

/// <summary>
/// Saves every change tracked in the current request in one transaction.
/// Repositories only add, update or remove entities; services call
/// <see cref="SaveChangesAsync"/> once at the end of each use case.
/// </summary>
public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
