using SCMS.Business.Services.Uploads;

namespace SCMS.Business.Services.Interfaces;

public interface IImageUploadService
{
    bool RoomImageExists(string fileName);

    Task<UploadedImageDto> SaveImageAsync(
        Stream fileStream,
        string originalFileName,
        long fileLength,
        string? category,
        CancellationToken ct = default);
}
