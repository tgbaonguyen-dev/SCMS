namespace SCMS.Business.Services.Training.Core;

public class AttendanceItemInput
{
    public int MemberId { get; set; }
    public string Status { get; set; } = string.Empty;
}
