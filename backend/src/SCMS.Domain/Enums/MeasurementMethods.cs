namespace SCMS.Domain.Enums;

public static class MeasurementMethods
{
    public const string Scale = "SCALE";
    public const string BodyComposition = "BODY_COMPOSITION";
    public const string Tape = "TAPE";
    public const string Other = "OTHER";

    public static bool IsValid(string? value)
    {
        return value == Scale || value == BodyComposition || value == Tape || value == Other;
    }
}
