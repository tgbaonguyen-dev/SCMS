using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace SCMS.Tests;

public class AuthPostgresTests : IClassFixture<AuthPostgresFixture>
{
    private const string _password = "Passphrase12";
    private const string _newPassword = "Passphrase34";
    private readonly AuthPostgresFixture _fixture;

    public AuthPostgresTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [PostgresFact]
    public async Task RegistrationVerifiesEmailAndConsumesProofOnlyOnce()
    {
        const string email = "register@example.test";
        string proof = await StartRegistrationAsync(email);
        var registration = new
        {
            verificationToken = proof,
            fullName = "Nguyễn Thị Lan",
            dateOfBirth = "2001-03-15",
            gender = "FEMALE",
            password = _password,
            confirmPassword = _password
        };

        var results = await Task.WhenAll(
            PostAsync("register/complete", registration),
            PostAsync("register/complete", registration));
        using var created = Assert.Single(results, r => r.StatusCode == HttpStatusCode.Created);
        using var replay = Assert.Single(results, r => r.StatusCode == HttpStatusCode.BadRequest);
        Assert.Equal("VERIFICATION_TOKEN_INVALID", (await ReadAsync(replay)).GetProperty("code").GetString());

        var session = await ReadAsync(created);
        var user = session.GetProperty("user");
        Assert.Equal(email, user.GetProperty("email").GetString());
        Assert.Matches(@"^M[0-9]{6}$", user.GetProperty("memberCode").GetString()!);
        using var me = await GetMeAsync(session);
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);

