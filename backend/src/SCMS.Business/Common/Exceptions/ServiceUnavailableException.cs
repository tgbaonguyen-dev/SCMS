namespace SCMS.Business.Common.Exceptions;

/// <summary>
/// Thrown when an upstream service (for example the AI provider) is temporarily unavailable (HTTP 503).
/// </summary>
public class ServiceUnavailableException : AppException
{
    public ServiceUnavailableException(string message, string code = "AI_UNAVAILABLE")
        : base(503, code, message)
    {
    }
}
