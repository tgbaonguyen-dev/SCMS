namespace SCMS.Business.Services.Uploads;

public class UploadedImageDto
{
    public string Url { get; init; } = string.Empty;
    public string ContentType { get; init; } = string.Empty;
    public long SizeBytes { get; init; }
}