        using var login = await PostAsync("login", new { email = "REGISTER@EXAMPLE.TEST", password = _password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);

        using var duplicate = await PostAsync("register/send-otp", Profile("REGISTER@EXAMPLE.TEST"));
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    [PostgresFact]
    public async Task WrongOtpCountsDownAndFifthFailureInvalidatesCode()
    {
        const string email = "attempt@example.test";
        using var sent = await PostAsync("register/send-otp", Profile(email));
        Assert.Equal(HttpStatusCode.OK, sent.StatusCode);
        string otp = _fixture.ReadOtp(email);
        string wrongOtp = otp == "111111" ? "222222" : "111111";

        using var resend = await PostAsync("register/send-otp", Profile(email));
        Assert.Equal("OTP_RESEND_COOLDOWN", (await ReadAsync(resend)).GetProperty("code").GetString());

        for (int remaining = 4; remaining >= 0; remaining--)
        {
            using var attempt = await PostAsync("register/verify-otp", new { email, otpCode = wrongOtp });
            Assert.Equal(HttpStatusCode.BadRequest, attempt.StatusCode);
            Assert.Equal(remaining, (await ReadAsync(attempt)).GetProperty("attemptsRemaining").GetInt32());
        }

        using var invalidated = await PostAsync("register/verify-otp", new { email, otpCode = otp });
        Assert.Equal("OTP_MAX_ATTEMPTS", (await ReadAsync(invalidated)).GetProperty("code").GetString());
    }

    [PostgresFact]
    public async Task ExpiredAndReplacedOtpCannotBeUsed()
    {
        const string email = "expired@example.test";
        using var first = await PostAsync("register/send-otp", Profile(email));
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        string firstCode = _fixture.ReadOtp(email);
        await _fixture.ExecuteAsync(
            "UPDATE otp_codes SET created_at = now() - interval '6 min', expires_at = now() - interval '1 min' WHERE email = @email",
            ("email", email));

        using var expired = await PostAsync("register/verify-otp", new { email, otpCode = firstCode });
        Assert.Equal("OTP_EXPIRED", (await ReadAsync(expired)).GetProperty("code").GetString());

        using var second = await PostAsync("register/send-otp", Profile(email));
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        string secondCode = _fixture.ReadOtp(email);
        using var verified = await PostAsync("register/verify-otp", new { email, otpCode = secondCode });
        Assert.Equal(HttpStatusCode.OK, verified.StatusCode);
        string staleProof = (await ReadAsync(verified)).GetProperty("verificationToken").GetString()!;

        await _fixture.ExecuteAsync("UPDATE otp_codes SET created_at = now() - interval '61 sec' WHERE email = @email",
            ("email", email));
        using var third = await PostAsync("register/send-otp", Profile(email));
        Assert.Equal(HttpStatusCode.OK, third.StatusCode);
        using var stale = await CompleteRegistrationAsync(staleProof);
        Assert.Equal("VERIFICATION_TOKEN_INVALID", (await ReadAsync(stale)).GetProperty("code").GetString());
    }

    [PostgresFact]
    public async Task ChangeThenResetPasswordRevokesTheRequiredSessions()
    {
        const string email = "password@example.test";
        using var registering = await CompleteRegistrationAsync(await StartRegistrationAsync(email));
        var firstSession = await ReadAsync(registering);
        using var login = await PostAsync("login", new { email, password = _password });
        var secondSession = await ReadAsync(login);

        using var changed = await PostAsync("change-password",
            new { currentPassword = _password, newPassword = _newPassword, confirmPassword = _newPassword }, firstSession);
        Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
        using var firstMe = await GetMeAsync(firstSession);
        using var secondMe = await GetMeAsync(secondSession);
        Assert.Equal(HttpStatusCode.OK, firstMe.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, secondMe.StatusCode);

        using var recovery = await PostAsync("forgot-password/send-otp", new { email });
        Assert.Equal(HttpStatusCode.OK, recovery.StatusCode);
        string otp = _fixture.ReadOtp(email);
        using var verified = await PostAsync("forgot-password/verify-otp", new { email, otpCode = otp });
        Assert.Equal(HttpStatusCode.OK, verified.StatusCode);
        string proof = (await ReadAsync(verified)).GetProperty("verificationToken").GetString()!;

        using var reset = await PostAsync("forgot-password/reset",
            new { verificationToken = proof, newPassword = _password, confirmPassword = _password });
        Assert.Equal(HttpStatusCode.OK, reset.StatusCode);
        using var meAfterReset = await GetMeAsync(firstSession);
        Assert.Equal(HttpStatusCode.Unauthorized, meAfterReset.StatusCode);
        using var loginAfterReset = await PostAsync("login", new { email, password = _password });
        Assert.Equal(HttpStatusCode.OK, loginAfterReset.StatusCode);
    }

    [PostgresFact]
    public async Task RecoveryReturnsTheSameSendResponseForUnknownAndRegisteredEmails()
    {
        const string registered = "recovery@example.test";
        const string unknown = "unknown-recovery@example.test";
        using var registering = await CompleteRegistrationAsync(await StartRegistrationAsync(registered));
        Assert.Equal(HttpStatusCode.Created, registering.StatusCode);

        using var knownResult = await PostAsync("forgot-password/send-otp", new { email = registered });
        using var unknownResult = await PostAsync("forgot-password/send-otp", new { email = unknown });
        Assert.Equal(HttpStatusCode.OK, knownResult.StatusCode);
        Assert.Equal(HttpStatusCode.OK, unknownResult.StatusCode);
        Assert.Equal(await knownResult.Content.ReadAsStringAsync(), await unknownResult.Content.ReadAsStringAsync());
        Assert.Throws<InvalidOperationException>(() => _fixture.ReadOtp(unknown));

        using var invalidOtp = await PostAsync("forgot-password/verify-otp", new { email = unknown, otpCode = "123456" });
        Assert.Equal("OTP_INVALID", (await ReadAsync(invalidOtp)).GetProperty("code").GetString());
    }

    [PostgresFact]
    public async Task RefreshRotatesAndLogoutRevokesOnlyTheCurrentSession()
    {
        const string email = "refresh@example.test";
        using var registering = await CompleteRegistrationAsync(await StartRegistrationAsync(email));
        var initial = await ReadAsync(registering);
        using var login = await PostAsync("login", new { email, password = _password });
        var other = await ReadAsync(login);

        var refresh = new { refreshToken = initial.GetProperty("refreshToken").GetString() };
        using var refreshed = await PostAsync("refresh", refresh);
        Assert.Equal(HttpStatusCode.OK, refreshed.StatusCode);
        var current = await ReadAsync(refreshed);
        using var replay = await PostAsync("refresh", refresh);
        Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);
        using var oldAccess = await GetMeAsync(initial);
        Assert.Equal(HttpStatusCode.Unauthorized, oldAccess.StatusCode);

        var logout = new { refreshToken = current.GetProperty("refreshToken").GetString() };
        using var loggedOut = await PostAsync("logout", logout, current);
        using var alreadyLoggedOut = await PostAsync("logout", logout, current);
        Assert.Equal(HttpStatusCode.NoContent, loggedOut.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, alreadyLoggedOut.StatusCode);
        using var revoked = await GetMeAsync(current);
        using var otherMe = await GetMeAsync(other);
        Assert.Equal(HttpStatusCode.Unauthorized, revoked.StatusCode);
        Assert.Equal(HttpStatusCode.OK, otherMe.StatusCode);
    }

