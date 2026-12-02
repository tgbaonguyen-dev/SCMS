namespace SCMS.Business.Common.Exceptions;

/// <summary>
/// Thrown when request input fails validation (HTTP 400).
/// </summary>
public class ValidationException : AppException
{
    public ValidationException(string message)
        : base(400, "VALIDATION_ERROR", message)
    {
    }

    public ValidationException(IDictionary<string, string[]> errors, string message = "Dữ liệu đầu vào không hợp lệ.")
        : base(400, "VALIDATION_ERROR", message, new Dictionary<string, string[]>(errors))
    {
    }
}
