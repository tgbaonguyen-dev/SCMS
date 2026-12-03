namespace SCMS.Business.Services.Scheduling.Classes;

public class CancelClassRequest
{
    public string Reason { get; set; } = string.Empty;
    public bool IsEmergency { get; set; }
}
