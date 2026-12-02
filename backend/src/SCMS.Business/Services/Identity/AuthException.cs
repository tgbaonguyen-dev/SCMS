namespace SCMS.Business.Services.Identity;

public sealed class AuthException : Common.Exceptions.AppException
{
    public int? AttemptsRemaining { get; }
    public int? RetryAfterSeconds { get; }

    public AuthException(int status, string code, string message, int? attemptsRemaining = null, int? retryAfterSeconds = null)
        : base(status, code, message)
    {
        AttemptsRemaining = attemptsRemaining;
        RetryAfterSeconds = retryAfterSeconds;
    }
}
