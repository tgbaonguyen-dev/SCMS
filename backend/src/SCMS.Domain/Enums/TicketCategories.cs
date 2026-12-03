namespace SCMS.Domain.Enums;

public static class TicketCategories
{
    public const string Payment = "PAYMENT";
    public const string Class = "CLASS";
    public const string Account = "ACCOUNT";
    public const string Facility = "FACILITY";
    public const string Other = "OTHER";

    public static bool IsValid(string? value)
    {
        return value == Payment || value == Class || value == Account || value == Facility || value == Other;
    }
}
