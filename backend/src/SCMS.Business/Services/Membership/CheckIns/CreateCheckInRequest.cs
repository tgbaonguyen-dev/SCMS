namespace SCMS.Business.Services.Membership.CheckIns;

public class CreateCheckInRequest
{
    public int MemberId { get; set; }
    public bool Force { get; set; }
}
