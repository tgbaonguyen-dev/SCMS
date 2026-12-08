using System.Diagnostics;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;

namespace SCMS.Api.Payments;

public sealed class LocalWebhookRegistration : BackgroundService
{
    private readonly IHostApplicationLifetime _lifetime;
    private readonly IServer _server;
    private readonly IWebHostEnvironment _environment;
    private readonly IConfiguration _configuration;
    private readonly ILogger<LocalWebhookRegistration> _logger;

    public LocalWebhookRegistration(IHostApplicationLifetime lifetime, IServer server,
        IWebHostEnvironment environment, IConfiguration configuration, ILogger<LocalWebhookRegistration> logger)
    {
        _lifetime = lifetime;
        _server = server;
        _environment = environment;
        _configuration = configuration;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await RegisterAsync(stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Host shutdown while waiting for startup or helper termination.
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Local webhook registration stopped");
        }
    }

    private async Task RegisterAsync(CancellationToken stoppingToken)
    {
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        using var registration = _lifetime.ApplicationStarted.Register(() => started.TrySetResult());
        await started.Task.WaitAsync(stoppingToken);

        var addresses = _server.Features.Get<IServerAddressesFeature>()?.Addresses;
        if (addresses == null || !addresses.Any(address =>
            Uri.TryCreate(address, UriKind.Absolute, out var uri) && uri.Scheme == "http" &&
            uri.IsLoopback && uri.Port == 5012))
        {
            _logger.LogInformation("Local payOS webhook registration requires the localhost:5012 HTTP profile");
            return;
        }

        string script = Path.GetFullPath(Path.Combine(_environment.ContentRootPath, "..", "..", "..",
            "scripts", "payos-webhook", "start-webhook.ps1"));
        if (!File.Exists(script))
        {
            _logger.LogWarning("Local payOS webhook script was not found at {Path}", script);
            return;
        }

        using var process = new Process();
        process.StartInfo = new ProcessStartInfo("powershell.exe")
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        foreach (string arg in new[] { "-NoProfile", "-NonInteractive", "-File", script,
            "-BackendProcessId", Environment.ProcessId.ToString() })
        {
            process.StartInfo.ArgumentList.Add(arg);
        }
        // The helper must register the same channel selected by ASP.NET configuration.
        process.StartInfo.Environment["PayOs__Mode"] = "PayOs";
        process.StartInfo.Environment["PayOs__ClientId"] = _configuration["PayOs:ClientId"];
        process.StartInfo.Environment["PayOs__ApiKey"] = _configuration["PayOs:ApiKey"];
        process.OutputDataReceived += (_, e) =>
        {
            if (!string.IsNullOrEmpty(e.Data)) _logger.LogInformation("{WebhookMessage}", e.Data);
        };
        process.ErrorDataReceived += (_, e) =>
        {
            if (!string.IsNullOrEmpty(e.Data)) _logger.LogWarning("{WebhookMessage}", e.Data);
        };
        try
        {
            if (stoppingToken.IsCancellationRequested) return;
            process.Start();
            process.BeginOutputReadLine();
            process.BeginErrorReadLine();
            await process.WaitForExitAsync(stoppingToken);
            if (process.ExitCode != 0)
            {
                _logger.LogWarning("Local payOS webhook registration exited with code {ExitCode}", process.ExitCode);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            if (!process.HasExited) process.Kill(entireProcessTree: true);
        }
        catch (System.ComponentModel.Win32Exception ex)
        {
            _logger.LogWarning(ex, "Could not launch the local payOS webhook helper");
        }
    }
}
