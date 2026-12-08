namespace SCMS.Business.Services.Identity;

public sealed class JwtOptions
{
    public string Issuer { get; set; } = "SCMS";
    public string Audience { get; set; } = "SCMS.Client";
    public string SigningKey { get; set; } = string.Empty;
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 7;
}