    [PostgresFact]
    public async Task LogoutRevokesTheSameDeviceWhenRefreshFinishesFirst()
    {
        const string email = "logout-refresh@example.test";
        using var registering = await CompleteRegistrationAsync(await StartRegistrationAsync(email));
        var beforeRefresh = await ReadAsync(registering);
        var oldCredentials = new { refreshToken = beforeRefresh.GetProperty("refreshToken").GetString() };
        using var refreshed = await PostAsync("refresh", oldCredentials);
        Assert.Equal(HttpStatusCode.OK, refreshed.StatusCode);
        var afterRefresh = await ReadAsync(refreshed);

        using var loggedOut = await PostAsync("logout", oldCredentials, beforeRefresh);
        Assert.Equal(HttpStatusCode.NoContent, loggedOut.StatusCode);
        using var me = await GetMeAsync(afterRefresh);
        Assert.Equal(HttpStatusCode.Unauthorized, me.StatusCode);
    }

    [PostgresFact]
    public async Task FailedLoginLocksTheAccountOnTheFifthAttempt()
    {
        const string email = "lockout@example.test";
        using var registering = await CompleteRegistrationAsync(await StartRegistrationAsync(email));
        Assert.Equal(HttpStatusCode.Created, registering.StatusCode);

        for (int attempt = 1; attempt <= 5; attempt++)
        {
            using var failed = await PostAsync("login", new { email, password = "WrongPassword12" });
            var expected = attempt == 5 ? HttpStatusCode.Locked : HttpStatusCode.Unauthorized;
            Assert.Equal(expected, failed.StatusCode);
        }

        using var locked = await PostAsync("login", new { email, password = _password });
        Assert.Equal(HttpStatusCode.Locked, locked.StatusCode);
        await _fixture.ExecuteAsync("UPDATE users SET login_locked_until = now() - interval '1 sec' WHERE email = @email",
            ("email", email));
        using var afterLock = await PostAsync("login", new { email, password = _password });
        Assert.Equal(HttpStatusCode.OK, afterLock.StatusCode);
    }

