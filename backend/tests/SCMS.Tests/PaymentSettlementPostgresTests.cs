using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public sealed class PaymentSettlementPostgresTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _fixture;

    public PaymentSettlementPostgresTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [PostgresFact]
    public async Task LateClassPaymentsRecheckEnrollmentAndTransferEligibility()
    {
        await SeedClassesAsync(8100);
        await _fixture.ExecuteAsync("""
            UPDATE classes SET deleted_at = now() WHERE id = 8104;
            INSERT INTO users (id, email, full_name, role_id)
            SELECT id, id || '@late.test', 'Late member', 3 FROM generate_series(8111, 8117) AS id;
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES
                (8111, 8104, 8111, 'EXPIRED'), (8112, 8101, 8112, 'EXPIRED'),
                (8113, 8101, 8113, 'EXPIRED'), (8114, 8101, 8114, 'EXPIRED'),
                (8115, 8101, 8115, 'EXPIRED'), (8116, 8101, 8116, 'EXPIRED'),
                (8117, 8101, 8117, 'EXPIRED'),
                (8122, 8101, 8112, 'ENROLLED'), (8123, 8102, 8113, 'PENDING_PAYMENT'),
                (8124, 8103, 8114, 'ENROLLED'), (8125, 8104, 8115, 'AWAITING_REFUND'),
                (8126, 8104, 8116, 'AWAITING_CHOICE'), (8127, 8104, 8117, 'PENDING_DECISION');
            DELETE FROM sessions WHERE class_id IN (8101, 8103);
            INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
            SELECT id, 1, now() + interval '1 day', now() + interval '1 day 1 hour', room_id, coach_id, 'SCHEDULED'
            FROM classes WHERE id IN (8101, 8103);
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, source_enrollment_id,
                amount, status, expires_at)
            SELECT id, 'DH' || lpad(id::text, 8, '0'), id,
                CASE WHEN id >= 8115 THEN 'CLASS_DIFFERENCE' ELSE 'CLASS' END,
                id, CASE WHEN id >= 8115 THEN id + 10 END, 100000, 'EXPIRED', now() - interval '1 minute'
            FROM generate_series(8111, 8117) AS id;
            """);

        for (int orderId = 8111; orderId <= 8117; orderId++)
        {
            using var response = await WebhookAsync(orderId, 100000, $"late-{orderId}");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }
        Assert.Equal(5, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id BETWEEN 8111 AND 8115 AND status = 'NEEDS_REVIEW'"));
        Assert.Equal(5, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE id BETWEEN 8111 AND 8115 AND status = 'EXPIRED'"));
        Assert.Equal(0, await _fixture.CountAsync("SELECT count(*) FROM invoices WHERE order_id BETWEEN 8111 AND 8115"));
        Assert.Equal(2, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE id IN (8126,8127) AND status = 'TRANSFERRED' AND transferred_to_id = id - 10"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE id = 8125 AND status = 'AWAITING_REFUND'"));
        Assert.Equal(2, await _fixture.CountAsync("SELECT count(*) FROM invoices WHERE order_id IN (8116,8117)"));
    }

    [PostgresFact]
    public async Task TransferLinksTheReplacementAndRefundsOnlyTheRecognizedPayment()
    {
        await SeedClassesAsync(8200);
        string token = await ManagerTokenAsync(8200);
        await _fixture.ExecuteAsync("""
            UPDATE classes SET price = 70000 WHERE id = 8202;
            INSERT INTO users (id, email, full_name, role_id)
            VALUES (8211, 'member@transfer.test', 'Member', 3);
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (8211, 8201, 8211, 'EXPIRED');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, expires_at, review_reason)
            VALUES (8211, 'DH00008211', 8211, 'CLASS', 8211, 100000, 'NEEDS_REVIEW', now(), 'AMOUNT_MISMATCH');
            INSERT INTO payments (order_id, method, amount, provider_txn_id, is_duplicate, received_at) VALUES
                (8211, 'VIETQR', 90000, 'transfer-underpayment', false, now()),
                (8211, 'VIETQR', 5000, 'transfer-duplicate', true, now());
            """);
        using var transfer = await StaffRequestAsync(token, "/api/billing/needs-action/8211/resolve",
            new { action = "TRANSFER_CLASS", targetClassId = 8202, note = "Member chose another class" });
        Assert.Equal(HttpStatusCode.OK, transfer.StatusCode);
        int replacement = await _fixture.CountAsync("SELECT enrollment_id FROM orders WHERE id = 8211 AND source_enrollment_id = 8211");
        Assert.NotEqual(8211, replacement);
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM audit_logs WHERE action = 'PAYMENT_RESOLVE' AND reason = 'Member chose another class' AND new_values->>'resolution' = 'TRANSFERRED'"));
        await _fixture.ExecuteAsync("UPDATE enrollments SET status = 'AWAITING_REFUND' WHERE id = @id", ("id", replacement));
        using var reviews = await StaffRequestAsync(token, "/api/billing/needs-action?type=ENROLLMENT");
        Assert.Equal(HttpStatusCode.OK, reviews.StatusCode);
        JsonElement list = await reviews.Content.ReadFromJsonAsync<JsonElement>();
        JsonElement item = list.GetProperty("items").EnumerateArray().Single(row => row.GetProperty("id").GetInt32() == replacement);
        Assert.Equal(70000, item.GetProperty("receivedAmount").GetInt64());
        using var refund = await StaffRequestAsync(token, "/api/refunds", new
        {
            sourceType = "ENROLLMENT",
            sourceId = replacement,
            amount = 70000,
            transferDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)),
            referenceCode = "FT8211",
            note = "Cancelled target class"
        });
        Assert.Equal(HttpStatusCode.Created, refund.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM audit_logs WHERE action = 'REFUND_RECORD' AND reason = 'Cancelled target class' AND new_values->>'referenceCode' = 'FT8211'"));
    }

    [PostgresFact]
    public async Task ConcurrentWebhooksPreserveOneTransactionAndNotifyTheRightPortal()
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id, status) VALUES
                (8301, 'manager@receipt.test', 'Manager', 1, 'ACTIVE'),
                (8302, 'reception@receipt.test', 'Receptionist', 4, 'ACTIVE'),
                (8303, 'locked@receipt.test', 'Locked receptionist', 4, 'LOCKED'),
                (8304, 'member@receipt.test', 'Member', 3, 'ACTIVE');
            INSERT INTO membership_plans (id, name, price, duration_days) VALUES (8300, 'Plan', 100000, 30);
            INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price, status) VALUES
                (8301, 8304, 8300, 30, current_date, current_date + 29, 100000, 'ACTIVE'),
                (8302, 8304, 8300, 30, current_date + 30, current_date + 59, 100000, 'PENDING_START'),
                (8303, 8304, 8300, 30, current_date, current_date + 29, 100000, 'PENDING_PAYMENT');
            INSERT INTO orders (id, order_code, member_id, order_type, membership_id, amount, status, expires_at)
            VALUES (8300, 'DH00008300', 8304, 'MEMBERSHIP', 8303, 100000, 'PENDING', now() + interval '10 minutes');
            """);
        using var paid = await WebhookAsync(8300, 100000, "first-8300");
        Assert.Equal(HttpStatusCode.OK, paid.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM memberships WHERE id = 8303 AND status = 'PENDING_START' AND start_date = current_date + 60 AND end_date = current_date + 89"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE user_id = 8304 AND event_type = 'PAYMENT_SUCCESS' AND link = '/member/receipts'"));

        // Hold the first insert until the second delivery also passes its transaction-id lookup.
        await _fixture.ExecuteAsync("""
            CREATE SEQUENCE settlement_insert_attempt;
            CREATE FUNCTION wait_for_both_deliveries() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF nextval('settlement_insert_attempt') = 1 THEN
                    FOR i IN 1..250 LOOP
                        EXIT WHEN (SELECT last_value FROM settlement_insert_attempt) > 1;
                        PERFORM pg_sleep(0.02);
                    END LOOP;
                END IF;
                RETURN NEW;
            END $$;
            CREATE TRIGGER settlement_insert BEFORE INSERT ON payments
                FOR EACH ROW WHEN (NEW.provider_txn_id = 'repeat-8300') EXECUTE FUNCTION wait_for_both_deliveries();
            """);
        var responses = await Task.WhenAll(
            WebhookAsync(8300, 100000, "repeat-8300"), WebhookAsync(8300, 100000, "repeat-8300"));
        foreach (var response in responses)
        {
            using (response)
            {
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            }
        }
        Assert.Equal(2, await _fixture.CountAsync("SELECT last_value FROM settlement_insert_attempt"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM payments WHERE provider_txn_id = 'repeat-8300' AND is_duplicate"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM invoices WHERE order_id = 8300"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM audit_logs WHERE new_values->>'providerTxnId' = 'repeat-8300' AND new_values->>'isDuplicate' = 'true'"));
        Assert.Equal(2, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE user_id IN (8301, 8302) AND event_type = 'PAYMENT_REVIEW' AND link = '/reception/needs-action' AND content LIKE 'DH00008300:%'"));
        Assert.Equal(0, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE user_id IN (8303, 8304) AND event_type = 'PAYMENT_REVIEW'"));
        using var conflicting = await WebhookAsync(8300, 80000, "repeat-8300");
        Assert.Equal(HttpStatusCode.Conflict, conflicting.StatusCode);
    }

    [PostgresFact]
    public async Task AcceptDifferenceTransfersSourceEnrollmentToPersistedReplacement()
    {
        string token = await SeedDifferenceForReviewAsync(8400, sourceOrder: false);
        using var response = await StaffRequestAsync(token, "/api/billing/needs-action/8412/resolve", new { action = "ACCEPT" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync("""
            SELECT count(*) FROM orders o
            JOIN enrollments old ON old.id = o.source_enrollment_id
            JOIN enrollments chosen ON chosen.id = o.enrollment_id
            WHERE o.id = 8412 AND o.status = 'RESOLVED' AND o.resolution = 'ACCEPTED'
              AND old.id = 8411 AND old.status = 'TRANSFERRED' AND old.transferred_to_id = chosen.id
              AND chosen.id <> 8412 AND chosen.class_id = 8402 AND chosen.status = 'ENROLLED'
            """));
    }

    [PostgresFact]
    public async Task AcceptDifferenceSettlesSourceOrderAndEmailsBothReceipts()
    {
        string token = await SeedDifferenceForReviewAsync(8500, sourceOrder: true);
        using var response = await StaffRequestAsync(token, "/api/billing/needs-action/8512/resolve", new { action = "ACCEPT" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync("""
            SELECT count(*) FROM orders src JOIN orders diff ON diff.source_order_id = src.id
            JOIN enrollments chosen ON chosen.id = diff.enrollment_id
            WHERE diff.id = 8512 AND src.enrollment_id = chosen.id AND chosen.status = 'ENROLLED'
              AND src.status = 'RESOLVED' AND src.resolution = 'TRANSFERRED' AND src.paid_at IS NOT NULL
              AND diff.status = 'RESOLVED' AND diff.resolution = 'ACCEPTED'
            """));
        Assert.Equal(2, await _fixture.CountAsync("""
            SELECT count(*) FROM invoices i JOIN payments p ON i.payment_id = p.id
            WHERE i.kind = 'ORIGINAL' AND i.order_id IN (8511,8512) AND i.order_id = p.order_id AND i.amount = p.amount
            """));
        Assert.Equal(2, _fixture.CountReceiptEmails("8500@difference.test"));
    }

    [PostgresFact]
    public async Task AcceptDifferenceRejectsInvalidatedSourceEnrollmentAndOrder()
    {
        string token = await SeedDifferenceForReviewAsync(8600, sourceOrder: false);
        await _fixture.ExecuteAsync("UPDATE enrollments SET status = 'AWAITING_REFUND' WHERE id = 8611");
        using var enrollmentResponse = await StaffRequestAsync(token, "/api/billing/needs-action/8612/resolve", new { action = "ACCEPT" });
        Assert.Equal(HttpStatusCode.Conflict, enrollmentResponse.StatusCode);

        token = await SeedDifferenceForReviewAsync(8700, sourceOrder: true);
        await _fixture.ExecuteAsync("UPDATE orders SET status = 'RESOLVED', resolution = 'REFUNDED' WHERE id = 8711");
        using var orderResponse = await StaffRequestAsync(token, "/api/billing/needs-action/8712/resolve", new { action = "ACCEPT" });
        Assert.Equal(HttpStatusCode.Conflict, orderResponse.StatusCode);
        Assert.Equal(2, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id IN (8612,8712) AND status = 'NEEDS_REVIEW'"));
        Assert.Equal(0, await _fixture.CountAsync("SELECT count(*) FROM invoices WHERE order_id IN (8612,8712)"));
        Assert.Equal(0, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE member_id IN (8610,8710) AND status = 'ENROLLED'"));
    }

    [PostgresFact]
    public async Task TransferClassRejectsDifferenceAndPreservesOriginalCredit()
    {
        string token = await SeedDifferenceForReviewAsync(8800, sourceOrder: true);
        using var response = await StaffRequestAsync(token, "/api/billing/needs-action/8812/resolve",
            new { action = "TRANSFER_CLASS", targetClassId = 8803 });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(2, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE member_id = 8810 AND status = 'NEEDS_REVIEW'"));
        Assert.Equal(0, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE source_order_id = 8812"));
        Assert.Equal(0, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE member_id = 8810 AND class_id = 8803"));
    }

    private async Task<string> SeedDifferenceForReviewAsync(int groupId, bool sourceOrder)
    {
        await SeedClassesAsync(groupId);
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES (@g + 10, @g || '@difference.test', 'Member', 3);
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES
                (@g + 11, @g + 1, @g + 10, CASE WHEN @sourceOrder THEN 'EXPIRED' ELSE 'AWAITING_CHOICE' END),
                (@g + 12, @g + 2, @g + 10, 'EXPIRED');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, expires_at)
            SELECT @g + 11, 'DH' || lpad((@g + 11)::text, 8, '0'), @g + 10, 'CLASS', @g + 11, 80000, 'NEEDS_REVIEW', now()
            WHERE @sourceOrder;
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, source_order_id, source_enrollment_id, amount, status, expires_at)
            VALUES (@g + 12, 'DH' || lpad((@g + 12)::text, 8, '0'), @g + 10, 'CLASS_DIFFERENCE', @g + 12,
                CASE WHEN @sourceOrder THEN @g + 11 END, CASE WHEN NOT @sourceOrder THEN @g + 11 END, 20000, 'NEEDS_REVIEW', now());
            INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
            SELECT id, 'VIETQR', amount, 'review-' || id, now() FROM orders WHERE id IN (@g + 11, @g + 12);
            """, ("g", groupId), ("sourceOrder", sourceOrder));
        return await ManagerTokenAsync(groupId);
    }

    private async Task SeedClassesAsync(int groupId)
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES
                (@g, @g || '@manager.test', 'Manager', 1),
                (@g + 1, @g || '@coach.test', 'Coach', 2),
                (@g + 2, @g || '@coach2.test', 'Coach two', 2);
            INSERT INTO sports (id, name) VALUES (@g, 'Sport ' || @g), (@g + 1, 'Other sport ' || @g);
            INSERT INTO courses (id, sport_id, name, standard_sessions, learning_outcome, syllabus, suggested_price)
            SELECT id, id, 'Course ' || id, 1, 'Learn', 'Practice', 100000
            FROM sports WHERE id IN (@g, @g + 1);
            INSERT INTO rooms (id, name, room_type, capacity) VALUES
                (@g, 'Room ' || @g, 'GENERAL', 20), (@g + 1, 'Other room ' || @g, 'GENERAL', 20);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date,
                end_date, days_of_week, start_time, end_time, status, created_by)
            SELECT @g + n, @g + CASE WHEN n = 3 THEN 1 ELSE 0 END, 'Class ' || (@g + n),
                @g + CASE WHEN n = 3 THEN 2 ELSE 1 END, @g + CASE WHEN n = 3 THEN 1 ELSE 0 END,
                20, 100000, current_date + 7, current_date + 30, ARRAY[1]::smallint[], '09:00'::time, '10:00'::time, 'OPEN', @g
            FROM generate_series(1,4) AS n;
            INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
            SELECT @g + n, 1, now() + ((7 + n) || ' days')::interval, now() + ((7 + n) || ' days')::interval + interval '1 hour',
                @g + CASE WHEN n = 3 THEN 1 ELSE 0 END, @g + CASE WHEN n = 3 THEN 2 ELSE 1 END, 'SCHEDULED'
            FROM generate_series(1,4) AS n;
            """, ("g", groupId));
    }

    private async Task<string> ManagerTokenAsync(int managerId)
    {
        var manager = new User { Email = $"{managerId}@manager.test", FullName = "Manager" };
        string hash = new PasswordHasher<User>().HashPassword(manager, "Passphrase12");
        await _fixture.ExecuteAsync("UPDATE users SET password_hash = @hash WHERE id = @id", ("hash", hash), ("id", managerId));
        using var response = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { manager.Email, password = "Passphrase12" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("accessToken").GetString()!;
    }

    private async Task<HttpResponseMessage> StaffRequestAsync(string token, string route, object? body = null)
    {
        using var request = new HttpRequestMessage(body == null ? HttpMethod.Get : HttpMethod.Post, route);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body != null)
        {
            request.Content = JsonContent.Create(body);
        }
        return await _fixture.Client.SendAsync(request);
    }

    private Task<HttpResponseMessage> WebhookAsync(int orderId, long amount, string reference)
    {
        string signed = $"amount={amount}&orderCode={orderId}&reference={reference}";
        string signature = Convert.ToHexStringLower(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes("payment-integration-checksum"), Encoding.UTF8.GetBytes(signed)));
        return _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr",
            new { success = true, data = new { orderCode = orderId, amount, reference }, signature });
    }
}
