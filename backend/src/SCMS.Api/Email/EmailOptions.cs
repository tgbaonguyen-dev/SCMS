namespace SCMS.Api.Email;

public sealed class EmailOptions
{
    public const string Disabled = "Disabled";
    public const string Pickup = "Pickup";
    public const string Smtp = "Smtp";
    public const string Resend = "Resend";

    public string Mode { get; set; } = Disabled;
    public string? PortalBaseUrl { get; set; }
    public string PickupDirectory { get; set; } = "obj/auth-mail";
    public string From { get; set; } = "no-reply@kinetra.example";
    public string SenderName { get; set; } = "Kinetra";
    public string Host { get; set; } = string.Empty;
    public int Port { get; set; } = 587;
    public string? Username { get; set; }
    public string? Password { get; set; }
    public string? ApiKey { get; set; }
    public string ApiBaseUrl { get; set; } = "https://api.resend.com";
}
