using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace SCMS.Tests;

public partial class ControllerAuthorizationTests
{
    [PostgresFact]
    public async Task AuditSearchUsesVietnamDatesAndReturnsMatchingDetail()
    {
        string token = await SeedAndLoginAsync("audit.manager@example.test", "MANAGER", 1);
        await _pgFixture.ExecuteAsync("""
            INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, entity_code, created_at, new_values)
            SELECT id, 'PAYMENT_CASH', 'ORDER', '123', 'DH00123', ts, '{"amount":150}'::jsonb
            FROM users CROSS JOIN (VALUES ('2025-01-01 16:59Z'::timestamptz), ('2025-01-01 17:00Z')) dates(ts)
            WHERE email = 'audit.manager@example.test'
            """);
        using HttpClient client = _pgFixture.CreateIsolatedClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        string query = "/api/audit-logs?fromDate=2025-01-02&toDate=2025-01-02&actorId=audit.manager&entityId=DH00123&actionGroup=PAYMENTS";
        JsonElement page = await client.GetFromJsonAsync<JsonElement>(query);
        Assert.Equal(1, page.GetProperty("totalCount").GetInt32());
        JsonElement row = Assert.Single(page.GetProperty("items").EnumerateArray());
        Assert.Equal("MANAGER", row.GetProperty("actorRole").GetString());
        Assert.Equal(150, row.GetProperty("newValues").GetProperty("amount").GetInt32());
        using var invalid = await client.GetAsync("/api/audit-logs?fromDate=2025-01-03&toDate=2025-01-02");
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
    }

    [PostgresFact]
    public async Task SettingsUpdateValidatesAuditsAndRejectsStaleGroup()
    {
        string token = await SeedAndLoginAsync("settings.manager@example.test", "MANAGER", 1);
        using HttpClient client = _pgFixture.CreateIsolatedClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        const string path = "/api/system-settings";
        const string key = "auth.otp_expiry_minutes";
        JsonElement[] settings = (await client.GetFromJsonAsync<JsonElement[]>(path))!;
        JsonElement otp = Assert.Single(settings, item => item.GetProperty("key").GetString() == key);
        JsonElement version = otp.GetProperty("rowVersion");
        Assert.Equal(30, otp.GetProperty("max").GetInt32());
        async Task<HttpStatusCode> Save(string name, string value)
        {
            using var result = await client.PutAsJsonAsync(path, new { items = new[] { new { key = name, value, rowVersion = version } } });
            return result.StatusCode;
        }
        Assert.Equal(HttpStatusCode.BadRequest, await Save(key, "31"));
        Assert.Equal(HttpStatusCode.OK, await Save(key, "9"));
        Assert.Equal(HttpStatusCode.Conflict, await Save("auth.otp_max_attempts", "6"));
        JsonElement audit = await client.GetFromJsonAsync<JsonElement>("/api/audit-logs?action=SYSTEM_SETTING_UPDATED&entityId=" + key);
        JsonElement entry = Assert.Single(audit.GetProperty("items").EnumerateArray());
        Assert.Equal("5", entry.GetProperty("oldValues").GetProperty(key).GetString());
        Assert.Equal("9", entry.GetProperty("newValues").GetProperty(key).GetString());
        JsonElement hours = Assert.Single(settings, item => item.GetProperty("key").GetString() == "center.opening_hours");
        using var invalidHours = await client.PutAsJsonAsync(path, new { items = new[] { new { key = "center.opening_hours", value = "[]", rowVersion = hours.GetProperty("rowVersion") } } });
        Assert.Equal(HttpStatusCode.BadRequest, invalidHours.StatusCode);
    }

    [PostgresFact]
    public async Task OpeningHoursAreAtomicAndVisibleOnThePublicPortal()
    {
        string token = await SeedAndLoginAsync("hours.manager@example.test", "MANAGER", 1);
        using var client = _pgFixture.CreateIsolatedClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        const string path = "/api/system-settings";
        var settings = (await client.GetFromJsonAsync<JsonElement[]>(path))!;
        var hours = settings.Single(row => row.GetProperty("key").GetString() == "center.opening_hours");
        var version = hours.GetProperty("rowVersion");
        var week = Enumerable.Range(1, 7).Select(day => new { day, open = "08:00", close = "18:30", closed = day == 7 });
        var edit = new { key = "center.opening_hours", value = JsonSerializer.Serialize(week), rowVersion = version };
        var invalid = new { key = "training.attendance_cutoff_time", value = "25:00", rowVersion = version };
        using var rejected = await client.PutAsJsonAsync(path, new { items = new[] { edit, invalid } });
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);
        Assert.Equal(0, await _pgFixture.CountAsync("SELECT count(*) FROM audit_logs WHERE entity_id = 'center.opening_hours'"));
        using var saved = await client.PutAsJsonAsync(path, new { items = new[] { edit } });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var publicHours = (await _pgFixture.Client.GetFromJsonAsync<JsonElement[]>("/api/public/opening-hours"))!;
        Assert.Equal("18:30", publicHours[0].GetProperty("close").GetString());
        Assert.True(publicHours[6].GetProperty("closed").GetBoolean());
    }

    [PostgresFact]
    public async Task ConcurrentEditsToSiblingSettingsHaveOneWinner()
    {
        string token = await SeedAndLoginAsync("parallel.manager@example.test", "MANAGER", 1);
        using var client = _pgFixture.CreateIsolatedClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        const string path = "/api/system-settings";
        var settings = (await client.GetFromJsonAsync<JsonElement[]>(path))!;
        var payment = settings.Where(row => row.GetProperty("groupName").GetString() == "Thanh toán").ToList();
        Assert.Equal(2, payment.Count);
        var writes = payment.Select(row => client.PutAsJsonAsync(path, new
        {
            items = new[] { new
        {
            key = row.GetProperty("key"), value = "17", rowVersion = row.GetProperty("rowVersion")
        } }
        }));
        var responses = await Task.WhenAll(writes);
        Assert.Single(responses, response => response.StatusCode == HttpStatusCode.OK);
        Assert.Single(responses, response => response.StatusCode == HttpStatusCode.Conflict);
        foreach (var response in responses) response.Dispose();
        Assert.Equal(1, await _pgFixture.CountAsync("SELECT count(*) FROM audit_logs WHERE entity_id LIKE 'payment.%' AND action = 'SYSTEM_SETTING_UPDATED'"));
    }

    [PostgresFact]
    public async Task StaffCannotReadAuditOrManageSettings()
    {
        string token = await SeedAndLoginAsync("audit.coach@example.test", "COACH", 2);
        await AssertStatusAsync(HttpMethod.Get, "/api/audit-logs", token, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/system-settings", token, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Put, "/api/system-settings", token, HttpStatusCode.Forbidden, new { items = Array.Empty<object>() });
    }
}
