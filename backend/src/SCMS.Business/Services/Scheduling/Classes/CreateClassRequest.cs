namespace SCMS.Business.Services.Scheduling.Classes;

public class CreateClassRequest
{
    public int CourseId { get; set; }
    public string Name { get; set; } = string.Empty;
    public int CoachId { get; set; }
    public int RoomId { get; set; }
    public short MaxStudents { get; set; }
    [System.Text.Json.Serialization.JsonRequired]
    public long Price { get; set; }
    public DateOnly StartDate { get; set; }
    public List<short> DaysOfWeek { get; set; } = [];
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public List<SessionOverrideRequest>? SessionOverrides { get; set; }
}
