using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Uploads;
using SCMS.Domain.Entities;

namespace SCMS.Api.Uploads;

public class LocalImageUploadService : IImageUploadService
{
    public const long MaxFileSizeBytes = 5 * 1024 * 1024; // 5 MB

    private static readonly HashSet<string> _allowedCategories = new(StringComparer.OrdinalIgnoreCase)
    {
        "avatars",
        "coaches",
        "sports",
        "rooms",
        "general"
    };

    private static readonly Dictionary<string, string> _allowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".webp"] = "image/webp"
    };

    private readonly IWebHostEnvironment _environment;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly ILogger<LocalImageUploadService> _logger;
    private readonly IConfiguration? _configuration;

    public LocalImageUploadService(
        IWebHostEnvironment environment,
        ICurrentUserAccessor currentUser,
        ILogger<LocalImageUploadService> logger,
        IConfiguration? configuration = null)
    {
        _environment = environment;
        _currentUser = currentUser;
        _logger = logger;
        _configuration = configuration;
    }

    public static string ResolveUploadsRoot(IWebHostEnvironment environment, IConfiguration? configuration)
    {
        string? configuredRoot = configuration?["Uploads:RootPath"];
        if (!string.IsNullOrWhiteSpace(configuredRoot))
        {
            return Path.GetFullPath(configuredRoot.Trim());
        }

        string webRoot = string.IsNullOrWhiteSpace(environment.WebRootPath)
            ? Path.Combine(environment.ContentRootPath, "wwwroot")
            : environment.WebRootPath;

        return Path.Combine(webRoot, "uploads");
    }

    public async Task<UploadedImageDto> SaveImageAsync(
        Stream fileStream,
        string originalFileName,
        long fileLength,
        string? category,
        CancellationToken ct = default)
    {
        if (fileLength <= 0)
        {
            throw new BusinessException("Tệp ảnh không được rỗng.");
        }

        if (fileLength > MaxFileSizeBytes)
        {
            throw new BusinessException("Kích thước ảnh không được vượt quá 5 MB.");
        }

        string normalizedCategory = string.IsNullOrWhiteSpace(category)
            ? "general"
            : category.Trim().ToLowerInvariant();
        if (!_allowedCategories.Contains(normalizedCategory))
        {
            throw new BusinessException("Nhóm ảnh chỉ nhận: avatars, coaches, sports, rooms hoặc general.");
        }

        EnsureCategoryAccess(normalizedCategory);

        string extension = Path.GetExtension(originalFileName ?? string.Empty).ToLowerInvariant();
        if (!_allowedExtensions.TryGetValue(extension, out string? contentType))
        {
            throw new BusinessException("Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WEBP.");
        }

        // Verify the actual file header (magic bytes) matches the declared extension.
        byte[] header = new byte[12];
        int bytesRead = await ReadHeaderAsync(fileStream, header, ct);
        if (!MatchesMagicBytes(extension, header, bytesRead))
        {
            throw new BusinessException("Nội dung tệp không khớp với định dạng ảnh JPG, PNG hoặc WEBP.");
        }

        string uploadsRoot = ResolveUploadsRoot(_environment, _configuration);
        string targetDirectory = Path.Combine(uploadsRoot, normalizedCategory);
        Directory.CreateDirectory(targetDirectory);

        string safeExt = extension == ".jpeg" ? ".jpg" : extension;
        string storedFileName = $"{Guid.NewGuid():N}{safeExt}";
        string fullPath = Path.Combine(targetDirectory, storedFileName);

        await using (var targetStream = new FileStream(
            fullPath,
            FileMode.CreateNew,
            FileAccess.Write,
            FileShare.None,
            bufferSize: 81920,
            useAsync: true))
        {
            await targetStream.WriteAsync(header.AsMemory(0, bytesRead), ct);
            await fileStream.CopyToAsync(targetStream, ct);
        }

        string publicUrl = $"/uploads/{normalizedCategory}/{storedFileName}";
        _logger.LogInformation(
            "Saved uploaded image {Url} ({SizeBytes} bytes) for user {UserId}",
            publicUrl, fileLength, _currentUser.UserId);

        return new UploadedImageDto
        {
            Url = publicUrl,
            ContentType = contentType,
            SizeBytes = fileLength
        };
    }

    private void EnsureCategoryAccess(string category)
    {
        if ((category == "sports" || category == "rooms") && _currentUser.RoleCode != RoleCodes.Manager)
        {
            throw new ForbiddenException("Chỉ Quản lý mới có quyền tải ảnh cho môn học hoặc phòng.");
        }

        if (category == "coaches" &&
            _currentUser.RoleCode != RoleCodes.Coach &&
            _currentUser.RoleCode != RoleCodes.Manager)
        {
            throw new ForbiddenException("Chỉ Huấn luyện viên hoặc Quản lý mới có quyền tải ảnh hồ sơ HLV.");
        }
    }

    private static async Task<int> ReadHeaderAsync(Stream stream, byte[] buffer, CancellationToken ct)
    {
        int total = 0;
        while (total < buffer.Length)
        {
            int read = await stream.ReadAsync(buffer.AsMemory(total, buffer.Length - total), ct);
            if (read == 0)
            {
                break;
            }

            total += read;
        }

        return total;
    }

    private static bool MatchesMagicBytes(string extension, byte[] header, int length)
    {
        if (extension == ".jpg" || extension == ".jpeg")
        {
            return length >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF;
        }

        if (extension == ".png")
        {
            return length >= 8 &&
                   header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47 &&
                   header[4] == 0x0D && header[5] == 0x0A && header[6] == 0x1A && header[7] == 0x0A;
        }

        if (extension == ".webp")
        {
            return length >= 12 &&
                   header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46 &&
                   header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50;
        }

        return false;
    }
}
