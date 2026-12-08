namespace SCMS.Business.Services.Training.Core;

public class SaveAttendancesRequest
{
    public List<AttendanceItemInput> Items { get; set; } = [];
    public string? OverrideReason { get; set; }
}
