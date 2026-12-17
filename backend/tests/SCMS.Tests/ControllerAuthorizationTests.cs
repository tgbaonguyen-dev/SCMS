using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Microsoft.AspNetCore.Mvc.Testing;
using SCMS.Api.Auth;
using SCMS.Api.Controllers.Identity;
using SCMS.Api.Controllers.Payments;
using SCMS.Api.Controllers.Public;
using SCMS.Business.Services.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public partial class ControllerAuthorizationTests :
    IClassFixture<WebApplicationFactory<Program>>,
    IClassFixture<AuthPostgresFixture>
{
    private const string _password = "Passphrase12";
    private readonly HttpClient _anonymousClient;
    private readonly AuthPostgresFixture _pgFixture;

    public ControllerAuthorizationTests(
        WebApplicationFactory<Program> factory,
        AuthPostgresFixture pgFixture)
    {
        _anonymousClient = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost")
        });
        _pgFixture = pgFixture;
    }

    [Fact]
    public void EveryApiControllerActionExplicitlyRequiresAuthOrAllowAnonymous()
    {
        Type[] controllers = typeof(Program).Assembly
            .GetTypes()
            .Where(t => !t.IsAbstract && t.GetCustomAttribute<ApiControllerAttribute>() != null)
            .ToArray();

        Assert.NotEmpty(controllers);

        HashSet<Type> allowedPublicControllers =
        [
            typeof(PublicPortalController),
            typeof(PublicMembershipPlansController)
        ];

        HashSet<string> allowedPublicAuthActions =
        [
            nameof(AuthController.SendRegistrationOtp),
            nameof(AuthController.VerifyRegistrationOtp),
            nameof(AuthController.Register),
            nameof(AuthController.SendActivationOtp),
            nameof(AuthController.VerifyActivationOtp),
            nameof(AuthController.Activate),
            nameof(AuthController.Login),
            nameof(AuthController.Refresh),
            nameof(AuthController.SendResetOtp),
            nameof(AuthController.VerifyResetOtp),
            nameof(AuthController.ResetPassword)
        ];

        foreach (Type controller in controllers)
        {
            bool classHasAuthorize = controller.GetCustomAttributes<AuthorizeAttribute>(inherit: true).Any();
            bool classHasAllowAnonymous = controller.GetCustomAttributes<AllowAnonymousAttribute>(inherit: true).Any();

            MethodInfo[] actions = controller
                .GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(m => m.GetCustomAttributes<HttpMethodAttribute>(inherit: true).Any())
                .ToArray();

            foreach (MethodInfo action in actions)
            {
                bool actionHasAuthorize = action.GetCustomAttributes<AuthorizeAttribute>(inherit: true).Any();
                bool actionHasAllowAnonymous = action.GetCustomAttributes<AllowAnonymousAttribute>(inherit: true).Any();

                Assert.True(
                    classHasAuthorize || classHasAllowAnonymous || actionHasAuthorize || actionHasAllowAnonymous,
                    $"Unprotected action found: {controller.Name}.{action.Name}");

                bool isPublic = classHasAllowAnonymous || actionHasAllowAnonymous;
                if (isPublic)
                {
                    bool expectedPublic = allowedPublicControllers.Contains(controller)
                        || (controller == typeof(AuthController) && allowedPublicAuthActions.Contains(action.Name))
                        || (controller == typeof(VietQrWebhooksController) && action.Name == nameof(VietQrWebhooksController.Receive));
                    Assert.True(expectedPublic, $"Unexpected [AllowAnonymous] on {controller.Name}.{action.Name}");
                }
            }
        }
    }

    [Fact]
    public void HttpCurrentUserAccessorIgnoresDevHeadersAndNeverDefaultsToManager()
    {
        var context = new DefaultHttpContext();
        context.Request.Headers["X-Dev-User-Id"] = "1";
        context.Request.Headers["X-Dev-User-Role"] = "MANAGER";

        var accessor = new HttpCurrentUserAccessor(new HttpContextAccessor { HttpContext = context });

        Assert.False(accessor.IsAuthenticated);
        Assert.Equal(0, accessor.UserId);
        Assert.Equal(string.Empty, accessor.RoleCode);
    }

    [Theory]
    [InlineData("GET", "/api/audit-logs")]
    [InlineData("GET", "/api/system-settings")]
    [InlineData("PUT", "/api/system-settings")]
    [InlineData("GET", "/api/permissions/matrix")]
    [InlineData("GET", "/api/sports")]
    [InlineData("POST", "/api/sports")]
    [InlineData("GET", "/api/classes")]
    [InlineData("GET", "/api/sessions")]
    [InlineData("GET", "/api/memberships/me")]
    [InlineData("GET", "/api/membership-plans")]
    [InlineData("GET", "/api/check-ins")]
    [InlineData("GET", "/api/support-tickets")]
    [InlineData("GET", "/api/notifications/me")]
    [InlineData("GET", "/api/members/me/profile")]
    [InlineData("GET", "/api/members/me/dashboard")]
    [InlineData("GET", "/api/reviews")]
    [InlineData("GET", "/api/ai/recommendations/quota")]
    public async Task ProtectedEndpointsRejectUnauthenticatedRequestsEvenWithForgedDevHeaders(string method, string path)
    {
        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        request.Headers.Add("X-Dev-User-Id", "1");
        request.Headers.Add("X-Dev-User-Role", "MANAGER");
        if (method == "POST")
        {
            request.Content = JsonContent.Create(new { name = "Unauthorized" });
        }

        using HttpResponseMessage response = await _anonymousClient.SendAsync(request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [PostgresFact]
    public async Task RoleBasedAuthorizationBlocksUnauthorizedRolesAndAllowsValidRoles()
    {
        string managerToken = await SeedAndLoginAsync("rbac.manager@example.test", RoleCodes.Manager, 1);
        string coachToken = await SeedAndLoginAsync("rbac.coach@example.test", RoleCodes.Coach, 2);
        string memberToken = await SeedAndLoginAsync("rbac.member@example.test", RoleCodes.Member, 3);
        string receptionistToken = await SeedAndLoginAsync("rbac.receptionist@example.test", RoleCodes.Receptionist, 4);

        int coachId = await _pgFixture.CountAsync("SELECT id FROM users WHERE email = 'rbac.coach@example.test'");
        string profile = $"/api/coaches/{coachId}/profile";
        var changes = new { bio = "Manager update", yearsExperience = 7, certifications = new[] { "Yoga" } };
        foreach (string token in new[] { coachToken, memberToken, receptionistToken })
        {
            await AssertStatusAsync(HttpMethod.Get, profile, token, HttpStatusCode.Forbidden);
            await AssertStatusAsync(HttpMethod.Put, profile, token, HttpStatusCode.Forbidden, changes);
        }

        await AssertStatusAsync(HttpMethod.Get, profile, managerToken, HttpStatusCode.OK);
        await AssertStatusAsync(HttpMethod.Put, profile, managerToken, HttpStatusCode.OK, changes);
        Assert.Equal(1, await _pgFixture.CountAsync($"SELECT count(*) FROM coach_profiles WHERE user_id = {coachId} AND bio = 'Manager update'"));
        await AssertStatusAsync(HttpMethod.Get, $"/api/coaches/{coachId}/reviews/summary", managerToken, HttpStatusCode.OK);
        await AssertStatusAsync(HttpMethod.Get, $"/api/coaches/{coachId}/reviews/summary", coachToken, HttpStatusCode.Forbidden);

        // MEMBER cannot access Manager / Receptionist / Coach endpoints.
        await AssertStatusAsync(HttpMethod.Post, "/api/sports", memberToken, HttpStatusCode.Forbidden, new { name = "Golf" });
        await AssertStatusAsync(HttpMethod.Get, "/api/classes", memberToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/sessions", memberToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/membership-plans", memberToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/check-ins", memberToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/reviews", memberToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/ai/recommendations/quota", memberToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/coaches/me/schedule", memberToken, HttpStatusCode.Forbidden);

        // RECEPTIONIST cannot access Manager-only, Health, Coach AI, or Member-self endpoints.
        await AssertStatusAsync(HttpMethod.Get, "/api/sessions/1/attendances", receptionistToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Put, "/api/sessions/1/attendances", receptionistToken, HttpStatusCode.Forbidden, new { items = Array.Empty<object>() });
        await AssertStatusAsync(HttpMethod.Post, "/api/sports", receptionistToken, HttpStatusCode.Forbidden, new { name = "Golf" });
        await AssertStatusAsync(HttpMethod.Get, "/api/ai/recommendations/quota", receptionistToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/members/1/body-measurements", receptionistToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/memberships/me", receptionistToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/reviews", receptionistToken, HttpStatusCode.Forbidden);

        // COACH cannot access Manager-only, Receptionist check-in/plan/ticket-status, or non-FACILITY ticket creation.
        await AssertStatusAsync(HttpMethod.Post, "/api/sports", coachToken, HttpStatusCode.Forbidden, new { name = "Golf" });
        await AssertStatusAsync(HttpMethod.Get, "/api/check-ins", coachToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Get, "/api/membership-plans", coachToken, HttpStatusCode.Forbidden);
        await AssertStatusAsync(HttpMethod.Patch, "/api/support-tickets/1/status", coachToken, HttpStatusCode.Forbidden, new { status = "RESOLVED" });
        await AssertStatusAsync(
            HttpMethod.Post,
            "/api/support-tickets",
            coachToken,
            HttpStatusCode.Forbidden,
            new { category = "OTHER", title = "Not facility", content = "Should be forbidden for coach" });

        // Authorized roles still succeed on their legitimate endpoints.
        await AssertStatusAsync(HttpMethod.Get, "/api/memberships/me", memberToken, HttpStatusCode.OK);
        await AssertStatusAsync(HttpMethod.Get, "/api/ai/recommendations/quota", coachToken, HttpStatusCode.OK);
        await AssertStatusAsync(HttpMethod.Get, "/api/membership-plans", receptionistToken, HttpStatusCode.OK);
        await AssertStatusAsync(HttpMethod.Get, "/api/reviews", managerToken, HttpStatusCode.OK);
    }

    [PostgresFact]
    public async Task ManagerCanReadChangeAndRestoreRolePermissions()
    {
        const string path = "/api/permissions/roles/COACH";
        string manager = await SeedAndLoginAsync("matrix.manager@example.test", RoleCodes.Manager, 1);
        string coach = await SeedAndLoginAsync("matrix.coach@example.test", RoleCodes.Coach, 2);
        using var read = new HttpRequestMessage(HttpMethod.Get, "/api/permissions/matrix");
        read.Headers.Authorization = new AuthenticationHeaderValue("Bearer", manager);
        using var response = await _pgFixture.Client.SendAsync(read);
        response.EnsureSuccessStatusCode();
        var matrix = await response.Content.ReadFromJsonAsync<List<PermissionMatrixRow>>();
        Assert.Equal(33, matrix!.Count);
        Assert.DoesNotContain(matrix, row => row.Code == "attendance.on_behalf");
        Assert.True(matrix.Single(r => r.Code == "attendance.own").Roles["COACH"].IsCore);
        Assert.False(matrix.Single(r => r.Code == "member.view").Roles.ContainsKey("COACH"));
        var defaults = matrix.Where(r => r.Roles.TryGetValue("COACH", out var cell) && cell.IsDefault)
            .Select(r => r.Code).ToArray();
        await AssertStatusAsync(HttpMethod.Put, path, manager, HttpStatusCode.BadRequest,
            new { enabledPermissionCodes = defaults.Append("coach_profile.edit_own") });
        var update = new { enabledPermissionCodes = defaults.Append("report.class") };
        await AssertStatusAsync(HttpMethod.Put, path, coach, HttpStatusCode.Forbidden, update);
        await AssertStatusAsync(HttpMethod.Put, "/api/permissions/roles/MANAGER", manager, HttpStatusCode.BadRequest, update);
        await AssertStatusAsync(HttpMethod.Put, path, manager, HttpStatusCode.BadRequest,
            new { enabledPermissionCodes = defaults.Where(code => code != "attendance.own") });
        await AssertStatusAsync(HttpMethod.Put, path, manager, HttpStatusCode.BadRequest,
            new { enabledPermissionCodes = defaults.Where(code => code != "health.view") });
        await AssertStatusAsync(HttpMethod.Put, path, manager, HttpStatusCode.BadRequest,
            new { enabledPermissionCodes = defaults.Append("member.view") });

        await AssertStatusAsync(HttpMethod.Put, path, manager, HttpStatusCode.OK, update);
        await AssertStatusAsync(HttpMethod.Put, path, manager, HttpStatusCode.OK, update);
        await AssertStatusAsync(HttpMethod.Get, "/api/reports/classes", coach, HttpStatusCode.OK);
        await AssertStatusAsync(HttpMethod.Post, path + "/reset-defaults", manager, HttpStatusCode.OK);
        await AssertStatusAsync(HttpMethod.Get, "/api/reports/classes", coach, HttpStatusCode.Forbidden);
        int auditCount = await _pgFixture.CountAsync(
            "SELECT count(*) FROM audit_logs WHERE action = 'UPDATE_ROLE_PERMISSIONS' AND entity_code = 'COACH'");
        Assert.Equal(2, auditCount);
    }

    [PostgresFact]
    public async Task DynamicRequirePermissionEnforcesAndInvalidatesCacheImmediately()
    {
        string manager = await SeedAndLoginAsync("dynrbac.manager@example.test", RoleCodes.Manager, 1);
        string coach = await SeedAndLoginAsync("dynrbac.coach@example.test", RoleCodes.Coach, 2);
        string member = await SeedAndLoginAsync("dynrbac.member@example.test", RoleCodes.Member, 3);
        string receptionist = await SeedAndLoginAsync("dynrbac.reception@example.test", RoleCodes.Receptionist, 4);

        using var matrixReq = new HttpRequestMessage(HttpMethod.Get, "/api/permissions/matrix");
        matrixReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", manager);
        using var matrixRes = await _pgFixture.Client.SendAsync(matrixReq);
        matrixRes.EnsureSuccessStatusCode();
        List<PermissionMatrixRow> matrix = (await matrixRes.Content.ReadFromJsonAsync<List<PermissionMatrixRow>>())!;

        Assert.DoesNotContain(matrix, row => row.Code == "coach_profile.edit_own");
        string[] coachDefaults = matrix
            .Where(r => r.Roles.TryGetValue(RoleCodes.Coach, out var cell) && cell.IsDefault)
            .Select(r => r.Code)
            .ToArray();
        string[] receptionDefaults = matrix
            .Where(r => r.Roles.TryGetValue(RoleCodes.Receptionist, out var cell) && cell.IsDefault)
            .Select(r => r.Code)
            .ToArray();

        try
        {
            // 1. Default permissions allow Coach on AI, schedule, and review summary; Member stays blocked on staff endpoints.
            await AssertStatusAsync(HttpMethod.Get, "/api/ai/recommendations/quota", coach, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/sessions", coach, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/coaches/me/reviews/summary", coach, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/ai/recommendations/quota", member, HttpStatusCode.Forbidden);
            await AssertStatusAsync(HttpMethod.Get, "/api/check-ins", member, HttpStatusCode.Forbidden);
            await AssertStatusAsync(HttpMethod.Get, "/api/membership-plans", member, HttpStatusCode.Forbidden);
            await AssertStatusAsync(HttpMethod.Get, "/api/sessions", member, HttpStatusCode.Forbidden);
            await AssertStatusAsync(HttpMethod.Get, "/api/support-tickets", member, HttpStatusCode.OK);

            // 2. Disable Coach permissions -> same active JWT immediately gets 403 (cache invalidated).
            string[] coachReduced = coachDefaults
                .Where(c => c != "ai.recommend" && c != "schedule.view_all" && c != "review.view_own")
                .ToArray();
            await AssertStatusAsync(HttpMethod.Put, "/api/permissions/roles/COACH", manager, HttpStatusCode.OK,
                new { enabledPermissionCodes = coachReduced });

            await AssertStatusAsync(HttpMethod.Get, "/api/ai/recommendations/quota", coach, HttpStatusCode.Forbidden);
            // D04: Coach always views only their own schedule regardless of schedule.view_all.
            await AssertStatusAsync(HttpMethod.Get, "/api/sessions", coach, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/coaches/me/reviews/summary", coach, HttpStatusCode.Forbidden);
            await AssertStatusAsync(HttpMethod.Put, "/api/coaches/99999/profile", coach, HttpStatusCode.Forbidden,
                new { bio = "Updated bio" });

            // Reset Coach defaults -> same JWT immediately regains 200.
            await AssertStatusAsync(HttpMethod.Post, "/api/permissions/roles/COACH/reset-defaults", manager, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/ai/recommendations/quota", coach, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/sessions", coach, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/coaches/me/reviews/summary", coach, HttpStatusCode.OK);

            // 3. Default Receptionist: membership.sell & ticket.handle ON, membership.adjust OFF.
            await AssertStatusAsync(HttpMethod.Get, "/api/membership-plans", receptionist, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/support-tickets", receptionist, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Post, "/api/memberships/99999/adjust-days", receptionist, HttpStatusCode.Forbidden,
                new { addedDays = 5, reason = "Test compensation" });

            // Toggle Receptionist: disable membership.sell & ticket.handle, enable membership.adjust.
            string[] receptionUpdated = receptionDefaults
                .Where(c => c != "membership.sell" && c != "ticket.handle")
                .Append("membership.adjust")
                .ToArray();
            await AssertStatusAsync(HttpMethod.Put, "/api/permissions/roles/RECEPTIONIST", manager, HttpStatusCode.OK,
                new { enabledPermissionCodes = receptionUpdated });

            await AssertStatusAsync(HttpMethod.Get, "/api/membership-plans", receptionist, HttpStatusCode.Forbidden);
            await AssertStatusAsync(HttpMethod.Get, "/api/support-tickets", receptionist, HttpStatusCode.Forbidden);
            // Passes authorization now and reaches service lookup (404 NotFound for missing membership id).
            await AssertStatusAsync(HttpMethod.Post, "/api/memberships/99999/adjust-days", receptionist, HttpStatusCode.NotFound,
                new { addedDays = 5, reason = "Test compensation" });

            // Reset Receptionist defaults -> restored immediately.
            await AssertStatusAsync(HttpMethod.Post, "/api/permissions/roles/RECEPTIONIST/reset-defaults", manager, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/membership-plans", receptionist, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Get, "/api/support-tickets", receptionist, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Post, "/api/memberships/99999/adjust-days", receptionist, HttpStatusCode.Forbidden,
                new { addedDays = 5, reason = "Test compensation" });
        }
        finally
        {
            await AssertStatusAsync(HttpMethod.Post, "/api/permissions/roles/COACH/reset-defaults", manager, HttpStatusCode.OK);
            await AssertStatusAsync(HttpMethod.Post, "/api/permissions/roles/RECEPTIONIST/reset-defaults", manager, HttpStatusCode.OK);
        }
    }

    private async Task<string> SeedAndLoginAsync(string email, string roleCode, short roleId)
    {
        var hasher = new AuthPasswordHasher();
        var tempUser = new User { Email = email, FullName = roleCode };
        string hash = hasher.Hash(tempUser, _password);

        await _pgFixture.ExecuteAsync(
            """
            INSERT INTO users (email, password_hash, full_name, role_id, status, must_change_password)
            VALUES (@email, @hash, @name, @roleId, 'ACTIVE', FALSE)
            """,
            ("email", email),
            ("hash", hash),
            ("name", $"Test {roleCode}"),
            ("roleId", roleId));

        using HttpResponseMessage response = await _pgFixture.Client.PostAsJsonAsync(
            "/api/auth/login",
            new { email, password = _password });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement session = await response.Content.ReadFromJsonAsync<JsonElement>();
        return session.GetProperty("accessToken").GetString()!;
    }

    private async Task AssertStatusAsync(
        HttpMethod method,
        string path,
        string bearerToken,
        HttpStatusCode expected,
        object? body = null)
    {
        using var request = new HttpRequestMessage(method, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearerToken);
        if (body != null)
        {
            request.Content = JsonContent.Create(body);
        }

        using HttpResponseMessage response = await _pgFixture.Client.SendAsync(request);
        Assert.Equal(expected, response.StatusCode);
    }
}
