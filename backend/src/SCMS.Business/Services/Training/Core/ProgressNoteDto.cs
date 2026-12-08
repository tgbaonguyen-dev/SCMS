using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Training.Core;

public class ProgressNoteDto
{
    public int Id { get; init; }
    public int ClassId { get; init; }
    public int MemberId { get; init; }
    public string MemberName { get; init; } = string.Empty;
    public int CoachId { get; init; }
    public string CoachName { get; init; } = string.Empty;
    public string Content { get; init; } = string.Empty;
    public DateTime CreatedAt { get; init; }
    public DateTime? UpdatedAt { get; init; }

    public static ProgressNoteDto From(ProgressNote n)
    {
        return new ProgressNoteDto
        {
            Id = n.Id,
            ClassId = n.ClassId,
            MemberId = n.MemberId,
            MemberName = n.Member?.FullName ?? string.Empty,
            CoachId = n.CoachId,
            CoachName = n.Coach?.FullName ?? string.Empty,
            Content = n.Content,
            CreatedAt = n.CreatedAt,
            UpdatedAt = n.UpdatedAt
        };
    }
}
