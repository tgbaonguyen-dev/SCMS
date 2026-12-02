using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Mvc;
using SCMS.Api.Auth;
using SCMS.Api.Middleware;
using SCMS.Business;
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

var app = builder.Build();

// Must be first so every downstream middleware and controller is protected.
app.UseMiddleware<GlobalExceptionMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseCors("Frontend");
app.UseAuthorization();

app.MapControllers();
// /health: the API process is running (does not touch the database).
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = check => false });

// /health/ready: the API can also reach the database.
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") });

app.Run();

/// <summary>Entry point, exposed for integration tests.</summary>
public partial class Program;
