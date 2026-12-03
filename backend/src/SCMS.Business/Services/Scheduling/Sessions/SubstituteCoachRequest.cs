namespace SCMS.Business.Services.Scheduling.Sessions;

public class SubstituteCoachRequest
{
    public int SubstituteCoachId { get; set; }
    public string Reason { get; set; } = string.Empty;
}
