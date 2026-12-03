namespace SCMS.Business.Services.Scheduling.Sessions;

public class CancelSessionRequest
{
    public bool IsEmergency { get; set; }
    public string Reason { get; set; } = string.Empty;
}
