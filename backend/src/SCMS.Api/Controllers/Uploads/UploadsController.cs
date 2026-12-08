using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Api.Authentication;
using SCMS.Api.Uploads;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Uploads;

namespace SCMS.Api.Controllers.Uploads;

[ApiController]
[Authorize]
[Route("api/uploads")]
public class UploadsController : ControllerBase
{
    // Extra 64 KB buffer for multipart form headers/boundaries; the file itself is strictly capped at 5 MB.
    private const long _multipartBufferBytes = 64 * 1024;
    private readonly IImageUploadService _uploadService;

    public UploadsController(IImageUploadService uploadService)
    {
        _uploadService = uploadService;
    }

    [HttpPost("images")]
    [Consumes("multipart/form-data")]
    [EnableRateLimiting(AuthRegistration.UploadLimit)]
    [RequestSizeLimit(LocalImageUploadService.MaxFileSizeBytes + _multipartBufferBytes)]
    public async Task<ActionResult<UploadedImageDto>> UploadImage(
        IFormFile? file,
        [FromForm] string? category,
        CancellationToken ct)
    {
        if (file == null)
        {
            throw new BusinessException("Vui lòng chọn tệp ảnh để tải lên.");
        }

        await using Stream stream = file.OpenReadStream();
        UploadedImageDto uploaded = await _uploadService.SaveImageAsync(
            stream, file.FileName, file.Length, category, ct);

        return StatusCode(StatusCodes.Status201Created, uploaded);
    }
}
