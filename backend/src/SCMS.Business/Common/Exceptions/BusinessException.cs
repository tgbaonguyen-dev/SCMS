namespace SCMS.Business.Common.Exceptions;

/// <summary>
/// Thrown when a domain or workflow business rule is violated (HTTP 400).
/// </summary>
public class BusinessException : AppException
{
    public BusinessException(string message, string code = "BUSINESS_RULE_VIOLATION")
        : base(400, code, message)
    {
    }
}
