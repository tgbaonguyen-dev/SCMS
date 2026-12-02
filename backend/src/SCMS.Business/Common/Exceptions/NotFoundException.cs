namespace SCMS.Business.Common.Exceptions;

/// <summary>
/// Thrown when a requested resource does not exist (HTTP 404).
/// </summary>
public class NotFoundException : AppException
{
    public NotFoundException(string message = "Không tìm thấy dữ liệu yêu cầu.")
        : base(404, "NOT_FOUND", message)
    {
    }
}
