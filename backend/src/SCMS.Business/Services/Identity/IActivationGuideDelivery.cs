namespace SCMS.Business.Services.Identity;

public interface IActivationGuideDelivery
{
    Task SendAsync(int memberId, string email, CancellationToken ct);
}
