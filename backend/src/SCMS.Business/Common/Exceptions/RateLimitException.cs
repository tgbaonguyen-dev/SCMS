namespace SCMS.Business.Common.Exceptions;

/// <summary>
/// Thrown when an endpoint or upstream AI provider hits a rate limit or daily quota ceiling (HTTP 429).
/// </summary>
public class RateLimitException : AppException
{
    public int? RetryAfterSeconds { get; }

    public RateLimitException(string message, int? retryAfterSeconds = null)
        : base(429, "RATE_LIMIT_EXCEEDED", message)
    {
        RetryAfterSeconds = retryAfterSeconds;
    }
}