    [PostgresFact]
    public async Task ActivationPreservesTheReceptionistsExistingMemberProfile()
    {
        const string email = "activate@example.test";
        await _fixture.ExecuteAsync(
            """
            WITH new_user AS (
                INSERT INTO users (email, full_name, role_id, status)
                SELECT @email, 'Nguyễn Thị Lan', id, 'PENDING_ACTIVATION' FROM roles WHERE code = 'MEMBER'
                RETURNING id
            )
            INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender)
            SELECT id, 'M998899', '2001-03-15', 'FEMALE' FROM new_user
            """, ("email", email));

        using var sent = await PostAsync("activate/send-otp", new { email });
        Assert.Equal(HttpStatusCode.OK, sent.StatusCode);
        string otp = _fixture.ReadOtp(email);
        using var verified = await PostAsync("activate/verify-otp", new { email, otpCode = otp });
        Assert.Equal(HttpStatusCode.OK, verified.StatusCode);
        string proof = (await ReadAsync(verified)).GetProperty("verificationToken").GetString()!;

        using var completed = await PostAsync("activate/complete",
            new { verificationToken = proof, password = _password, confirmPassword = _password });
        Assert.Equal(HttpStatusCode.OK, completed.StatusCode);
        var user = (await ReadAsync(completed)).GetProperty("user");
        Assert.Equal("M998899", user.GetProperty("memberCode").GetString());
    }

    [PostgresFact]
    public async Task DeskRegistrationCreatesAnActiveMemberWithoutChangingTheReceptionistSession()
    {
        const string email = "desk-member@example.test";
        var receptionist = await CreateDeskActorAsync("desk-staff@example.test", "RECEPTIONIST");
        string proof = await StartRegistrationAsync(email);
        using var created = await RegisterAtDeskAsync(receptionist, email, proof);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var member = await ReadAsync(created);
        int memberId = member.GetProperty("id").GetInt32();
        string memberCode = member.GetProperty("memberCode").GetString()!;
        Assert.Matches(@"^M[0-9]{6}$", memberCode);
        Assert.Equal("ACTIVE", member.GetProperty("status").GetString());
        Assert.False(member.TryGetProperty("accessToken", out _));
        Assert.False(member.TryGetProperty("refreshToken", out _));
        Assert.Equal(0, await _fixture.CountAsync($"SELECT count(*) FROM refresh_tokens WHERE user_id = {memberId}"));
        Assert.Equal(1, await _fixture.CountAsync($"""
            SELECT count(*) FROM users u JOIN member_profiles p ON p.user_id = u.id
            WHERE u.id = {memberId} AND u.status = 'ACTIVE' AND u.password_hash <> '{_password}'
              AND p.member_code = '{memberCode}' AND p.gender = 'FEMALE' AND p.date_of_birth = '2001-03-15'
            """));
        int actorId = receptionist.GetProperty("user").GetProperty("id").GetInt32();
        Assert.Equal(1, await _fixture.CountAsync($"""
            SELECT count(*) FROM audit_logs
            WHERE actor_id = {actorId} AND entity_code = '{memberCode}' AND action = 'MEMBER_REGISTER_ON_BEHALF'
            """));
        using var staffMe = await GetMeAsync(receptionist);
        Assert.Equal(HttpStatusCode.OK, staffMe.StatusCode);
        Assert.Equal(actorId, (await ReadAsync(staffMe)).GetProperty("id").GetInt32());

        using var replay = await RegisterAtDeskAsync(receptionist, email, proof);
        Assert.Equal(HttpStatusCode.BadRequest, replay.StatusCode);
        Assert.Equal("VERIFICATION_TOKEN_INVALID", (await ReadAsync(replay)).GetProperty("code").GetString());
        string temporaryPassword = _fixture.ReadTemporaryPassword(email);
        using var login = await PostAsync("login", new { email, password = temporaryPassword });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var firstLogin = await ReadAsync(login);
        Assert.True(firstLogin.GetProperty("mustChangePassword").GetBoolean());
        var signedInMember = firstLogin.GetProperty("user");
        Assert.Equal("MEMBER", signedInMember.GetProperty("roleCode").GetString());
        Assert.Equal(memberId, signedInMember.GetProperty("id").GetInt32());
        using var blocked = await GetMeAsync(firstLogin);
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        using var change = await PostAsync("change-password", new
        {
            currentPassword = temporaryPassword,
            newPassword = _newPassword,
            confirmPassword = _newPassword
        }, firstLogin);
        Assert.Equal(HttpStatusCode.OK, change.StatusCode);
        using var allowed = await GetMeAsync(firstLogin);
        Assert.Equal(HttpStatusCode.OK, allowed.StatusCode);
    }

