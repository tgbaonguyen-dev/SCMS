using System.Globalization;
using Microsoft.AspNetCore.WebUtilities;
using Npgsql;

namespace SCMS.Api.Hosting;

public static class RailwayConfiguration
{
    public static void ApplyRailwayDefaults(WebApplicationBuilder builder)
    {
        var defaults = new Dictionary<string, string?>();

        if (string.IsNullOrWhiteSpace(builder.Configuration.GetConnectionString("Default")))
        {
            string? databaseUrl = builder.Configuration["DATABASE_URL"];
            if (!string.IsNullOrWhiteSpace(databaseUrl))
            {
                defaults["ConnectionStrings:Default"] = ParsePostgresUrl(databaseUrl);
            }
        }

        // Railway mounts persistent volumes at RAILWAY_VOLUME_MOUNT_PATH (e.g. /data).
        // Auto-wire uploads and DataProtection keys onto the volume when not explicitly configured.
        string? volumeMountPath = builder.Configuration["RAILWAY_VOLUME_MOUNT_PATH"];
        if (!string.IsNullOrWhiteSpace(volumeMountPath))
        {
            string trimmedMount = volumeMountPath.Trim();
            if (string.IsNullOrWhiteSpace(builder.Configuration["Uploads:RootPath"]))
            {
                defaults["Uploads:RootPath"] = Path.Combine(trimmedMount, "uploads");
            }

            if (string.IsNullOrWhiteSpace(builder.Configuration["DataProtection:KeysPath"]))
            {
                defaults["DataProtection:KeysPath"] = Path.Combine(trimmedMount, "dataprotection-keys");
            }
        }

        if (defaults.Count > 0)
        {
            builder.Configuration.AddInMemoryCollection(defaults);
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
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
            // Keep connection usage well within Railway Postgres Hobby limits during rolling deploys.
            MaxPoolSize = 15,
            KeepAlive = 30,
            ConnectionIdleLifetime = 60,
            // Railway Postgres does not use Kerberos/GSSAPI; disabling avoids libgssapi_krb5.so.2 probes.
            GssEncryptionMode = GssEncryptionMode.Disable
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
