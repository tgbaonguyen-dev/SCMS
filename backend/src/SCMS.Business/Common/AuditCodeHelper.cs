namespace SCMS.Business.Common;

public static class AuditCodeHelper
{
    public const int MaxLength = 50;

    /// <summary>
    /// Truncates audit_logs.entity_code to VARCHAR(50) so long names never trigger PostgreSQL 22001.
    /// </summary>
    public static string? Trim50(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        string trimmed = value.Trim();
        if (trimmed.Length <= MaxLength)
        {
            return trimmed;
        }

        return trimmed.Substring(0, MaxLength);
    }
}
