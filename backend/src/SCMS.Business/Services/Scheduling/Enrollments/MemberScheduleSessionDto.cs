namespace SCMS.Business.Services.Scheduling.Enrollments;

public class MemberScheduleSessionDto
{
    public int SessionId { get; init; }
    public string ClassStatus { get; init; } = string.Empty;
    public int ClassId { get; init; }
    public string ClassName { get; init; } = string.Empty;
    public string SportName { get; init; } = string.Empty;
    public short SeqNo { get; init; }
    public DateTime StartsAt { get; init; }
    public DateTime EndsAt { get; init; }
    public string RoomName { get; init; } = string.Empty;
    public string CoachName { get; init; } = string.Empty;
    public string Status { get; init; } = string.Empty;
    public long? RecognizedAmount { get; init; }
    public int? EnrollmentId { get; init; }
    public DateTime? RefundDeadline { get; init; }
    public bool CanCancel { get; init; }
}
