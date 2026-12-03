namespace SCMS.Business.Services.Training.Extended;

public class SendCoachMessageRequest
{
    public string RecipientScope { get; set; } = "CLASS";
    public List<int>? MemberIds { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public bool IsHomework { get; set; }
    public DateOnly? DueDate { get; set; }
    public bool SendEmail { get; set; }
}
