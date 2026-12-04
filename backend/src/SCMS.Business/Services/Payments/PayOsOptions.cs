namespace SCMS.Business.Services.Payments;

public sealed class PayOsOptions
{
    public string Mode { get; set; } = "Fake";
    public string ClientId { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;
    public string ChecksumKey { get; set; } = string.Empty;
    public string ReturnUrl { get; set; } = string.Empty;
    public string CancelUrl { get; set; } = string.Empty;
    public string BaseUrl { get; set; } = "https://api-merchant.payos.vn";
    public string FakeChecksumKey { get; set; } = string.Empty;
}
