namespace SCMS.Domain.Enums;

/// <summary>
/// Canonical course level values matching docs/db/v1.2-2026-12-02/scms.dbml.
/// </summary>
public static class CourseLevels
{
    public const string Basic = "BASIC";
    public const string Intermediate = "INTERMEDIATE";
    public const string Advanced = "ADVANCED";

    public static bool IsValid(string? value)
    {
        return value == Basic || value == Intermediate || value == Advanced;
    }
}
