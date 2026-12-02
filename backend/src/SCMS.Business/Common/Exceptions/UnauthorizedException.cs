namespace SCMS.Business.Common.Exceptions;

/// <summary>
/// Thrown when the caller is not authenticated or credentials/token are invalid (HTTP 401).
/// </summary>
public class UnauthorizedException : AppException
{
    public UnauthorizedException(string message = "Vui lòng đăng nhập để tiếp tục.")
        : base(401, "UNAUTHORIZED", message)
    {
    }
}
