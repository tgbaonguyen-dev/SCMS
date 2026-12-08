namespace SCMS.Domain.Enums;

public static class ClosureTypes
{
    public const string Maintenance = "MAINTENANCE";
    public const string Event = "EVENT";
    public const string Other = "OTHER";

    public static bool IsValid(string? value)
    {
        return value == Maintenance || value == Event || value == Other;
    }
}
