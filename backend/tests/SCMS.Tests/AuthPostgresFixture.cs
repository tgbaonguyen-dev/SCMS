using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Npgsql;
using SCMS.Business.Services.Payments;

namespace SCMS.Tests;

public sealed class AuthPostgresFixture : IAsyncLifetime
{
    private readonly string _schema = $"auth_test_{Guid.NewGuid():N}";
    private readonly string _mailbox = Path.Combine(Path.GetTempPath(), $"scms-auth-{Guid.NewGuid():N}");
    private int _testClientId;
    private NpgsqlDataSource? _database;
    private WebApplicationFactory<Program>? _factory;

    public HttpClient Client { get; private set; } = null!;
    public IServiceProvider Services => _factory!.Services;

    public async Task InitializeAsync()
    {
        string? connectionString = Environment.GetEnvironmentVariable("SCMS_TEST_POSTGRES");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            return;
        }

        var settings = new NpgsqlConnectionStringBuilder(connectionString) { SearchPath = $"{_schema},public" };
        _database = NpgsqlDataSource.Create(settings.ConnectionString);
        string schemaSql = await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory, "Fixtures", "schema.sql"));
        // D19: Serialize CREATE EXTENSION / schema bootstrap across parallel xUnit collections to avoid pg_extension_name_index 23505 races.
        await using (NpgsqlConnection conn = await _database.OpenConnectionAsync())
        {
            await using (var lockCmd = new NpgsqlCommand("SELECT pg_advisory_lock(987654321)", conn))
            {
                await lockCmd.ExecuteNonQueryAsync();
            }

            try
            {
                // Install btree_gist into shared public schema so dropping an individual test schema never cascades into other test schemas.
                await using (var extCmd = new NpgsqlCommand("CREATE EXTENSION IF NOT EXISTS btree_gist SCHEMA public", conn))
                {
                    await extCmd.ExecuteNonQueryAsync();
                }

                await using (var createSchemaCmd = new NpgsqlCommand($"CREATE SCHEMA {_schema}", conn))
                {
                    await createSchemaCmd.ExecuteNonQueryAsync();
                }

                await using (var bootstrapCmd = new NpgsqlCommand(schemaSql + "\nINSERT INTO room_types(name) VALUES ('GENERAL'), ('OTHER'), ('Studio'), ('POOL');", conn))
                {
                    await bootstrapCmd.ExecuteNonQueryAsync();
                }
            }
            finally
            {
                await using var unlockCmd = new NpgsqlCommand("SELECT pg_advisory_unlock(987654321)", conn);
                await unlockCmd.ExecuteNonQueryAsync();
            }
        }

        // UseSetting reaches Program as command-line arguments, which Program.cs re-adds after
        // User Secrets. Email registration reads Email:Mode while services are being registered,
        // so values from ConfigureAppConfiguration would arrive too late.
        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.ConfigureLogging(logging => logging.ClearProviders());
            builder.UseSetting("ConnectionStrings:Default", settings.ConnectionString);
            builder.UseSetting("Email:Mode", "Pickup");
            builder.UseSetting("Email:PickupDirectory", _mailbox);
            builder.UseSetting("PaymentJobs:Enabled", "false");
            builder.UseSetting("PayOs:Mode", "Fake");
            builder.UseSetting("PayOs:FakeChecksumKey", "payment-integration-checksum");
        });
        Client = _factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost")
        });
    }

    // Give each auth test its own client IP so calls in another test cannot exhaust its login quota.
    public HttpClient CreateIsolatedClient()
    {
        IPAddress ip = IPAddress.Parse($"2001:db8::{Interlocked.Increment(ref _testClientId):x}");
        var handler = _factory!.Server.CreateHandler(context => context.Connection.RemoteIpAddress = ip);
        return new HttpClient(handler) { BaseAddress = new Uri("https://localhost") };
    }

    public async Task ExecuteAsync(string sql, params (string Name, object Value)[] parameters)
    {
        await using var command = _database!.CreateCommand(sql);
        foreach (var parameter in parameters)
        {
            command.Parameters.AddWithValue(parameter.Name, parameter.Value);
        }

        await command.ExecuteNonQueryAsync();
    }

    public async Task RunPaymentExpiryAsync()
    {
        using IServiceScope scope = _factory!.Services.CreateScope();
        PaymentMaintenanceService job = scope.ServiceProvider.GetRequiredService<PaymentMaintenanceService>();
        await job.ExpirePendingOrdersAsync();
    }

    public async Task RunPaymentReconciliationAsync()
    {
        using IServiceScope scope = _factory!.Services.CreateScope();
        PaymentMaintenanceService job = scope.ServiceProvider.GetRequiredService<PaymentMaintenanceService>();
        await job.ReconcileOrdersAsync();
    }

    public async Task<int> CountAsync(string sql)
    {
        await using var command = _database!.CreateCommand(sql);
        object? value = await command.ExecuteScalarAsync();
        return Convert.ToInt32(value);
    }

    public int CountNotificationEmails(string email, string title)
    {
        int count = 0;
        foreach (var path in Directory.EnumerateFiles(_mailbox, "*.eml"))
        {
            using var message = MimeKit.MimeMessage.Load(path);
            if (message.Subject == title && message.To.Mailboxes.Any(recipient => recipient.Address == email)) count++;
        }
        return count;
    }

    public int CountReceiptEmails(string email)
    {
        return Directory.EnumerateFiles(_mailbox, "*.eml").Select(File.ReadAllText)
            .Count(message => message.Contains($"To: {email}", StringComparison.OrdinalIgnoreCase) &&
                message.Contains("application/pdf", StringComparison.OrdinalIgnoreCase));
    }

    public string ReadActivationGuide(string email)
    {
        foreach (string path in Directory.EnumerateFiles(_mailbox, "*.eml"))
        {
            using var message = MimeKit.MimeMessage.Load(path);
            if (message.To.Mailboxes.Any(mailbox => mailbox.Address == email) &&
                message.Subject == "Kinetra | Hướng dẫn kích hoạt tài khoản")
            {
                return Assert.IsType<string>(message.TextBody);
            }
        }
        throw new InvalidOperationException("Activation guide email missing.");
    }

    public string ReadOtp(string email)
    {
        var messages = Directory.EnumerateFiles(_mailbox, "*.eml")
            .OrderByDescending(File.GetLastWriteTimeUtc);
        foreach (string message in messages)
        {
            string body = File.ReadAllText(message);
            if (body.Contains($"To: {email}", StringComparison.OrdinalIgnoreCase))
            {
                var code = System.Text.RegularExpressions.Regex.Match(body, @"OTP: ([0-9]{6})");
                Assert.True(code.Success);
                return code.Groups[1].Value;
            }
        }

        throw new InvalidOperationException("No OTP email reached the test inbox.");
    }

    public async Task DisposeAsync()
    {
        Client?.Dispose();
        if (_factory is not null)
        {
            await _factory.DisposeAsync();
        }

        if (_database is not null)
        {
            // Serialize schema teardown with schema setup so concurrent test fixtures never deadlock on pg_catalog.
            await using var conn = await _database.OpenConnectionAsync();
            await using (var lockCmd = conn.CreateCommand())
            {
                lockCmd.CommandText = "SELECT pg_advisory_lock(987654321)";
                await lockCmd.ExecuteNonQueryAsync();
            }

            try
            {
                await using var dropCmd = conn.CreateCommand();
                dropCmd.CommandText = $"DROP SCHEMA IF EXISTS {_schema} CASCADE";
                await dropCmd.ExecuteNonQueryAsync();
            }
            finally
            {
                await using var unlockCmd = conn.CreateCommand();
                unlockCmd.CommandText = "SELECT pg_advisory_unlock(987654321)";
                await unlockCmd.ExecuteNonQueryAsync();
            }

            await _database.DisposeAsync();
        }

        if (Directory.Exists(_mailbox))
        {
            foreach (string message in Directory.EnumerateFiles(_mailbox))
            {
                File.Delete(message);
            }

            Directory.Delete(_mailbox);
        }
    }
}
