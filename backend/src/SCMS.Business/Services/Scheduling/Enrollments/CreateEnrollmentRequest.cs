namespace SCMS.Business.Services.Scheduling.Enrollments;

public class CreateEnrollmentRequest
{
    public int ClassId { get; set; }
    public int? MemberId { get; set; }
    public string? PaymentMethod { get; set; }
}
