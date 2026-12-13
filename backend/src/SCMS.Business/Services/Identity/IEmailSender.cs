using SCMS.Business.Services.Payments;

namespace SCMS.Business.Services.Identity;

public interface IEmailSender
{
    /// <exception cref="EmailDeliveryException">The transport could not deliver the email.</exception>
    Task SendOtpAsync(string email, string code, DateTime expiresAt, CancellationToken ct = default);
    Task SendActivationGuideAsync(string email, CancellationToken ct);
    Task SendNotificationAsync(long id, string email, string title, string content, CancellationToken ct);
    Task SendReceiptAsync(string email, ReceiptPresentation receipt, byte[] pdf,
        CancellationToken ct = default);
}
