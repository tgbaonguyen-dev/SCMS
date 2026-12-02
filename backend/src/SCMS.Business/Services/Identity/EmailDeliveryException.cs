namespace SCMS.Business.Services.Identity;

public sealed class EmailDeliveryException : Exception
{
    public EmailDeliveryException()
        : base("The OTP email could not be delivered.")
    {
    }
}
