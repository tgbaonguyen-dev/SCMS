using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SCMS.Api.Auth;
using SCMS.Api.Middleware;
using SCMS.Business;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;

var builder = WebApplication.CreateBuilder(args);

// Personal settings for this machine (git-ignored). Values here override
// appsettings.json and appsettings.Development.json.
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true);

// User Secrets override appsettings.Local.json in Development (stored outside the repo).
if (builder.Environment.IsDevelopment())
{
    builder.Configuration.AddUserSecrets<Program>(optional: true);
}

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUserAccessor, HttpCurrentUserAccessor>();
builder.Services.AddBusiness(builder.Configuration);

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
                        .Select(e => string.IsNullOrWhiteSpace(e.ErrorMessage) ? "Giá trị không hợp lệ." : e.ErrorMessage)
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
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();

// Built-in ASP.NET Core Rate Limiter to protect our single shared Gemini API key from spam/bursts.
int aiRpm = int.TryParse(builder.Configuration["Gemini:MaxRequestsPerMinute"], out int parsedRpm) && parsedRpm > 0
    ? parsedRpm
    : 4;
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddFixedWindowLimiter("ai", limiter =>
    {
        limiter.PermitLimit = aiRpm;
        limiter.Window = TimeSpan.FromMinutes(1);
        limiter.QueueLimit = 0;
    });
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/json; charset=utf-8";
        var error = new ErrorResponse
        {
            Code = "RATE_LIMIT_EXCEEDED",
            Message = $"Hệ thống AI giới hạn tối đa {aiRpm} lượt/phút để tránh quá tải API key. Vui lòng thử lại sau ít giây.",
            TraceId = context.HttpContext.TraceIdentifier
        };
        string json = JsonSerializer.Serialize(error, new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        });
        await context.HttpContext.Response.WriteAsync(json, token);
    };
});

var app = builder.Build();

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

// Must be first so every downstream middleware and controller is protected.
app.UseMiddleware<GlobalExceptionMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseCors("Frontend");
app.UseRateLimiter();
app.UseAuthorization();

app.MapControllers();
// /health: the API process is running (does not touch the database).
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = check => false });

// /health/ready: the API can also reach the database.
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") });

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
