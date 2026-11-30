using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using SCMS.Business;

var builder = WebApplication.CreateBuilder(args);

// Personal settings for this machine (git-ignored). Values here override
// appsettings.json and appsettings.Development.json.
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true);

builder.Services.AddBusiness(builder.Configuration);

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseAuthorization();

app.MapControllers();
// /health: the API process is running (does not touch the database).
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = check => false });

// /health/ready: the API can also reach the database.
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") });

app.Run();

/// <summary>Entry point, exposed for integration tests.</summary>
public partial class Program;
