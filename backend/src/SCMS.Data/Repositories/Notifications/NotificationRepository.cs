using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Notifications;

public class NotificationRepository : INotificationRepository
{
    private readonly AppDbContext _db;

    public NotificationRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<Notification> Items, int TotalCount, int UnreadCount)> GetPagedForUserAsync(
        int userId,
        bool unreadOnly,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<Notification> baseQuery = _db.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == userId);

        int unreadCount = await baseQuery.CountAsync(n => n.ReadAt == null, ct);

        IQueryable<Notification> filtered = unreadOnly
            ? baseQuery.Where(n => n.ReadAt == null)
            : baseQuery;

        int totalCount = await filtered.CountAsync(ct);

        List<Notification> items = await filtered
            .OrderByDescending(n => n.CreatedAt)
            .ThenByDescending(n => n.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount, unreadCount);
    }

    public Task<NotificationEmailRow?> GetEmailAsync(long id, CancellationToken ct) =>
        _db.Notifications.AsNoTracking().Where(n => n.Id == id)
            .Select(n => new NotificationEmailRow(n.User.Email, n.Title, n.Content)).SingleOrDefaultAsync(ct);

    public Task<Notification?> GetByIdForUserAsync(long id, int userId, CancellationToken ct = default)
    {
        return _db.Notifications.FirstOrDefaultAsync(n => n.Id == id && n.UserId == userId, ct);
    }

    public Task<List<Notification>> GetUnreadForUserAsync(int userId, CancellationToken ct = default)
    {
        return _db.Notifications
            .Where(n => n.UserId == userId && n.ReadAt == null)
            .ToListAsync(ct);
    }
}
