using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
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
    private readonly IImageUploadService _uploadService;

    public UploadsController(IImageUploadService uploadService)
    {
        _uploadService = uploadService;
    }

    [HttpPost("images")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(LocalImageUploadService.MaxFileSizeBytes)]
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
