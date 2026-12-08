using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Support;

public class SupportTicketReplyDto
{
    public int Id { get; init; }
    public int TicketId { get; init; }
    public int AuthorId { get; init; }
    public string AuthorName { get; init; } = string.Empty;
    public string Content { get; init; } = string.Empty;
    public string? StatusAfter { get; init; }
    public DateTime CreatedAt { get; init; }

    public static SupportTicketReplyDto From(SupportTicketReply r)
    {
        return new SupportTicketReplyDto
        {
            Id = r.Id,
            TicketId = r.TicketId,
            AuthorId = r.AuthorId,
            AuthorName = r.Author?.FullName ?? string.Empty,
            Content = r.Content,
            StatusAfter = r.StatusAfter,
            CreatedAt = r.CreatedAt
        };
    }
}
