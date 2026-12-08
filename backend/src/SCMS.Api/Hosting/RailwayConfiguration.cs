using System.Globalization;
using Microsoft.AspNetCore.WebUtilities;
using Npgsql;

namespace SCMS.Api.Hosting;

public static class RailwayConfiguration
{
    public static void ApplyRailwayDefaults(WebApplicationBuilder builder)
    {
        if (string.IsNullOrWhiteSpace(builder.Configuration.GetConnectionString("Default")))
        {
            string? databaseUrl = builder.Configuration["DATABASE_URL"];
            if (!string.IsNullOrWhiteSpace(databaseUrl))
            {
                string connectionString = ParsePostgresUrl(databaseUrl);
                builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:Default"] = connectionString
                });
            }
        }

        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")))
        {
            string? portText = Environment.GetEnvironmentVariable("PORT");
            if (int.TryParse(portText, NumberStyles.Integer, CultureInfo.InvariantCulture, out int port) &&
                port is >= 1 and <= 65535)
            {
                builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
            }
        }
    }

    public static string ParsePostgresUrl(string databaseUrl)
    {
        if (!Uri.TryCreate(databaseUrl.Trim(), UriKind.Absolute, out Uri? uri) ||
            (uri.Scheme != "postgres" && uri.Scheme != "postgresql"))
        {
            throw new InvalidOperationException("DATABASE_URL must be a valid postgres:// or postgresql:// URI.");
        }

        var csb = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.IsDefaultPort ? 5432 : uri.Port,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/'))
        };

        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            int colonIndex = uri.UserInfo.IndexOf(':');
            if (colonIndex >= 0)
            {
                csb.Username = Uri.UnescapeDataString(uri.UserInfo[..colonIndex]);
                csb.Password = Uri.UnescapeDataString(uri.UserInfo[(colonIndex + 1)..]);
            }
            else
            {
                csb.Username = Uri.UnescapeDataString(uri.UserInfo);
            }
        }

        if (!string.IsNullOrEmpty(uri.Query))
        {
            var query = QueryHelpers.ParseQuery(uri.Query);
            if (query.TryGetValue("sslmode", out var sslModeValues) &&
                Enum.TryParse<SslMode>(sslModeValues.ToString(), ignoreCase: true, out SslMode sslMode))
            {
                csb.SslMode = sslMode;
            }
        }

        return csb.ConnectionString;
    }
}
