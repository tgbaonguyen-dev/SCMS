using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace SCMS.Tests;

public class AuthEndpointTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public AuthEndpointTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost")
        });
    }

    [Fact]
    public async Task RegisterSendOtpRejectsIncompleteProfileBeforeAccessingDatabase()
    {
        using var response = await _client.PostAsJsonAsync("/api/auth/register/send-otp",
            new { email = "member@example.test" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var error = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("VALIDATION_ERROR", error.GetProperty("code").GetString());
        Assert.True(error.GetProperty("errors").TryGetProperty("fullName", out _));
    }

    [Fact]
    public async Task ChangePasswordRequiresAnAuthenticatedSession()
    {
        using var response = await _client.PostAsJsonAsync("/api/auth/change-password",
            new { currentPassword = "Password12", newPassword = "Password34", confirmPassword = "Password34" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        var error = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("UNAUTHORIZED", error.GetProperty("code").GetString());
    }

    [Fact]
    public async Task OpenApiDocumentsTheThreeOtpVerificationRoutes()
    {
        var document = await _client.GetFromJsonAsync<JsonElement>("/openapi/v1.json");
        var paths = document.GetProperty("paths");
        foreach (string flow in new[] { "register", "activate", "forgot-password" })
        {
            Assert.True(paths.GetProperty($"/api/auth/{flow}/verify-otp").TryGetProperty("post", out _));
        }
    }

    [Fact]
    public async Task SwaggerServesTheDevelopmentUi()
    {
        string page = await _client.GetStringAsync("/swagger");

        Assert.Contains("swagger-ui-bundle.js", page, StringComparison.Ordinal);
    }

    [Fact]
    public async Task OpenApiRequiresBearerForProtectedAuthRequestsOnly()
    {
        var document = await _client.GetFromJsonAsync<JsonElement>("/openapi/v1.json");
        var bearer = document.GetProperty("components").GetProperty("securitySchemes").GetProperty("Bearer");
        Assert.Equal("http", bearer.GetProperty("type").GetString());
        Assert.Equal("bearer", bearer.GetProperty("scheme").GetString());

        var paths = document.GetProperty("paths");
        Assert.True(paths.GetProperty("/api/auth/me").GetProperty("get").GetProperty("security")[0]
            .TryGetProperty("Bearer", out _));
        Assert.True(paths.GetProperty("/api/auth/change-password").GetProperty("post").GetProperty("security")[0]
            .TryGetProperty("Bearer", out _));
        Assert.True(paths.GetProperty("/api/auth/logout").GetProperty("post").GetProperty("security")[0]
            .TryGetProperty("Bearer", out _));
        Assert.False(paths.GetProperty("/api/auth/login").GetProperty("post").TryGetProperty("security", out _));
        Assert.False(paths.GetProperty("/api/auth/register/send-otp").GetProperty("post").TryGetProperty("security", out _));
    }
}
