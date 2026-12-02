namespace SCMS.Business.Common.Exceptions;

/// <summary>
/// Thrown when an operation conflicts with existing state, uniqueness, or schedule (HTTP 409).
/// </summary>
public class ConflictException : AppException
{
    public ConflictException(string message, string code = "CONFLICT")
        : base(409, code, message)
    {
    }
}
