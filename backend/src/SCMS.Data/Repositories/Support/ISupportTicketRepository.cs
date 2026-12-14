using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Support;

public interface ISupportTicketRepository
{
    Task<(IReadOnlyList<SupportTicket> Items, int TotalCount)> GetPagedAsync(
        string? status,
        string? category,
        int? ownerId,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<SupportTicket?> GetByIdDetailAsync(int id, CancellationToken ct = default);

    Task<SupportTicket?> GetByIdForUpdateAsync(int id, CancellationToken ct = default);

    Task<bool> UserExistsAsync(int userId, CancellationToken ct = default);

    Task<SupportTicketReply?> GetReplyDetailAsync(int replyId, CancellationToken ct = default);

    Task<IReadOnlyList<(int UserId, string RoleCode)>> GetActiveTicketHandlersAsync(CancellationToken ct = default)
        => Task.FromResult<IReadOnlyList<(int UserId, string RoleCode)>>([]);

    void Add(SupportTicket ticket);

    void AddReply(SupportTicketReply reply);

    void AddNotification(Notification notification);
}
