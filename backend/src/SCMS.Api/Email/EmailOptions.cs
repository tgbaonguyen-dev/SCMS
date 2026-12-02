namespace SCMS.Api.Email;

internal sealed class EmailOptions
{
    public const string Disabled = "Disabled";
    public const string Pickup = "Pickup";
    public const string Smtp = "Smtp";

    public string Mode { get; set; } = Disabled;
    public string PickupDirectory { get; set; } = "obj/auth-mail";
    public string From { get; set; } = "no-reply@kinetra.example";
    public string Host { get; set; } = string.Empty;
    public int Port { get; set; } = 587;
    public string? Username { get; set; }
    public string? Password { get; set; }
}
