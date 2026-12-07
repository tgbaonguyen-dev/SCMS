namespace SCMS.Business.Services.Identity;

public interface IEmailSender
{
    /// <exception cref="EmailDeliveryException">The transport could not deliver the email.</exception>
    Task SendOtpAsync(string email, string code, DateTime expiresAt, CancellationToken ct = default);
    Task SendTemporaryPasswordAsync(string email, string password, CancellationToken ct);
    Task SendReceiptAsync(string email, string receiptNo, long amount, byte[] pdf,
        CancellationToken ct = default);
}
