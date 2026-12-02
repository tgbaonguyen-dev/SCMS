namespace SCMS.Domain.Enums;

public static class AttendanceStatuses
{
    public const string Present = "PRESENT";
    public const string Late = "LATE";
    public const string Absent = "ABSENT";

    public static bool IsValid(string? value)
    {
        return value == Present || value == Late || value == Absent;
    }
}
