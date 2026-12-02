namespace SCMS.Business.Services.Scheduling.Enrollments;

public class CancelledClassChoiceRequest
{
    public string Choice { get; set; } = string.Empty;
    public int? TargetClassId { get; set; }
}
