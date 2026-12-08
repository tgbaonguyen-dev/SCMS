namespace SCMS.Business.Services.Identity;

public sealed class EmailDeliveryException : Exception
{
    public EmailDeliveryException()
        : base("The email could not be delivered.")
    {
    }
}
