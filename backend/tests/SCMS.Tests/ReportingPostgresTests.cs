using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public sealed class ReportingPostgresTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _fixture;

    public ReportingPostgresTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [PostgresFact]
    public async Task RevenueAndOccupancyUseRecognizedPaymentsAndActiveFreeEnrollments()
    {
        var manager = new User { Email = "payment-report-manager@example.test", FullName = "Report Manager" };
        string hash = new PasswordHasher<User>().HashPassword(manager, "Passphrase12");
        await _fixture.ExecuteAsync(
            "INSERT INTO users (id, email, full_name, role_id, password_hash) VALUES (8801, @email, @name, (SELECT id FROM roles WHERE code = 'MANAGER'), @hash), (8802, 'payment-report-member@example.test', 'Report Member', (SELECT id FROM roles WHERE code = 'MEMBER'), @hash), (8803, 'payment-report-coach@example.test', 'Report Coach', (SELECT id FROM roles WHERE code = 'COACH'), @hash)",
            ("email", manager.Email), ("name", manager.FullName), ("hash", hash));
        await _fixture.ExecuteAsync("INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender) VALUES (8802, 'M008802', '2000-01-01', 'FEMALE')");
        await _fixture.ExecuteAsync("INSERT INTO sports (id, name) VALUES (8810, 'Reporting sport')");
        await _fixture.ExecuteAsync("INSERT INTO courses (id, sport_id, name, standard_sessions, min_capacity, learning_outcome, syllabus) VALUES (8811, 8810, 'Reporting course', 8, 3, 'Learn', 'Practice')");
        await _fixture.ExecuteAsync("INSERT INTO rooms (id, name, room_type, capacity) VALUES (8812, 'Reporting room', 'OTHER', 20)");
        await _fixture.ExecuteAsync("""
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date,
                end_date, days_of_week, start_time, end_time, status, created_by, deleted_at)
            SELECT id, 8811, name, 8803, 8812, capacity, 0, current_date + starts_in, current_date + 30,
                ARRAY[1,3]::smallint[], '08:00', '09:00', status, 8801, deleted_at
            FROM (VALUES
                (8813, 'Free reporting class', 10, -1, 'ONGOING', NULL),
                (8850, 'Future open class',     2,  7, 'OPEN', NULL),
                (8851, 'Draft class',           5, -1, 'DRAFT', NULL),
                (8852, 'Cancelled class',       5, -1, 'CANCELLED', NULL),
                (8853, 'Finished class',        5, -1, 'FINISHED', NULL),
                (8854, 'Deleted class',         5, -1, 'OPEN', now())
            ) AS fixture(id, name, capacity, starts_in, status, deleted_at)
            """);
        await _fixture.ExecuteAsync("INSERT INTO enrollments (id, class_id, member_id, status) VALUES (8814, 8813, 8802, 'ENROLLED')");
        await _fixture.ExecuteAsync("INSERT INTO enrollments (class_id, member_id, status) VALUES (8850, 8802, 'ENROLLED')");
        await _fixture.ExecuteAsync("INSERT INTO enrollments (id, class_id, member_id, status) VALUES (8815, 8813, 8802, 'CANCELLED'), (8816, 8813, 8802, 'CANCELLED')");
        await _fixture.ExecuteAsync("INSERT INTO membership_plans (id, name, price, duration_days) VALUES (8817, 'Report plan', 100000, 30)");
        await _fixture.ExecuteAsync("INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price, status) VALUES (8818, 8802, 8817, 30, current_date, current_date + 29, 100000, 'ACTIVE')");
        await _fixture.ExecuteAsync("INSERT INTO orders (id, order_code, member_id, order_type, membership_id, enrollment_id, amount, status, expires_at, paid_at) VALUES (8820, 'DH00008820', 8802, 'MEMBERSHIP', 8818, NULL, 100000, 'PAID', now() + interval '1 hour', now()), (8821, 'DH00008821', 8802, 'CLASS', NULL, 8815, 200000, 'RESOLVED', now() + interval '1 hour', NULL), (8822, 'DH00008822', 8802, 'CLASS', NULL, 8816, 300000, 'RESOLVED', now() + interval '1 hour', NULL)");
        await _fixture.ExecuteAsync("UPDATE orders SET resolution = 'ACCEPTED' WHERE id = 8821");
        await _fixture.ExecuteAsync("UPDATE orders SET resolution = 'REFUNDED' WHERE id = 8822");
        await _fixture.ExecuteAsync("INSERT INTO payments (order_id, method, amount, received_at) VALUES (8820, 'CASH', 100000, now()), (8821, 'VIETQR', 200000, now()), (8822, 'VIETQR', 300000, now())");
        await _fixture.ExecuteAsync("INSERT INTO refund_records (order_id, amount, transfer_date, reference_code, recorded_by) VALUES (8820, 25000, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'FT-REPORT-1', 8801)");
        await _fixture.ExecuteAsync("INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at) VALUES (8830, 8813, 1, (((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + time '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'), (((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + time '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'), 8812, 8803, 'COMPLETED', now()), (8831, 8813, 2, (((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + time '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'), (((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + time '11:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'), 8812, 8803, 'COMPLETED', NULL)");
        await _fixture.ExecuteAsync("INSERT INTO attendances (session_id, member_id, status, recorded_by) VALUES (8830, 8802, 'PRESENT', 8803), (8831, 8802, 'ABSENT', 8803)");

        string token = await LoginAsync();
        using var revenue = await GetAsync("/api/reports/revenue", token);
        Assert.Equal(HttpStatusCode.OK, revenue.StatusCode);
        var revenueBody = await revenue.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(300000, revenueBody.GetProperty("grossAmount").GetInt64());
        Assert.Equal(25000, revenueBody.GetProperty("refundedAmount").GetInt64());
        Assert.Equal(275000, revenueBody.GetProperty("netAmount").GetInt64());
        var sources = revenueBody.GetProperty("netByOrderType").EnumerateArray()
            .ToDictionary(row => row.GetProperty("key").GetString()!, row => row.GetProperty("amount").GetInt64());
        Assert.Equal(75000, sources["MEMBERSHIP"]);
        Assert.Equal(200000, sources["CLASS"]);
        Assert.Equal(275000, revenueBody.GetProperty("netByMethod").EnumerateArray()
            .Sum(row => row.GetProperty("amount").GetInt64()));
        using var cashRevenue = await GetAsync("/api/reports/revenue?method=CASH", token);
        var cashBody = await cashRevenue.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(100000, cashBody.GetProperty("grossAmount").GetInt64());
        Assert.Equal(25000, cashBody.GetProperty("refundedAmount").GetInt64());
        using var qrRevenue = await GetAsync("/api/reports/revenue?method=VIETQR", token);
        var qrBody = await qrRevenue.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(200000, qrBody.GetProperty("grossAmount").GetInt64());
        Assert.Equal(0, qrBody.GetProperty("refundedAmount").GetInt64());

        using var classes = await GetAsync("/api/reports/classes", token);
        Assert.Equal(HttpStatusCode.OK, classes.StatusCode);
        var classesBody = await classes.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        var classRows = classesBody.GetProperty("classes").EnumerateArray().ToList();
        Assert.Equal(new[] { 8813, 8851, 8852, 8853 }, classRows.Select(item => item.GetProperty("classId").GetInt32()));
        var firstClass = classRows[0];
        Assert.Equal(1, firstClass.GetProperty("enrolledCount").GetInt32());
        Assert.Equal(0.1, firstClass.GetProperty("occupancyRate").GetDouble());
        using var attendance = await GetAsync("/api/reports/attendance", token);
        Assert.Equal(HttpStatusCode.OK, attendance.StatusCode);
        var attendanceBody = await attendance.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(1, attendanceBody.GetProperty("present").GetInt32());
        Assert.Equal(0, attendanceBody.GetProperty("absent").GetInt32());
        Assert.Equal(1.0, attendanceBody.GetProperty("attendanceRate").GetDouble());

        await _fixture.ExecuteAsync("""
            INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price, status)
            VALUES (8910, 8802, 8817, 30, current_date + 30, current_date + 59, 100000, 'PENDING_START');
            INSERT INTO orders (id, order_code, member_id, order_type, membership_id, amount, status, expires_at, paid_at)
            VALUES (8911, 'DH00008911', 8802, 'MEMBERSHIP', 8910, 100000, 'PAID', now() + interval '1 hour', now());
            INSERT INTO payments (order_id, method, amount, received_at) VALUES (8911, 'VIETQR', 100000, now());
            """);
        using var dashboard = await GetAsync("/api/reports/dashboard", token);
        Assert.Equal(HttpStatusCode.OK, dashboard.StatusCode);
        var dashboardBody = await dashboard.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(2, dashboardBody.GetProperty("membershipsPurchasedThisMonth").GetInt32());
        Assert.Equal(1, dashboardBody.GetProperty("activeMemberships").GetInt32());
        using var purchased = await GetAsync("/api/reports/purchased-memberships", token);
        purchased.EnsureSuccessStatusCode();
        var purchases = await purchased.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(2, purchases.GetProperty("totalCount").GetInt32());
        Assert.Equal(5, purchases.GetProperty("pageSize").GetInt32());
        Assert.Contains(purchases.GetProperty("items").EnumerateArray(),
            item => item.GetProperty("status").GetString() == "PENDING_START");
        using var active = await GetAsync("/api/reports/active-memberships", token);
        Assert.Equal(HttpStatusCode.OK, active.StatusCode);
        var activeListBody = await active.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(dashboardBody.GetProperty("activeMemberships").GetInt32(), activeListBody.GetProperty("totalCount").GetInt32());
        Assert.Equal(5, activeListBody.GetProperty("pageSize").GetInt32());
        Assert.Equal("Report plan", activeListBody.GetProperty("items")[0].GetProperty("planName").GetString());
        Assert.Equal(2, dashboardBody.GetProperty("activeClasses").GetInt32());
        var occupancy = dashboardBody.GetProperty("classOccupancy").EnumerateArray().ToArray();
        Assert.Equal(2, occupancy.Length);
        Assert.All(occupancy, row => Assert.Equal(1, row.GetProperty("enrolledCount").GetInt32()));
        Assert.Equal(2, occupancy.Single(row => row.GetProperty("status").GetString() == "OPEN").GetProperty("capacity").GetInt32());
        Assert.Equal(10, occupancy.Single(row => row.GetProperty("status").GetString() == "ONGOING").GetProperty("capacity").GetInt32());
        Assert.Equal(0.3, dashboardBody.GetProperty("averageOccupancyRate").GetDouble(), 6);
        using var members = await GetAsync("/api/reports/members", token);
        Assert.Equal(HttpStatusCode.OK, members.StatusCode);
        await _fixture.ExecuteAsync("""
            INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price, status)
            VALUES (8901, 8802, 8817, 30, current_date - 90, current_date - 61, 100000, 'EXPIRED'),
                   (8902, 8802, 8817, 30, current_date - 60, current_date - 31, 100000, 'EXPIRED');
            """);
        using var expiredMembers = await GetAsync("/api/reports/members?status=EXPIRED", token);
        expiredMembers.EnsureSuccessStatusCode();
        var expiredBody = await expiredMembers.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(1, expiredBody.GetProperty("newMemberCount").GetInt32());
        Assert.Equal(0, expiredBody.GetProperty("activeMembershipCount").GetInt32());
        using var activeMembers = await GetAsync("/api/reports/members?status=ACTIVE", token);
        activeMembers.EnsureSuccessStatusCode();
        var activeBody = await activeMembers.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(1, activeBody.GetProperty("newMemberCount").GetInt32());
        using var ownCash = await GetAsync("/api/reports/cash-summary/me", token);
        Assert.Equal(HttpStatusCode.OK, ownCash.StatusCode);

        using var excel = await GetAsync("/api/reports/revenue/export?format=xlsx", token);
        Assert.Equal(HttpStatusCode.OK, excel.StatusCode);
        byte[] excelBytes = await excel.Content.ReadAsByteArrayAsync();
        Assert.Equal("PK", System.Text.Encoding.ASCII.GetString(excelBytes, 0, 2));
        using var pdf = await GetAsync("/api/reports/classes/export?format=pdf", token);
        Assert.Equal(HttpStatusCode.OK, pdf.StatusCode);
        byte[] pdfBytes = await pdf.Content.ReadAsByteArrayAsync();
        Assert.Equal("%PDF", System.Text.Encoding.ASCII.GetString(pdfBytes, 0, 4));
        using var memberExport = await GetAsync("/api/reports/members/export?format=xlsx", token);
        Assert.Equal(HttpStatusCode.OK, memberExport.StatusCode);
        using var attendanceExport = await GetAsync("/api/reports/attendance/export?format=pdf", token);
        Assert.Equal(HttpStatusCode.OK, attendanceExport.StatusCode);
    }

    [PostgresFact]
    public async Task ReportEndpointsRejectInvalidFiltersAndUnauthorizedAccess()
    {
        var manager = new User { Email = "payment-boundary-manager@example.test", FullName = "Boundary Manager" };
        var member = new User { Email = "payment-boundary-member@example.test", FullName = "Boundary Member" };
        var hasher = new PasswordHasher<User>();
        await _fixture.ExecuteAsync(
            "INSERT INTO users (id, email, full_name, role_id, password_hash) VALUES (8840, @managerEmail, @managerName, (SELECT id FROM roles WHERE code = 'MANAGER'), @managerHash), (8841, @memberEmail, @memberName, (SELECT id FROM roles WHERE code = 'MEMBER'), @memberHash)",
            ("managerEmail", manager.Email), ("managerName", manager.FullName),
            ("managerHash", hasher.HashPassword(manager, "Passphrase12")),
            ("memberEmail", member.Email), ("memberName", member.FullName),
            ("memberHash", hasher.HashPassword(member, "Passphrase12")));

        using var managerLogin = await _fixture.Client.PostAsJsonAsync("/api/auth/login",
            new { email = manager.Email, password = "Passphrase12" });
        Assert.Equal(HttpStatusCode.OK, managerLogin.StatusCode);
        var managerSession = await managerLogin.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        string managerToken = managerSession.GetProperty("accessToken").GetString()!;

        using var memberLogin = await _fixture.Client.PostAsJsonAsync("/api/auth/login",
            new { email = member.Email, password = "Passphrase12" });
        Assert.Equal(HttpStatusCode.OK, memberLogin.StatusCode);
        var memberSession = await memberLogin.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        string memberToken = memberSession.GetProperty("accessToken").GetString()!;

        using var anonymous = await _fixture.Client.GetAsync("/api/reports/revenue");
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
        using var purchasedDenied = await GetAsync("/api/reports/purchased-memberships", memberToken);
        Assert.Equal(HttpStatusCode.Forbidden, purchasedDenied.StatusCode);
        using var activeDenied = await GetAsync("/api/reports/active-memberships", memberToken);
        Assert.Equal(HttpStatusCode.Forbidden, activeDenied.StatusCode);
        using var forbidden = await GetAsync("/api/reports/revenue", memberToken);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
        using var reversedDates = await GetAsync(
            "/api/reports/revenue?fromDate=2026-12-04&toDate=2026-12-03", managerToken);
        Assert.Equal(HttpStatusCode.BadRequest, reversedDates.StatusCode);
        using var invalidFormat = await GetAsync(
            "/api/reports/revenue/export?format=csv", managerToken);
        Assert.Equal(HttpStatusCode.BadRequest, invalidFormat.StatusCode);
        using var invalidMemberStatus = await GetAsync(
            "/api/reports/members?status=PENDING_PAYMENT", managerToken);
        Assert.Equal(HttpStatusCode.BadRequest, invalidMemberStatus.StatusCode);
        using var invalidExportStatus = await GetAsync(
            "/api/reports/members/export?format=pdf&status=CANCELLED", managerToken);
        Assert.Equal(HttpStatusCode.BadRequest, invalidExportStatus.StatusCode);
        using var emptyRevenue = await GetAsync(
            "/api/reports/revenue?fromDate=2020-01-01&toDate=2020-01-02", managerToken);
        Assert.Equal(HttpStatusCode.OK, emptyRevenue.StatusCode);
        var emptyBody = await emptyRevenue.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(0, emptyBody.GetProperty("netAmount").GetInt64());
        using var emptyExport = await GetAsync(
            "/api/reports/revenue/export?format=xlsx&fromDate=2020-01-01&toDate=2020-01-02", managerToken);
        Assert.Equal(HttpStatusCode.BadRequest, emptyExport.StatusCode);
    }

    private async Task<string> LoginAsync()
    {
        using var response = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            email = "payment-report-manager@example.test",
            password = "Passphrase12"
        });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        return body.GetProperty("accessToken").GetString()!;
    }

    private async Task<HttpResponseMessage> GetAsync(string route, string token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, route);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _fixture.Client.SendAsync(request);
    }
}
