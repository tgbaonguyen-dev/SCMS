using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.FileProviders;
using SCMS.Api.Auth;
using SCMS.Api.Authentication;
using SCMS.Api.Email;
using SCMS.Api.Hosting;
using SCMS.Api.Middleware;
using SCMS.Api.Notifications;
using SCMS.Api.OpenApi;
using SCMS.Api.Payments;
using SCMS.Api.Uploads;
using SCMS.Business;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;
using SCMS.Business.Services.Interfaces;

var builder = WebApplication.CreateBuilder(args);

// Personal settings for this machine (git-ignored). Values here override
// appsettings.json and appsettings.Development.json.
builder.Configuration.AddJsonFile(
    "appsettings.Local.json",
    optional: true,
    reloadOnChange: builder.Environment.IsDevelopment());

// User Secrets override appsettings.Local.json in Development (stored outside the repo).
if (builder.Environment.IsDevelopment())
{
    builder.Configuration.AddUserSecrets<Program>(optional: true);
}

// Re-add environment variables and command-line arguments last so they keep the usual
// ASP.NET Core precedence over the files and User Secrets added above.
// Integration tests rely on this to force Email:Mode=Pickup even when a developer
// has Email:Mode=Smtp in their User Secrets.
builder.Configuration.AddEnvironmentVariables();
builder.Configuration.AddCommandLine(args);
RailwayConfiguration.ApplyRailwayDefaults(builder);

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

if (!builder.Environment.IsDevelopment() &&
    !string.Equals(builder.Configuration["PayOs:Mode"], "PayOs", StringComparison.OrdinalIgnoreCase))
{
    throw new InvalidOperationException("PayOs:Mode must be PayOs outside Development.");
}

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUserAccessor, HttpCurrentUserAccessor>();
builder.Services.AddScoped<IImageUploadService, LocalImageUploadService>();
builder.Services.AddBusiness(builder.Configuration);
if (OperatingSystem.IsWindows() && builder.Environment.IsDevelopment() &&
    builder.Configuration.GetValue<bool>("PayOs:AutoRegisterLocalWebhook") &&
    string.Equals(builder.Configuration["PayOs:Mode"], "PayOs", StringComparison.OrdinalIgnoreCase))
{
    builder.Services.AddHostedService<LocalWebhookRegistration>();
}
builder.Services.AddAuthSecurity(builder.Configuration, builder.Environment);
builder.Services.AddEmailDelivery(builder.Configuration, builder.Environment);

string[] allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                .AllowAnyHeader()
                .AllowAnyMethod()
                .AllowCredentials();
        }
    });
});

builder.Services.AddControllers()
    .ConfigureApiBehaviorOptions(options =>
    {
        // Return the same ErrorResponse shape when JSON binding or model validation fails.
        options.InvalidModelStateResponseFactory = context =>
        {
            var errors = context.ModelState
                .Where(entry => entry.Value != null && entry.Value.Errors.Count > 0)
                .ToDictionary(
                    entry => entry.Key,
                    entry => entry.Value!.Errors
                        .Select(e =>
                        {
                            if (e.Exception != null ||
                                string.IsNullOrWhiteSpace(e.ErrorMessage) ||
                                e.ErrorMessage.Contains("System.", StringComparison.Ordinal) ||
                                e.ErrorMessage.Contains("JSON value could not be converted", StringComparison.OrdinalIgnoreCase) ||
                                e.ErrorMessage.Contains("Path: $.", StringComparison.Ordinal))
                            {
                                return "Định dạng dữ liệu không hợp lệ.";
                            }

                            return e.ErrorMessage;
                        })
                        .Distinct()
                        .ToArray());

            var payload = new ErrorResponse
            {
                Code = "VALIDATION_ERROR",
                Message = "Dữ liệu đầu vào không hợp lệ.",
                TraceId = context.HttpContext.TraceIdentifier,
                Errors = errors
            };

            return new BadRequestObjectResult(payload);
        };
    });
builder.Services.AddApiDocumentation();
builder.Services.AddHealthChecks();

bool enablePaymentJobs = builder.Configuration.GetValue<bool?>("PaymentJobs:Enabled") ??
    !builder.Environment.IsDevelopment();
if (enablePaymentJobs)
{
    builder.Services.AddHostedService<PaymentRecurringJobsHostedService>();
}

builder.Services.AddHostedService<CenterRecurringJobsHostedService>();

var app = builder.Build();
if (!enablePaymentJobs)
{
    app.Logger.LogWarning("PaymentJobs:Enabled is false. Pending orders will not expire automatically and may hold seats.");
}

if (!app.Environment.IsDevelopment())
{
    if (string.IsNullOrWhiteSpace(builder.Configuration["Uploads:RootPath"]))
    {
        app.Logger.LogCritical(
            "Uploads:RootPath is not configured in {Environment}. Uploaded images will use the ephemeral container filesystem and be lost on redeploy. Mount a Railway Volume or set Uploads__RootPath.",
            app.Environment.EnvironmentName);
    }

    if (string.IsNullOrWhiteSpace(builder.Configuration["DataProtection:KeysPath"]))
    {
        app.Logger.LogCritical(
            "DataProtection:KeysPath is not configured in {Environment}. DataProtection keys will be stored on the ephemeral container filesystem and queued OTP/email jobs will fail after redeploy. Mount a Railway Volume or set DataProtection__KeysPath.",
            app.Environment.EnvironmentName);
    }
}

