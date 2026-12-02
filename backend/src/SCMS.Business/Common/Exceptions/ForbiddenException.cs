namespace SCMS.Business.Common.Exceptions;

/// <summary>
/// Thrown when the authenticated user lacks permission or ownership scope (HTTP 403).
/// </summary>
public class ForbiddenException : AppException
{
    public ForbiddenException(string message = "Bạn không có quyền thực hiện thao tác này.")
        : base(403, "FORBIDDEN", message)
    {
    }
}
