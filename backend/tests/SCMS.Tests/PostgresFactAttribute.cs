namespace SCMS.Tests;

public sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("SCMS_TEST_POSTGRES")))
        {
            Skip = "Set SCMS_TEST_POSTGRES to run against PostgreSQL.";
        }
    }
}
