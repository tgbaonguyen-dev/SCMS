using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Support;

public class SupportTicketRepository : ISupportTicketRepository
{
    private readonly AppDbContext _db;

    public SupportTicketRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<SupportTicket> Items, int TotalCount)> GetPagedAsync(
        string? status,
        string? category,
        int? ownerId,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<SupportTicket> query = _db.SupportTickets.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(status))
        {
            string normStatus = status.Trim().ToUpperInvariant();
            query = query.Where(t => t.Status == normStatus);
        }

        if (!string.IsNullOrWhiteSpace(category))
        {
            string normCat = category.Trim().ToUpperInvariant();
            query = query.Where(t => t.Category == normCat);
        }

        if (ownerId.HasValue)
        {
            int targetOwner = ownerId.Value;
            query = query.Where(t => t.OwnerId == targetOwner);
        }

        int totalCount = await query.CountAsync(ct);

        List<SupportTicket> items = await query
            .Include(t => t.Owner)
            .Include(t => t.Room)
            .Include(t => t.Equipment)
            .OrderByDescending(t => t.CreatedAt)
            .ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<SupportTicket?> GetByIdDetailAsync(int id, CancellationToken ct = default)
    {
        return _db.SupportTickets
            .AsNoTracking()
            .Include(t => t.Owner)
            .Include(t => t.Room)
            .Include(t => t.Equipment)
            .Include(t => t.Images)
            .Include(t => t.SupportTicketReplies).ThenInclude(r => r.Author)
            .AsSplitQuery()
            .FirstOrDefaultAsync(t => t.Id == id, ct);
    }

    public Task<SupportTicket?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.SupportTickets
            .Include(t => t.Owner)
                .ThenInclude(u => u.Role)
            .Include(t => t.Images)
            .Include(t => t.SupportTicketReplies)
            .FirstOrDefaultAsync(t => t.Id == id, ct);
    }

    public Task<bool> UserExistsAsync(int userId, CancellationToken ct = default)
    {
        return _db.Users.AsNoTracking().AnyAsync(u => u.Id == userId, ct);
    }

    public Task<SupportTicketReply?> GetReplyDetailAsync(int replyId, CancellationToken ct = default)
    {
        return _db.SupportTicketReplies
            .AsNoTracking()
            .Include(r => r.Author)
            .FirstOrDefaultAsync(r => r.Id == replyId, ct);
    }

    public async Task<IReadOnlyList<(int UserId, string RoleCode)>> GetActiveTicketHandlersAsync(
        CancellationToken ct = default)
    {
        var rows = await _db.Users
            .AsNoTracking()
            .Where(u =>
                u.Status == SCMS.Domain.Enums.ActiveStatuses.Active &&
                (u.Role.Code == RoleCodes.Manager || u.Role.Code == RoleCodes.Receptionist))
            .Select(u => new { u.Id, RoleCode = u.Role.Code })
            .ToListAsync(ct);

        return rows.Select(r => (r.Id, r.RoleCode)).ToList();
    }

    public void Add(SupportTicket ticket)
    {
        _db.SupportTickets.Add(ticket);
    }

    public void AddReply(SupportTicketReply reply)
    {
        _db.SupportTicketReplies.Add(reply);
    }

    public void AddNotification(Notification notification)
    {
        _db.Notifications.Add(notification);
    }
}
