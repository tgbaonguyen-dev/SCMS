namespace SCMS.Business.Services.Scheduling.Classes;

public class ChangeClassCoachRequest
{
    public int NewCoachId { get; set; }
    public string Reason { get; set; } = string.Empty;
}
