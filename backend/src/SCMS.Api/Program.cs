using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Mvc;
using SCMS.Api.Authentication;
using SCMS.Api.Email;
using SCMS.Api.Middleware;
using SCMS.Api.OpenApi;
using SCMS.Business;

var builder = WebApplication.CreateBuilder(args);

// Personal settings for this machine (git-ignored). Values here override
// appsettings.json and appsettings.Development.json.
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true);

builder.Services.AddBusiness(builder.Configuration);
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
builder.Services.AddApiDocumentation();
builder.Services.AddHealthChecks();

var app = builder.Build();

// Must be first so every downstream middleware and controller is protected.
app.UseMiddleware<GlobalExceptionMiddleware>();
app.UseHttpsRedirection();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("../openapi/v1.json", "SCMS API v1");
    });
}

app.UseCors("Frontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseMiddleware<TemporaryPasswordMiddleware>();
app.UseAuthorization();

app.MapControllers();
// /health: the API process is running (does not touch the database).
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = check => false }).AllowAnonymous();

// /health/ready: the API can also reach the database.
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") }).AllowAnonymous();

app.Run();

/// <summary>Entry point, exposed for integration tests.</summary>
public partial class Program;
