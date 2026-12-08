using Npgsql;
using SCMS.Api.Hosting;

namespace SCMS.Tests;

public class RailwayConfigurationTests
{
    [Fact]
    public void ParsePostgresUrlConvertsRailwayUriWithEncodedCredentialsAndSslMode()
    {
        string result = RailwayConfiguration.ParsePostgresUrl(
            "postgresql://postgres:p%40ss%3Aword@postgres.railway.internal:5432/railway?sslmode=require");

        var parsed = new NpgsqlConnectionStringBuilder(result);
        Assert.Equal("postgres.railway.internal", parsed.Host);
        Assert.Equal(5432, parsed.Port);
        Assert.Equal("railway", parsed.Database);
        Assert.Equal("postgres", parsed.Username);
        Assert.Equal("p@ss:word", parsed.Password);
        Assert.Equal(SslMode.Require, parsed.SslMode);
    }

    [Fact]
    public void ParsePostgresUrlRejectsNonPostgresScheme()
    {
        Assert.Throws<InvalidOperationException>(() =>
            RailwayConfiguration.ParsePostgresUrl("mysql://user:pass@localhost:3306/db"));
    }
}
