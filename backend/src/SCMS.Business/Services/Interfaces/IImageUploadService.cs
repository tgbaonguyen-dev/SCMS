using SCMS.Business.Services.Uploads;

namespace SCMS.Business.Services.Interfaces;

public interface IImageUploadService
{
    Task<UploadedImageDto> SaveImageAsync(
        Stream fileStream,
        string originalFileName,
        long fileLength,
        string? category,
        CancellationToken ct = default);
}