// One-time CLI helpers for Gemini File Search (100% C#):
//   dotnet run --project backend/src/SCMS.Api -- --manage-knowledge
//   dotnet run --project backend/src/SCMS.Api -- --sync-knowledge
//   dotnet run --project backend/src/SCMS.Api -- --list-knowledge
if (args.Contains("--manage-knowledge"))
{
    string manifestPath = ResolveKnowledgeManifestPath(args);
    var syncService = app.Services.GetRequiredService<GeminiKnowledgeSyncService>();
    await syncService.RunInteractiveManagerAsync(manifestPath, Console.ReadLine, Console.WriteLine);
    return;
}

if (args.Contains("--list-knowledge"))
{
    var syncService = app.Services.GetRequiredService<GeminiKnowledgeSyncService>();
    await syncService.PrintKnowledgeSummaryAsync(Console.WriteLine);
    return;
}

if (args.Contains("--sync-knowledge"))
{
    string manifestPath = ResolveKnowledgeManifestPath(args);
    var syncService = app.Services.GetRequiredService<GeminiKnowledgeSyncService>();
    string storeName = await syncService.SyncFromManifestAsync(manifestPath, Console.WriteLine);

    Console.WriteLine();
    Console.WriteLine("=== HOÀN TẤT! Chạy lệnh sau để lưu StoreName vào User Secrets ===");
    Console.WriteLine($"dotnet user-secrets set \"Gemini:FileSearchStoreName\" \"{storeName}\" --project backend/src/SCMS.Api");
    return;
}

// Forwarded headers must run first so HTTPS scheme and real client IPs work behind Railway's reverse proxy.
app.UseForwardedHeaders();
// CORS must wrap GlobalExceptionMiddleware so error responses still carry CORS headers.
app.UseCors("Frontend");
app.UseMiddleware<GlobalExceptionMiddleware>();
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

if (!app.Environment.IsDevelopment() && string.IsNullOrEmpty(builder.Configuration["RAILWAY_ENVIRONMENT"]))
{
    app.UseHttpsRedirection();
}

app.Use(async (context, next) =>
{
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["X-Frame-Options"] = "DENY";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    await next();
});

app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        if (ctx.Context.Request.Path.StartsWithSegments("/uploads", StringComparison.OrdinalIgnoreCase))
        {
            ctx.Context.Response.Headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
        }
        else if (ctx.Context.Request.Path.StartsWithSegments("/assets", StringComparison.OrdinalIgnoreCase))
        {
            ctx.Context.Response.Headers["Cache-Control"] = "public, max-age=31536000, immutable";
        }
        else if (string.Equals(ctx.File.Name, "index.html", StringComparison.OrdinalIgnoreCase))
        {
            ctx.Context.Response.Headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
        }
    }
});

if (!string.IsNullOrWhiteSpace(builder.Configuration["Uploads:RootPath"]))
{
    string externalUploadsRoot = LocalImageUploadService.ResolveUploadsRoot(app.Environment, builder.Configuration);
    Directory.CreateDirectory(externalUploadsRoot);
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new PhysicalFileProvider(externalUploadsRoot),
        RequestPath = "/uploads",
        OnPrepareResponse = ctx =>
        {
            ctx.Context.Response.Headers["X-Content-Type-Options"] = "nosniff";
            ctx.Context.Response.Headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
        }
    });
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("../openapi/v1.json", "SCMS API v1");
    });
}

app.UseAuthentication();
app.UseMiddleware<TemporaryPasswordMiddleware>();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllers();
// /health: the API process is running (does not touch the database).
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = check => false }).AllowAnonymous();

// /health/ready: the API can also reach the database.
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") }).AllowAnonymous();

// When the React SPA is bundled into wwwroot/index.html (e.g. Railway single-container deployment),
// serve index.html for client-side routes while keeping API/upload/health 404s intact.
string webRootPath = string.IsNullOrWhiteSpace(app.Environment.WebRootPath)
    ? Path.Combine(app.Environment.ContentRootPath, "wwwroot")
    : app.Environment.WebRootPath;
string spaIndexPath = Path.Combine(webRootPath, "index.html");
if (File.Exists(spaIndexPath))
{
    app.MapFallback(async context =>
    {
        if (context.Request.Path.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase) ||
            context.Request.Path.StartsWithSegments("/uploads", StringComparison.OrdinalIgnoreCase) ||
            context.Request.Path.StartsWithSegments("/health", StringComparison.OrdinalIgnoreCase) ||
            context.Request.Path.StartsWithSegments("/openapi", StringComparison.OrdinalIgnoreCase) ||
            context.Request.Path.StartsWithSegments("/swagger", StringComparison.OrdinalIgnoreCase))
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        context.Response.Headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
        context.Response.ContentType = "text/html; charset=utf-8";
        await context.Response.SendFileAsync(spaIndexPath);
    }).AllowAnonymous();
}

app.Run();

static string ResolveKnowledgeManifestPath(string[] cliArgs)
{
    int index = Array.IndexOf(cliArgs, "--manifest");
    if (index >= 0 && index + 1 < cliArgs.Length)
    {
        return cliArgs[index + 1];
    }

    // Look for docs/decisions/antigravity/knowledge-pdfs/manifest.json from current dir upwards.
    DirectoryInfo? dir = new(Directory.GetCurrentDirectory());
    while (dir != null)
    {
        string candidate = Path.Combine(dir.FullName, "docs", "decisions", "antigravity", "knowledge-pdfs", "manifest.json");
        if (File.Exists(candidate))
        {
            return candidate;
        }

        dir = dir.Parent;
    }

    return Path.Combine("docs", "decisions", "antigravity", "knowledge-pdfs", "manifest.json");
}

/// <summary>Entry point, exposed for integration tests.</summary>
public partial class Program;
