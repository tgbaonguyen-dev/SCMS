namespace SCMS.Business.Services.Scheduling.Classes;

public class PreviewScheduleRequest
{
    public int CourseId { get; set; }
    public int CoachId { get; set; }
    public int RoomId { get; set; }
    public short? MaxStudents { get; set; }
    public DateOnly StartDate { get; set; }
    public List<short> DaysOfWeek { get; set; } = [];
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public List<SessionOverrideRequest>? SessionOverrides { get; set; }
}

public class SessionOverrideRequest
{
    public short SeqNo { get; set; }
    public int? RoomId { get; set; }
    public TimeOnly? StartTime { get; set; }
    public TimeOnly? EndTime { get; set; }
}
