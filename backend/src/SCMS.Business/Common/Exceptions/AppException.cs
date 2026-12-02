namespace SCMS.Business.Common.Exceptions;

/// <summary>
/// Base class for all expected business and HTTP errors thrown by services.
/// GlobalExceptionMiddleware converts subclasses into standard JSON error responses.
/// </summary>
public abstract class AppException : Exception
{
    public int StatusCode { get; }

    public string Code { get; }

    public IReadOnlyDictionary<string, string[]>? Errors { get; }

    protected AppException(
        int statusCode,
        string code,
        string message,
        IReadOnlyDictionary<string, string[]>? errors = null)
        : base(message)
    {
        StatusCode = statusCode;
        Code = code;
        Errors = errors;
    }
}
