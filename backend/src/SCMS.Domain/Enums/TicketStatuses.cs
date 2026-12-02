namespace SCMS.Domain.Enums;

public static class TicketStatuses
{
    public const string New = "NEW";
    public const string InProgress = "IN_PROGRESS";
    public const string Done = "DONE";

    public static bool IsValid(string? value)
    {
        return value == New || value == InProgress || value == Done;
    }
}
