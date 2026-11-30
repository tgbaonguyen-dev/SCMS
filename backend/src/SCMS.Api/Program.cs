using SCMS.Business;

var builder = WebApplication.CreateBuilder(args);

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
app.MapHealthChecks("/health");

app.Run();

/// <summary>Entry point, exposed for integration tests.</summary>
public partial class Program;
