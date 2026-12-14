using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public sealed class PaymentExceptionPostgresTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _fixture;

    public PaymentExceptionPostgresTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [PostgresFact]
    public async Task LateMembershipPaymentCompletesAndMismatchedPaymentCanBeRefunded()
    {
        var manager = new User { Email = "payment-exception-manager@example.test", FullName = "Exception Manager" };
        string hash = new PasswordHasher<User>().HashPassword(manager, "Passphrase12");
        await _fixture.ExecuteAsync("INSERT INTO users (id, email, full_name, role_id, password_hash) VALUES (7701, @email, @name, (SELECT id FROM roles WHERE code = 'MANAGER'), @hash), (7702, 'payment-exception-member@example.test', 'Exception Member', (SELECT id FROM roles WHERE code = 'MEMBER'), @hash)",
            ("email", manager.Email), ("name", manager.FullName), ("hash", hash));
        await _fixture.ExecuteAsync("INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender) VALUES (7702, 'M007702', '2000-01-01', 'FEMALE')");
        await _fixture.ExecuteAsync("INSERT INTO membership_plans (id, name, price, duration_days) VALUES (7703, 'Exception plan', 100000, 30)");
        await _fixture.ExecuteAsync("INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price, status) VALUES (7704, 7702, 7703, 30, current_date - 1, current_date + 28, 100000, 'CANCELLED'), (7707, 7702, 7703, 30, current_date, current_date + 29, 100000, 'PENDING_PAYMENT')");
        await _fixture.ExecuteAsync("INSERT INTO orders (id, order_code, member_id, order_type, membership_id, amount, status, expires_at, provider_ref) VALUES (7705, 'DH00007705', 7702, 'MEMBERSHIP', 7704, 100000, 'EXPIRED', now() - interval '5 minutes', 'fake-7705'), (7706, 'DH00007706', 7702, 'MEMBERSHIP', 7707, 100000, 'PENDING', now() + interval '10 minutes', 'fake-7706')");
        string token = await LoginAsync();

        using var late = await _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr",
            SignWebhook(7705, 100000, "late-exception-1"));
        Assert.Equal(HttpStatusCode.OK, late.StatusCode);
        using var lateOrder = await GetAsync("/api/orders/7705", token);
        var lateBody = await lateOrder.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal("PAID", lateBody.GetProperty("status").GetString());

        using var mismatch = await _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr",
            SignWebhook(7706, 90000, "mismatch-exception-1"));
        Assert.Equal(HttpStatusCode.OK, mismatch.StatusCode);
        using var review = await GetAsync("/api/billing/needs-action?type=ORDER", token);
        var reviewBody = await review.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(1, reviewBody.GetProperty("totalCount").GetInt32());
        using var wrongRefund = await PostAsync("/api/refunds", token,
            new
            {
                sourceType = "ORDER",
                sourceId = 7706,
                amount = 80000,
                transferDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)),
                referenceCode = "FTWRONG"
            });
        Assert.Equal(HttpStatusCode.BadRequest, wrongRefund.StatusCode);
        using var refund = await PostAsync("/api/refunds", token,
            new
            {
                sourceType = "ORDER",
                sourceId = 7706,
                amount = 90000,
                transferDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)),
                referenceCode = "FTFULL"
            });
        Assert.Equal(HttpStatusCode.Created, refund.StatusCode);
        using var resolved = await GetAsync("/api/orders/7706", token);
        var resolvedBody = await resolved.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal("RESOLVED", resolvedBody.GetProperty("status").GetString());
        using var revenue = await GetAsync("/api/reports/revenue", token);
        var revenueBody = await revenue.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(100000, revenueBody.GetProperty("grossAmount").GetInt64());
        Assert.Equal(0, revenueBody.GetProperty("refundedAmount").GetInt64());

        await _fixture.ExecuteAsync("INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price, status) VALUES (7708, 7702, 7703, 30, current_date, current_date + 29, 100000, 'PENDING_PAYMENT')");
        await _fixture.ExecuteAsync("INSERT INTO orders (id, order_code, member_id, order_type, membership_id, amount, status, expires_at, provider_ref) VALUES (7709, 'DH00007709', 7702, 'MEMBERSHIP', 7708, 100000, 'PENDING', now() - interval '1 minute', 'fake-7709')");
        await _fixture.RunPaymentExpiryAsync();
        using var expired = await GetAsync("/api/orders/7709", token);
        var expiredBody = await expired.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal("EXPIRED", expiredBody.GetProperty("status").GetString());
    }

    [PostgresFact]
    public async Task AcceptingLateClassPaymentCreatesOneNewEnrollmentAndReceipt()
    {
        var manager = new User { Email = "payment-resolution-manager@example.test", FullName = "Resolution Manager" };
        string hash = new PasswordHasher<User>().HashPassword(manager, "Passphrase12");
        await _fixture.ExecuteAsync("INSERT INTO users (id, email, full_name, role_id, password_hash) VALUES (7801, @email, @name, (SELECT id FROM roles WHERE code = 'MANAGER'), @hash), (7802, 'payment-resolution-member@example.test', 'Resolution Member', (SELECT id FROM roles WHERE code = 'MEMBER'), @hash), (7803, 'payment-resolution-coach@example.test', 'Resolution Coach', (SELECT id FROM roles WHERE code = 'COACH'), @hash)",
            ("email", manager.Email), ("name", manager.FullName), ("hash", hash));
        await _fixture.ExecuteAsync("INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender) VALUES (7802, 'M007802', '2000-01-01', 'FEMALE')");
        await _fixture.ExecuteAsync("INSERT INTO sports (id, name) VALUES (7804, 'Resolution Sport')");
        await _fixture.ExecuteAsync("INSERT INTO courses (id, sport_id, name, standard_sessions, learning_outcome, syllabus, suggested_price) VALUES (7804, 7804, 'Resolution Course', 1, 'Learn', 'Syllabus', 100000)");
        await _fixture.ExecuteAsync("INSERT INTO rooms (id, name, room_type, capacity) VALUES (7804, 'Resolution Room', 'GENERAL', 20)");
        await _fixture.ExecuteAsync("INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by) VALUES (7804, 7804, 'Resolution Class', 7803, 7804, 20, 100000, current_date, current_date + 30, ARRAY[1]::smallint[], '09:00', '10:00', 'OPEN', 7801)");
        await _fixture.ExecuteAsync("INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status) VALUES (7804, 1, now() + interval '7 days', now() + interval '7 days 1 hour', 7804, 7803, 'SCHEDULED')");
        await _fixture.ExecuteAsync("INSERT INTO enrollments (id, class_id, member_id, status) VALUES (7805, 7804, 7802, 'EXPIRED')");
        await _fixture.ExecuteAsync("INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, expires_at, review_reason) VALUES (7806, 'DH00007806', 7802, 'CLASS', 7805, 100000, 'NEEDS_REVIEW', now() - interval '1 minute', 'LATE_NO_SEAT')");
        await _fixture.ExecuteAsync("INSERT INTO payments (id, order_id, method, amount, provider_txn_id, received_at) VALUES (7807, 7806, 'VIETQR', 100000, 'resolution-payment-7807', now())");
        string token = await LoginAsync(manager.Email);

        using var accepted = await PostAsync("/api/billing/needs-action/7806/resolve", token,
            new { action = "ACCEPT" });
        Assert.True(accepted.StatusCode == HttpStatusCode.OK,
            await accepted.Content.ReadAsStringAsync());
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE class_id = 7804 AND member_id = 7802 AND status = 'ENROLLED'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE id = 7805 AND status = 'EXPIRED'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM invoices WHERE order_id = 7806 AND kind = 'ORIGINAL'"));
    }

    [PostgresFact]
    public async Task TransferringToHigherPricedClassResolvesSourceAfterDifferencePayment()
    {
        var manager = new User { Email = "payment-transfer-manager@example.test", FullName = "Transfer Manager" };
        string hash = new PasswordHasher<User>().HashPassword(manager, "Passphrase12");
        await _fixture.ExecuteAsync("INSERT INTO users (id, email, full_name, role_id, password_hash) VALUES (7811, @email, @name, (SELECT id FROM roles WHERE code = 'MANAGER'), @hash), (7812, 'payment-transfer-member@example.test', 'Transfer Member', (SELECT id FROM roles WHERE code = 'MEMBER'), @hash), (7813, 'payment-transfer-coach@example.test', 'Transfer Coach', (SELECT id FROM roles WHERE code = 'COACH'), @hash)",
            ("email", manager.Email), ("name", manager.FullName), ("hash", hash));
        await _fixture.ExecuteAsync("INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender) VALUES (7812, 'M007812', '2000-01-01', 'FEMALE')");
        await _fixture.ExecuteAsync("INSERT INTO sports (id, name) VALUES (7814, 'Transfer Sport')");
        await _fixture.ExecuteAsync("INSERT INTO courses (id, sport_id, name, standard_sessions, learning_outcome, syllabus, suggested_price) VALUES (7814, 7814, 'Transfer Course', 1, 'Learn', 'Syllabus', 100000)");
        await _fixture.ExecuteAsync("INSERT INTO rooms (id, name, room_type, capacity) VALUES (7814, 'Transfer Room 1', 'GENERAL', 20), (7824, 'Transfer Room 2', 'GENERAL', 20)");
        await _fixture.ExecuteAsync("INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by) VALUES (7814, 7814, 'Old Class', 7813, 7814, 20, 100000, current_date, current_date + 30, ARRAY[1]::smallint[], '09:00', '10:00', 'OPEN', 7811), (7824, 7814, 'New Class', 7813, 7824, 20, 150000, current_date, current_date + 30, ARRAY[2]::smallint[], '11:00', '12:00', 'OPEN', 7811)");
        await _fixture.ExecuteAsync("INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status) VALUES (7814, 1, now() + interval '7 days', now() + interval '7 days 1 hour', 7814, 7813, 'SCHEDULED'), (7824, 1, now() + interval '8 days', now() + interval '8 days 1 hour', 7824, 7813, 'SCHEDULED')");
        await _fixture.ExecuteAsync("INSERT INTO enrollments (id, class_id, member_id, status) VALUES (7815, 7814, 7812, 'EXPIRED')");
        await _fixture.ExecuteAsync("INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, expires_at, review_reason) VALUES (7816, 'DH00007816', 7812, 'CLASS', 7815, 100000, 'NEEDS_REVIEW', now() - interval '1 minute', 'LATE_NO_SEAT')");
        await _fixture.ExecuteAsync("INSERT INTO payments (id, order_id, method, amount, provider_txn_id, received_at) VALUES (7817, 7816, 'VIETQR', 100000, 'transfer-payment-7817', now())");
        string token = await LoginAsync(manager.Email);

        using var transfer = await PostAsync("/api/billing/needs-action/7816/resolve", token,
            new { action = "TRANSFER_CLASS", targetClassId = 7824 });
        Assert.True(transfer.StatusCode == HttpStatusCode.OK,
            await transfer.Content.ReadAsStringAsync());
        var transferBody = await transfer.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        int differenceId = transferBody.GetProperty("differenceOrder").GetProperty("id").GetInt32();
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id = 7816 AND status = 'NEEDS_REVIEW'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE class_id = 7824 AND member_id = 7812 AND status = 'PENDING_PAYMENT'"));

        using var paid = await PostAsync($"/api/orders/{differenceId}/cash", token,
            new { amountReceived = 50000 });
        Assert.True(paid.StatusCode == HttpStatusCode.OK,
            await paid.Content.ReadAsStringAsync());
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id = 7816 AND status = 'RESOLVED' AND resolution = 'TRANSFERRED'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE class_id = 7824 AND member_id = 7812 AND status = 'ENROLLED'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE id = 7815 AND status = 'EXPIRED'"));
        Assert.Equal(2, await _fixture.CountAsync($"SELECT count(*) FROM invoices WHERE order_id IN (7816, {differenceId}) AND kind = 'ORIGINAL'"));
        int enrollmentId = await _fixture.CountAsync("select enrollment_id from orders where id=7816");
        await _fixture.ExecuteAsync("update enrollments set status='AWAITING_REFUND' where id=@id", ("id", enrollmentId));
        using var refund = await PostAsync("/api/refunds", token, new
        {
            sourceType = "ENROLLMENT",
            sourceId = enrollmentId,
            amount = 150000,
            transferDate = DateOnly.FromDateTime(DateTime.UtcNow),
            referenceCode = "RF7816"
        });
        Assert.Equal(HttpStatusCode.Created, refund.StatusCode);
        using var history = await GetAsync("/api/transactions?memberId=7812&status=REFUNDED", token);
        var refunded = await history.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(2, refunded.GetProperty("totalCount").GetInt32());
    }

    private async Task<string> LoginAsync(string email = "payment-exception-manager@example.test")
    {
        using var response = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new
        {
            email,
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

    private async Task<HttpResponseMessage> PostAsync(string route, string token, object body)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, route);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Content = JsonContent.Create(body);
        return await _fixture.Client.SendAsync(request);
    }

    private static object SignWebhook(int orderId, long amount, string reference)
    {
        string data = $"amount={amount}&orderCode={orderId}&reference={reference}";
        string signature = Convert.ToHexStringLower(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes("payment-integration-checksum"), Encoding.UTF8.GetBytes(data)));
        return new { success = true, data = new { orderCode = orderId, amount, reference }, signature };
    }
}
