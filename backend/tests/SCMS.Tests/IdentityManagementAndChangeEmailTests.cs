using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using SCMS.Business.Services.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public class IdentityManagementAndChangeEmailTests : IClassFixture<AuthPostgresFixture>
{
    private const string _password = "Passphrase12";
    private readonly AuthPostgresFixture _fixture;
    private readonly HttpClient _client;

    public IdentityManagementAndChangeEmailTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
        _client = fixture.Client;
    }

    [PostgresFact]
    public async Task StaffLifecycle_CreateCoachLoginUpdateLockUnlockAndResetPassword()
    {
        string managerToken = await CreateManagerAndLoginAsync("mgr.staff@example.test");
        string coachEmail = "coach.new@example.test";

        // 1. Create Coach (UC12)
        using var createReq = AuthedPost("/api/staff", managerToken, new
        {
            fullName = "Trần Minh Quân",
            email = coachEmail,
            phone = "0901234567",
            roleCode = "COACH"
        });
        using var createRes = await _client.SendAsync(createReq);
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
        var created = await createRes.Content.ReadFromJsonAsync<JsonElement>();
        int coachId = created.GetProperty("staff").GetProperty("id").GetInt32();
        string tempPassword = created.GetProperty("temporaryPassword").GetString()!;
        Assert.Equal(12, tempPassword.Length);
        Assert.True(created.GetProperty("staff").GetProperty("mustChangePassword").GetBoolean());

        // Coach profile must be created automatically (UC12 step 4)
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM coach_profiles WHERE user_id = {coachId}"));
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM audit_logs WHERE action = 'STAFF_CREATED' AND entity_id = '{coachId}'"));

        // Duplicate email returns 409
        using var dupReq = AuthedPost("/api/staff", managerToken, new
        {
            fullName = "Trần Minh Khác",
            email = coachEmail.ToUpperInvariant(),
            roleCode = "RECEPTIONIST"
        });
        using var dupRes = await _client.SendAsync(dupReq);
        Assert.Equal(HttpStatusCode.Conflict, dupRes.StatusCode);

        // 2. Coach can log in with temporary password and gets mustChangePassword = true
        using var coachLoginRes = await _client.PostAsJsonAsync("/api/auth/login", new { email = coachEmail, password = tempPassword });
        Assert.Equal(HttpStatusCode.OK, coachLoginRes.StatusCode);
        var coachSession = await coachLoginRes.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(coachSession.GetProperty("mustChangePassword").GetBoolean());
        string coachRefresh = coachSession.GetProperty("refreshToken").GetString()!;

        // 3. List & filter staff
        using var listReq = AuthedGet("/api/staff?roleCode=COACH&search=Quân", managerToken);
        using var listRes = await _client.SendAsync(listReq);
        Assert.Equal(HttpStatusCode.OK, listRes.StatusCode);
        var list = await listRes.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Contains(list.GetProperty("items").EnumerateArray(), item => item.GetProperty("id").GetInt32() == coachId);

        // 4. Update staff name & phone
        using var updateReq = AuthedPut($"/api/staff/{coachId}", managerToken, new
        {
            fullName = "Trần Minh Quân Updated",
            phone = "0909876543"
        });
        using var updateRes = await _client.SendAsync(updateReq);
        Assert.Equal(HttpStatusCode.OK, updateRes.StatusCode);
        Assert.Equal("Trần Minh Quân Updated", (await updateRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("fullName").GetString());

        // 5. Lock staff revokes refresh token
        using var lockReq = AuthedPost($"/api/staff/{coachId}/lock", managerToken, new { reason = "Nghỉ việc theo quyết định trung tâm" });
        using var lockRes = await _client.SendAsync(lockReq);
        Assert.Equal(HttpStatusCode.OK, lockRes.StatusCode);
        Assert.Equal("LOCKED", (await lockRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());

        using var refreshAfterLock = await _client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = coachRefresh });
        Assert.Equal(HttpStatusCode.Unauthorized, refreshAfterLock.StatusCode);

        // 6. Unlock staff
        using var unlockReq = AuthedPost($"/api/staff/{coachId}/unlock", managerToken, new { });
        using var unlockRes = await _client.SendAsync(unlockReq);
        Assert.Equal(HttpStatusCode.OK, unlockRes.StatusCode);
        Assert.Equal("ACTIVE", (await unlockRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());

        // 7. Reset password produces a new working temp password
        using var resetReq = AuthedPost($"/api/staff/{coachId}/reset-password", managerToken, new { });
        using var resetRes = await _client.SendAsync(resetReq);
        Assert.Equal(HttpStatusCode.OK, resetRes.StatusCode);
        string newTempPassword = (await resetRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("temporaryPassword").GetString()!;
        Assert.NotEqual(tempPassword, newTempPassword);

        using var newLoginRes = await _client.PostAsJsonAsync("/api/auth/login", new { email = coachEmail, password = newTempPassword });
        Assert.Equal(HttpStatusCode.OK, newLoginRes.StatusCode);
    }

    [PostgresFact]
    public async Task StaffLock_BlocksSelfLockAndCoachWithUpcomingSessionsAndNonManagers()
    {
        string managerToken = await CreateManagerAndLoginAsync("mgr.guard@example.test");
        int managerId = await GetUserIdByEmailAsync("mgr.guard@example.test");

        // Self-lock blocked (UC12 exc 1)
        using var selfLockReq = AuthedPost($"/api/staff/{managerId}/lock", managerToken, new { reason = "Tự khóa thử nghiệm" });
        using var selfLockRes = await _client.SendAsync(selfLockReq);
        Assert.Equal(HttpStatusCode.BadRequest, selfLockRes.StatusCode);
        Assert.Equal("SELF_LOCK_FORBIDDEN", (await selfLockRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());

        // Coach with upcoming scheduled session blocked (UC12 exc 3)
        using var createCoachReq = AuthedPost("/api/staff", managerToken, new
        {
            fullName = "Nguyễn Hoàng Nam",
            email = "coach.busy@example.test",
            roleCode = "COACH"
        });
        using var createCoachRes = await _client.SendAsync(createCoachReq);
        var createdCoach = await createCoachRes.Content.ReadFromJsonAsync<JsonElement>();
        int coachId = createdCoach.GetProperty("staff").GetProperty("id").GetInt32();

        await _fixture.ExecuteAsync(
            """
            INSERT INTO sports (name, description, status) VALUES ('TestSportLock', 'desc', 'ACTIVE') ON CONFLICT DO NOTHING;
            INSERT INTO rooms (name, room_type, capacity, status) VALUES ('TestRoomLock', 'Studio', 10, 'ACTIVE') ON CONFLICT DO NOTHING;
            INSERT INTO courses (sport_id, name, level, standard_sessions, min_capacity, learning_outcome, syllabus, suggested_price, status)
            SELECT s.id, 'TestCourseLock', 'BASIC', 1, 1, 'Hoàn thành buổi tập mẫu', 'Buổi 1: Tập mẫu', 100000, 'ACTIVE' FROM sports s WHERE s.name = 'TestSportLock' LIMIT 1;
            INSERT INTO classes (course_id, coach_id, room_id, name, price, capacity, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            SELECT c.id, @coach, r.id, 'Lớp Sắp Dạy', 100000, 10, CURRENT_DATE + 1, CURRENT_DATE + 14, ARRAY[1]::smallint[], TIME '09:00', TIME '10:00', 'OPEN', @mgr
            FROM courses c, rooms r WHERE c.name = 'TestCourseLock' AND r.name = 'TestRoomLock' LIMIT 1;
            INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
            SELECT cl.id, 1, NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 1 hour', cl.room_id, @coach, 'SCHEDULED'
            FROM classes cl WHERE cl.name = 'Lớp Sắp Dạy' LIMIT 1;
            """,
            ("@coach", coachId),
            ("@mgr", managerId));

        using var lockBusyReq = AuthedPost($"/api/staff/{coachId}/lock", managerToken, new { reason = "Thử khóa HLV đang có lịch dạy" });
        using var lockBusyRes = await _client.SendAsync(lockBusyReq);
        Assert.Equal(HttpStatusCode.Conflict, lockBusyRes.StatusCode);
        Assert.Equal("COACH_HAS_UPCOMING_SESSIONS", (await lockBusyRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());

        // Non-Manager gets 403 on /api/staff
        string recToken = await CreateStaffViaSqlAndLoginAsync("rec.noaccess@example.test", RoleCodes.Receptionist);
        using var recListReq = AuthedGet("/api/staff", recToken);
        using var recListRes = await _client.SendAsync(recListReq);
        Assert.Equal(HttpStatusCode.Forbidden, recListRes.StatusCode);
    }

    [PostgresFact]
    public async Task MemberManagement_DetailHidesInjuryForReceptionistAndUpdateLockUnlockWorks()
    {
        string managerToken = await CreateManagerAndLoginAsync("mgr.member@example.test");
        string recToken = await CreateStaffViaSqlAndLoginAsync("rec.member@example.test", RoleCodes.Receptionist);
        var (memberId, memberRefresh) = await SeedActiveMemberAsync("member.manage@example.test", "Chấn thương vai phải");

        // Manager sees injuryNotes; Receptionist does NOT (UC11 rule 5 / FR-4.8)
        using var mgrDetailRes = await _client.SendAsync(AuthedGet($"/api/members/{memberId}", managerToken));
        Assert.Equal(HttpStatusCode.OK, mgrDetailRes.StatusCode);
        Assert.Equal("Chấn thương vai phải", (await mgrDetailRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("injuryNotes").GetString());

        using var recDetailRes = await _client.SendAsync(AuthedGet($"/api/members/{memberId}", recToken));
        Assert.Equal(HttpStatusCode.OK, recDetailRes.StatusCode);
        var recDetail = await recDetailRes.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(recDetail.GetProperty("injuryNotes").ValueKind == JsonValueKind.Null);

        // Manager updates profile + injuryNotes; under-16 validation enforced
        using var minorRes = await _client.SendAsync(AuthedPut($"/api/members/{memberId}", managerToken, new
        {
            fullName = "Học Viên Nhỏ Tuổi",
            dateOfBirth = DateOnly.FromDateTime(DateTime.UtcNow.AddYears(-10)).ToString("yyyy-MM-dd"),
            gender = "MALE",
            phone = "0912345678"
        }));
        Assert.Equal(HttpStatusCode.BadRequest, minorRes.StatusCode);

        using var updateRes = await _client.SendAsync(AuthedPut($"/api/members/{memberId}", managerToken, new
        {
            fullName = "Nguyễn Văn Đã Sửa",
            dateOfBirth = "1998-05-10",
            gender = "MALE",
            phone = "0912345678",
            trainingGoal = "Tăng sức bền",
            injuryNotes = "Đã hồi phục vai phải"
        }));
        Assert.Equal(HttpStatusCode.OK, updateRes.StatusCode);
        var updated = await updateRes.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Nguyễn Văn Đã Sửa", updated.GetProperty("fullName").GetString());
        Assert.Equal("Đã hồi phục vai phải", updated.GetProperty("injuryNotes").GetString());

        // Lock member requires 5-500 char reason and revokes refresh token
        using var shortReasonRes = await _client.SendAsync(AuthedPost($"/api/members/{memberId}/lock", managerToken, new { reason = "abc" }));
        Assert.Equal(HttpStatusCode.BadRequest, shortReasonRes.StatusCode);

        using var lockRes = await _client.SendAsync(AuthedPost($"/api/members/{memberId}/lock", managerToken, new { reason = "Vi phạm nội quy trung tâm nhiều lần" }));
        Assert.Equal(HttpStatusCode.OK, lockRes.StatusCode);
        Assert.Equal("LOCKED", (await lockRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());

        using var refreshRes = await _client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = memberRefresh });
        Assert.Equal(HttpStatusCode.Unauthorized, refreshRes.StatusCode);

        // Unlock member also requires reason (UC11 rule 1)
        using var unlockNoReasonRes = await _client.SendAsync(AuthedPost($"/api/members/{memberId}/unlock", managerToken, new { reason = "" }));
        Assert.Equal(HttpStatusCode.BadRequest, unlockNoReasonRes.StatusCode);

        using var unlockRes = await _client.SendAsync(AuthedPost($"/api/members/{memberId}/unlock", managerToken, new { reason = "Đã giải quyết xong khiếu nại" }));
        Assert.Equal(HttpStatusCode.OK, unlockRes.StatusCode);
        Assert.Equal("ACTIVE", (await unlockRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());
    }

    [PostgresFact]
    public async Task ChangeEmail_SelfServiceVerifiesPasswordSendsOtpRevokesSessionsAndLogsAudit()
    {
        const string oldEmail = "member.old@example.test";
        const string newEmail = "member.new@example.test";
        var (memberId, refreshToken) = await SeedActiveMemberAsync(oldEmail, null);
        string memberToken = await LoginAsync(oldEmail, _password);

        // Wrong current password returns 400 and does NOT increment failed_login_count (UC08 exc 1)
        using var wrongPassRes = await _client.SendAsync(AuthedPost("/api/users/me/change-email/send-otp", memberToken, new
        {
            currentPassword = "WrongPassword99",
            newEmail
        }));
        Assert.Equal(HttpStatusCode.BadRequest, wrongPassRes.StatusCode);
        Assert.Equal("INVALID_CURRENT_PASSWORD", (await wrongPassRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());
        Assert.Equal(0, await _fixture.CountAsync($"SELECT failed_login_count FROM users WHERE id = {memberId}"));

        // Send OTP to new email
        using var sendRes = await _client.SendAsync(AuthedPost("/api/users/me/change-email/send-otp", memberToken, new
        {
            currentPassword = _password,
            newEmail
        }));
        Assert.Equal(HttpStatusCode.OK, sendRes.StatusCode);
        string otp = _fixture.ReadOtp(newEmail);

        // Wrong OTP returns attemptsRemaining
        string wrongOtp = otp == "000000" ? "111111" : "000000";
        using var badOtpRes = await _client.SendAsync(AuthedPost("/api/users/me/change-email/confirm", memberToken, new
        {
            newEmail,
            otpCode = wrongOtp
        }));
        Assert.Equal(HttpStatusCode.BadRequest, badOtpRes.StatusCode);
        Assert.Equal(4, (await badOtpRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("attemptsRemaining").GetInt32());

        // Valid OTP confirms email change, revokes all sessions, logs audit
        using var confirmRes = await _client.SendAsync(AuthedPost("/api/users/me/change-email/confirm", memberToken, new
        {
            newEmail,
            otpCode = otp
        }));
        Assert.Equal(HttpStatusCode.OK, confirmRes.StatusCode);

        using var refreshAfterChange = await _client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, refreshAfterChange.StatusCode);

        using var oldLogin = await _client.PostAsJsonAsync("/api/auth/login", new { email = oldEmail, password = _password });
        Assert.Equal(HttpStatusCode.Unauthorized, oldLogin.StatusCode);

        using var newLogin = await _client.PostAsJsonAsync("/api/auth/login", new { email = newEmail, password = _password });
        Assert.Equal(HttpStatusCode.OK, newLogin.StatusCode);

        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM audit_logs WHERE action = 'MEMBER_EMAIL_CHANGED' AND entity_id = '{memberId}'"));
    }

    [PostgresFact]
    public async Task ChangeEmail_ReceptionistOnBehalfWorksForActiveMemberWithoutPassword()
    {
        string recToken = await CreateStaffViaSqlAndLoginAsync("rec.email@example.test", RoleCodes.Receptionist);
        var (memberId, refreshToken) = await SeedActiveMemberAsync("desk.old@example.test", null);
        const string newEmail = "desk.new@example.test";

        using var sendRes = await _client.SendAsync(AuthedPost($"/api/members/{memberId}/change-email/send-otp", recToken, new { newEmail }));
        Assert.Equal(HttpStatusCode.OK, sendRes.StatusCode);
        string otp = _fixture.ReadOtp(newEmail);

        using var confirmRes = await _client.SendAsync(AuthedPost($"/api/members/{memberId}/change-email/confirm", recToken, new
        {
            newEmail,
            otpCode = otp
        }));
        Assert.Equal(HttpStatusCode.OK, confirmRes.StatusCode);
        Assert.Equal(newEmail, (await confirmRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("email").GetString());

        using var refreshAfter = await _client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, refreshAfter.StatusCode);
    }

    private async Task<string> CreateManagerAndLoginAsync(string email) =>
        await CreateStaffViaSqlAndLoginAsync(email, RoleCodes.Manager);

    private async Task<string> CreateStaffViaSqlAndLoginAsync(string email, string roleCode)
    {
        var hasher = new AuthPasswordHasher();
        var dummy = new User { Email = email };
        string hash = hasher.Hash(dummy, _password);
        await _fixture.ExecuteAsync(
            """
            INSERT INTO users (email, password_hash, full_name, role_id, status, must_change_password)
            SELECT @email, @hash, @name, r.id, 'ACTIVE', FALSE
            FROM roles r WHERE r.code = @role
            ON CONFLICT DO NOTHING;
            """,
            ("@email", email),
            ("@hash", hash),
            ("@name", "Test " + roleCode),
            ("@role", roleCode));
        return await LoginAsync(email, _password);
    }

    private async Task<(int MemberId, string RefreshToken)> SeedActiveMemberAsync(string email, string? injuryNote)
    {
        var hasher = new AuthPasswordHasher();
        string hash = hasher.Hash(new User { Email = email }, _password);
        string code = "M" + Random.Shared.Next(100000, 999999);
        await _fixture.ExecuteAsync(
            """
            WITH inserted AS (
                INSERT INTO users (email, password_hash, full_name, role_id, status, must_change_password)
                SELECT @email, @hash, 'Học Viên Kiểm Thử', r.id, 'ACTIVE', FALSE
                FROM roles r WHERE r.code = 'MEMBER'
                RETURNING id
            )
            INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender, injury_note)
            SELECT id, @code, DATE '1999-01-01', 'MALE', @injury FROM inserted;
            """,
            ("@email", email),
            ("@hash", hash),
            ("@code", code),
            ("@injury", (object?)injuryNote ?? DBNull.Value));

        int id = await GetUserIdByEmailAsync(email);
        using var loginRes = await _client.PostAsJsonAsync("/api/auth/login", new { email, password = _password });
        Assert.Equal(HttpStatusCode.OK, loginRes.StatusCode);
        var session = await loginRes.Content.ReadFromJsonAsync<JsonElement>();
        return (id, session.GetProperty("refreshToken").GetString()!);
    }

    private async Task<string> LoginAsync(string email, string password)
    {
        using var res = await _client.PostAsJsonAsync("/api/auth/login", new { email, password });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var json = await res.Content.ReadFromJsonAsync<JsonElement>();
        return json.GetProperty("accessToken").GetString()!;
    }

    private Task<int> GetUserIdByEmailAsync(string email) =>
        _fixture.CountAsync($"SELECT id FROM users WHERE lower(email) = lower('{email}')");

    private static HttpRequestMessage AuthedGet(string url, string token)
    {
        var req = new HttpRequestMessage(HttpMethod.Get, url);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return req;
    }

    private static HttpRequestMessage AuthedPost(string url, string token, object body)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(body) };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return req;
    }

    private static HttpRequestMessage AuthedPut(string url, string token, object body)
    {
        var req = new HttpRequestMessage(HttpMethod.Put, url) { Content = JsonContent.Create(body) };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return req;
    }
}
