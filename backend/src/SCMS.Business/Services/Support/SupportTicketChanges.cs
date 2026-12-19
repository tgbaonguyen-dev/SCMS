using Microsoft.Extensions.Caching.Memory;

namespace SCMS.Business.Services.Support;

/// <summary>Process-local invalidation signals. Never send ticket contents or identifiers to subscribers.</summary>
public sealed class SupportTicketChanges : IDisposable
{
    private sealed class Revision
    {
        public Guid Id { get; } = Guid.NewGuid();
        public TaskCompletionSource<Guid> Next { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
    }

    private readonly MemoryCache _revisions = new(new MemoryCacheOptions());
    private readonly Lock _gate = new();

    public async Task<Guid> WaitAsync(int? ownerId, Guid? since, CancellationToken ct)
    {
        Revision current;
        lock (_gate)
        {
            current = _revisions.GetOrCreate(ownerId ?? 0, entry =>
            {
                entry.SlidingExpiration = TimeSpan.FromMinutes(2);
                return new Revision();
            })!;
        }

        if (current.Id != since)
        {
            return current.Id;
        }

        try
        {
            return await current.Next.Task.WaitAsync(TimeSpan.FromSeconds(20), ct);
        }
        catch (TimeoutException)
        {
            return current.Id;
        }
    }

    public void Publish(int ownerId)
    {
        lock (_gate)
        {
            Advance(ownerId);
            Advance(0); // Shared queue for authorized handlers.
        }
    }

    private void Advance(int key)
    {
        if (_revisions.TryGetValue<Revision>(key, out var previous) && previous != null)
        {
            var next = new Revision();
            _revisions.Set(key, next, new MemoryCacheEntryOptions { SlidingExpiration = TimeSpan.FromMinutes(2) });
            previous.Next.TrySetResult(next.Id);
        }
    }

    public void Dispose() => _revisions.Dispose();
}
