namespace SCMS.Domain.Enums;

/// <summary>
/// Canonical status values for catalog items that follow ACTIVE / INACTIVE lifecycle (sports, rooms).
/// </summary>
public static class ActiveStatuses
{
    public const string Active = "ACTIVE";
    public const string Inactive = "INACTIVE";

    public static bool IsValid(string? value)
    {
        return value == Active || value == Inactive;
    }
}
