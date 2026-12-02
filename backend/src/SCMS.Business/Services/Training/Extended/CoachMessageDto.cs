using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Training.Extended;

public class CoachMessageDto
{
    public int Id { get; init; }
    public int ClassId { get; init; }
    public int CoachId { get; init; }
    public string CoachName { get; init; } = string.Empty;
    public bool IsClassWide { get; init; }
    public string Title { get; init; } = string.Empty;
    public string Content { get; init; } = string.Empty;
    public bool IsHomework { get; init; }
    public DateOnly? DueDate { get; init; }
    public bool SendEmail { get; init; }
    public DateTime SentAt { get; init; }
    public bool? IsReadByMe { get; init; }

    public static CoachMessageDto From(CoachMessage m, int? currentMemberId = null)
    {
        CoachMessageRecipient? myReceipt = currentMemberId.HasValue
            ? m.CoachMessageRecipients.FirstOrDefault(r => r.MemberId == currentMemberId.Value)
            : null;

        return new CoachMessageDto
        {
            Id = m.Id,
            ClassId = m.ClassId,
            CoachId = m.CoachId,
            CoachName = m.Coach?.FullName ?? string.Empty,
            IsClassWide = m.IsClassWide,
            Title = m.Title,
            Content = m.Content,
            IsHomework = m.IsHomework,
            DueDate = m.DueDate,
            SendEmail = m.SendEmail,
            SentAt = m.SentAt,
            IsReadByMe = myReceipt != null ? myReceipt.SeenAt.HasValue : null
        };
    }
}