    [PostgresFact]
    public async Task DeskRegistrationRequiresProofForTheRequestedEmail()
    {
        const string email = "desk-proof@example.test";
        const string other = "desk-other@example.test";
        var receptionist = await CreateDeskActorAsync("desk-proof-staff@example.test", "RECEPTIONIST");
        string proof = await StartRegistrationAsync(email);
        using var missing = await RegisterAtDeskAsync(receptionist, email, null);
        using var malformed = await RegisterAtDeskAsync(receptionist, email, "invalid");
        using var mismatchedEmail = await RegisterAtDeskAsync(receptionist, other, proof);
        Assert.Equal(HttpStatusCode.BadRequest, missing.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, malformed.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, mismatchedEmail.StatusCode);
        Assert.Equal(0, await _fixture.CountAsync($"SELECT count(*) FROM users WHERE email IN ('{email}', '{other}')"));
        using var corrected = await RegisterAtDeskAsync(receptionist, email, proof);
        Assert.Equal(HttpStatusCode.Created, corrected.StatusCode);
    }

    [PostgresFact]
    public async Task DeskRegistrationRequiresAReceptionistAndAnEmergencyContactForMinors()
    {
        const string email = "desk-minor@example.test";
        var manager = await CreateDeskActorAsync("desk-manager@example.test", "MANAGER");
        var receptionist = await CreateDeskActorAsync("desk-minor-staff@example.test", "RECEPTIONIST");
        string proof = await StartRegistrationAsync(email);
        using var forbidden = await RegisterAtDeskAsync(manager, email, proof);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);

