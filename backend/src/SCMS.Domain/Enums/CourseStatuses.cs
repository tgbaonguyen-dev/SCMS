namespace SCMS.Domain.Enums;

/// <summary>
/// Canonical course lifecycle statuses (ACTIVE / DISCONTINUED).
/// </summary>
public static class CourseStatuses
{
    public const string Active = "ACTIVE";
    public const string Discontinued = "DISCONTINUED";

    public static bool IsValid(string? value)
    {
        return value == Active || value == Discontinued;
    }
}
