namespace SCMS.Business.Common.Billing;

/// <summary>
/// Generates unique 10-character order codes matching schema.sql ("DH" + 8 digits).
/// </summary>
public static class OrderCodeGenerator
{
    public static string Generate()
    {
        int digits = Random.Shared.Next(10_000_000, 100_000_000);
        return $"DH{digits}";
    }
}