        var minorBirthDate = DateOnly.FromDateTime(DateTime.UtcNow).AddYears(-15);
        using var missingContact = await RegisterAtDeskAsync(receptionist, email, proof, minorBirthDate);
        Assert.Equal(HttpStatusCode.BadRequest, missingContact.StatusCode);
        var errors = (await ReadAsync(missingContact)).GetProperty("errors");
        Assert.True(errors.TryGetProperty("emergencyContactName", out _));
        Assert.True(errors.TryGetProperty("emergencyContactPhone", out _));
        Assert.Equal(0, await _fixture.CountAsync($"SELECT count(*) FROM users WHERE email = '{email}'"));
        using var corrected = await RegisterAtDeskAsync(receptionist, email, proof, minorBirthDate,
            emergencyContactName: "Tran Hung", emergencyContactPhone: "0987654321");
        Assert.Equal(HttpStatusCode.Created, corrected.StatusCode);
        int id = (await ReadAsync(corrected)).GetProperty("id").GetInt32();
        Assert.Equal(1, await _fixture.CountAsync($"""
            SELECT count(*) FROM member_profiles WHERE user_id = {id}
            AND emergency_contact_name = 'Tran Hung' AND emergency_contact_phone = '0987654321'
            """));
    }

    private async Task<JsonElement> CreateDeskActorAsync(string email, string role)
    {
        var hasher = new Microsoft.AspNetCore.Identity.PasswordHasher<SCMS.Domain.Entities.User>();
        var hash = hasher.HashPassword(new SCMS.Domain.Entities.User(), _password);
        await _fixture.ExecuteAsync("""
            INSERT INTO users (email, full_name, role_id, status, password_hash)
            SELECT @email, 'Desk Staff', id, 'ACTIVE', @hash FROM roles WHERE code = @role
            """, ("email", email), ("hash", hash), ("role", role));
        using var login = await PostAsync("login", new { email, password = _password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        return await ReadAsync(login);
    }

    private async Task<HttpResponseMessage> RegisterAtDeskAsync(JsonElement actor, string email, string? proof,
        DateOnly? birthDate = null, string? emergencyContactName = null, string? emergencyContactPhone = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/members/register-on-behalf");
        request.Headers.Authorization = Bearer(actor);
        request.Content = JsonContent.Create(new
        {
            email,
            fullName = "Nguyễn Thị Lan",
            dateOfBirth = birthDate ?? new DateOnly(2001, 3, 15),
            gender = "FEMALE",
            verificationToken = proof,
            emergencyContactName,
            emergencyContactPhone
        });
        return await _fixture.Client.SendAsync(request);
    }

    [PostgresFact]
    public async Task TemporaryStaffPasswordPermitsChangeButBlocksOrdinaryAuthenticatedCalls()
    {
        const string email = "staff@example.test";
        var hasher = new Microsoft.AspNetCore.Identity.PasswordHasher<SCMS.Domain.Entities.User>();
        string hash = hasher.HashPassword(new SCMS.Domain.Entities.User(), _password);
        await _fixture.ExecuteAsync(
            """
            INSERT INTO users (email, full_name, role_id, status, password_hash, must_change_password)
            SELECT @email, 'Nguyễn Thị Lan', id, 'ACTIVE', @password, true FROM roles WHERE code = 'COACH'
            """, ("email", email), ("password", hash));

        using var login = await PostAsync("login", new { email, password = _password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var session = await ReadAsync(login);
        Assert.True(session.GetProperty("mustChangePassword").GetBoolean());
        using var before = await GetMeAsync(session);
        Assert.Equal(HttpStatusCode.Forbidden, before.StatusCode);

        using var change = await PostAsync("change-password",
            new { currentPassword = _password, newPassword = _newPassword, confirmPassword = _newPassword }, session);
        Assert.Equal(HttpStatusCode.OK, change.StatusCode);
        using var after = await GetMeAsync(session);
        Assert.Equal(HttpStatusCode.OK, after.StatusCode);
        Assert.False((await ReadAsync(after)).GetProperty("mustChangePassword").GetBoolean());
    }

    private async Task<string> StartRegistrationAsync(string email)
    {
        using var sent = await PostAsync("register/send-otp", Profile(email));
        Assert.Equal(HttpStatusCode.OK, sent.StatusCode);
        string otp = _fixture.ReadOtp(email);
        using var verified = await PostAsync("register/verify-otp", new { email, otpCode = otp });
        Assert.Equal(HttpStatusCode.OK, verified.StatusCode);
        return (await ReadAsync(verified)).GetProperty("verificationToken").GetString()!;
    }

    private Task<HttpResponseMessage> CompleteRegistrationAsync(string proof)
    {
        return PostAsync("register/complete", new
        {
            verificationToken = proof,
            fullName = "Nguyễn Thị Lan",
            dateOfBirth = "2001-03-15",
            gender = "FEMALE",
            password = _password,
            confirmPassword = _password
        });
    }

    private static object Profile(string email)
    {
        return new { email, fullName = "Nguyễn Thị Lan", dateOfBirth = "2001-03-15", gender = "FEMALE" };
    }

    private async Task<HttpResponseMessage> PostAsync(string route, object body, JsonElement? session = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/auth/{route}");
        request.Content = JsonContent.Create(body);
        if (session.HasValue)
        {
            request.Headers.Authorization = Bearer(session.Value);
        }

        return await _fixture.Client.SendAsync(request);
    }

    private async Task<HttpResponseMessage> GetMeAsync(JsonElement session)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        request.Headers.Authorization = Bearer(session);
        return await _fixture.Client.SendAsync(request);
    }

    private static AuthenticationHeaderValue Bearer(JsonElement session) =>
        new("Bearer", session.GetProperty("accessToken").GetString());

    private static Task<JsonElement> ReadAsync(HttpResponseMessage response) =>
        response.Content.ReadFromJsonAsync<JsonElement>();
}
