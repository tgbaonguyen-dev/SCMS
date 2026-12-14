namespace SCMS.Data.Common;

/// <summary>
/// Saves every change tracked in the current request in one transaction.
/// Repositories only add, update or remove entities; services call
/// <see cref="SaveChangesAsync"/> once at the end of each use case.
/// </summary>
public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);

    /// <summary>
    /// Runs an action inside a database transaction (when backed by a real relational DB)
    /// and commits once the action completes without throwing.
    /// Default implementation runs the action directly so lightweight unit-test fakes keep working.
    /// </summary>
    Task ExecuteInTransactionAsync(
        Func<CancellationToken, Task> action,
        CancellationToken cancellationToken = default)
        => action(cancellationToken);

    /// <summary>
    /// Acquires a PostgreSQL transaction-scoped advisory lock (pg_advisory_xact_lock)
    /// when running inside a real PostgreSQL transaction; no-op in fake unit tests.
    /// </summary>
    Task AcquireAdvisoryLockAsync(
        string lockKey,
        CancellationToken cancellationToken = default)
        => Task.CompletedTask;

    /// <summary>
    /// Clears tracked entities so subsequent queries read fresh committed rows after acquiring locks.
    /// </summary>
    void ClearTracking() { }
}
