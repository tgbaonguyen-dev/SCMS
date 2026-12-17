using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public sealed class PaymentPostgresTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _fixture;

    public PaymentPostgresTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [PostgresFact]
    public async Task CashPaymentActivatesMembershipAndIssuesOneReceipt()
    {
        await SeedMembershipOrderAsync();
        string token = await LoginAsync("payment-manager@example.test");

        using var paid = await SendCashAsync(token);
        Assert.Equal(HttpStatusCode.OK, paid.StatusCode);
        var paidBody = await paid.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal("PAID", paidBody.GetProperty("order").GetProperty("status").GetString());
        Assert.Equal(50000, paidBody.GetProperty("changeAmount").GetInt64());
        Assert.Equal("ORIGINAL", paidBody.GetProperty("invoice").GetProperty("kind").GetString());
        int invoiceId = paidBody.GetProperty("invoice").GetProperty("id").GetInt32();

        using var repeated = await SendCashAsync(token);
        Assert.Equal(HttpStatusCode.Conflict, repeated.StatusCode);

        using var receipts = await SendAsync(HttpMethod.Get, "/api/invoices?memberId=9902", token);
        Assert.Equal(HttpStatusCode.OK, receipts.StatusCode);
        var receiptBody = await receipts.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(1, receiptBody.GetProperty("totalCount").GetInt32());

        using var order = await SendAsync(HttpMethod.Get, "/api/orders/9905", token);
        Assert.Equal(HttpStatusCode.OK, order.StatusCode);
        var orderBody = await order.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal("PAID", orderBody.GetProperty("status").GetString());

        Assert.Equal(invoiceId, orderBody.GetProperty("invoiceId").GetInt32());
        Assert.Equal(orderBody.GetProperty("orderCode").GetString(),
            receiptBody.GetProperty("items")[0].GetProperty("orderCode").GetString());

        using var pdf = await SendAsync(HttpMethod.Get, $"/api/invoices/{invoiceId}/pdf", token);
        Assert.Equal(HttpStatusCode.OK, pdf.StatusCode);
        Assert.Equal("application/pdf", pdf.Content.Headers.ContentType?.MediaType);
        byte[] bytes = await pdf.Content.ReadAsByteArrayAsync();
        Assert.Equal("%PDF", Encoding.ASCII.GetString(bytes, 0, 4));

        using var adjustment = await SendAsync(HttpMethod.Post, $"/api/invoices/{invoiceId}/adjust", token,
            new { reason = "Correct payer display", payerName = "Corrected Payer" });
        Assert.Equal(HttpStatusCode.Created, adjustment.StatusCode);
        using var voided = await SendAsync(HttpMethod.Post, $"/api/invoices/{invoiceId}/void", token,
            new { reason = "Issued in error", confirm = true });
        Assert.Equal(HttpStatusCode.Created, voided.StatusCode);
        using var afterVoid = await SendAsync(HttpMethod.Get, "/api/orders/9905", token);
        var afterVoidBody = await afterVoid.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, afterVoidBody.GetProperty("invoiceId").ValueKind);

        using var secondVoid = await SendAsync(HttpMethod.Post, $"/api/invoices/{invoiceId}/void", token,
            new { reason = "Issued in error", confirm = true });
        Assert.Equal(HttpStatusCode.Conflict, secondVoid.StatusCode);
    }

    [PostgresFact]
    public async Task MemberCannotRecordCashPayment()
    {
        await SeedMembershipOrderAsync();
        string token = await LoginAsync("payment-member@example.test");

        using var response = await SendCashAsync(token);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [PostgresFact]
    public async Task QrReuseAndSignedWebhookCreateOneReceipt()
    {
        await SeedMembershipOrderAsync();
        var qrMember = new User { Email = "payment-qr-member@example.test", FullName = "Payment QR Member" };
        string qrHash = new PasswordHasher<User>().HashPassword(qrMember, "Passphrase12");
        await _fixture.ExecuteAsync(
            "INSERT INTO users (id, email, full_name, role_id, password_hash) VALUES (9908, @email, @name, (SELECT id FROM roles WHERE code = 'MEMBER'), @hash) ON CONFLICT DO NOTHING",
            ("email", qrMember.Email), ("name", qrMember.FullName), ("hash", qrHash));
        await _fixture.ExecuteAsync(
            "INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender) VALUES (9908, 'M009908', '2000-01-01', 'FEMALE') ON CONFLICT DO NOTHING");
        await _fixture.ExecuteAsync(
            "INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price, status) VALUES (9907, 9908, 9903, 30, current_date, current_date + 29, 100000, 'PENDING_PAYMENT') ON CONFLICT DO NOTHING");
        await _fixture.ExecuteAsync(
            "INSERT INTO orders (id, order_code, member_id, order_type, membership_id, amount, status, expires_at, created_by) VALUES (9906, 'DH00009906', 9908, 'MEMBERSHIP', 9907, 100000, 'PENDING', now() + interval '10 minutes', 9901) ON CONFLICT DO NOTHING");
        string token = await LoginAsync("payment-qr-member@example.test");

        using var first = await SendAsync(HttpMethod.Post, "/api/orders/9906/qr", token);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        var firstBody = await first.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal("DH7N6", firstBody.GetProperty("transferContent").GetString());
        using var second = await SendAsync(HttpMethod.Post, "/api/orders/9906/qr", token);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);
        var secondBody = await second.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(firstBody.GetProperty("qrContent").GetString(), secondBody.GetProperty("qrContent").GetString());
        Assert.Equal(firstBody.GetProperty("expiresAt").GetString(), secondBody.GetProperty("expiresAt").GetString());

        using var invalid = await _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr", new
        {
            success = true,
            data = new { orderCode = 9906, amount = 100000, reference = "payment-qr-1" },
            signature = "invalid"
        });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        object webhook = SignWebhook(9906, 100000, "payment-qr-1");
        using var paid = await _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr", webhook);
        Assert.Equal(HttpStatusCode.OK, paid.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await SendAsync(HttpMethod.Post, "/api/orders/9906/cancel", token)).StatusCode);
        using var duplicateDelivery = await _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr", webhook);
        Assert.Equal(HttpStatusCode.OK, duplicateDelivery.StatusCode);

        using var order = await SendAsync(HttpMethod.Get, "/api/orders/9906", token);
        var orderBody = await order.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal("PAID", orderBody.GetProperty("status").GetString());
        using var receipts = await SendAsync(HttpMethod.Get, "/api/invoices?memberId=9908", token);
        var receiptsBody = await receipts.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Single(receiptsBody.GetProperty("items").EnumerateArray(), item =>
            item.GetProperty("orderId").GetInt32() == 9906);

        using var secondTransfer = await _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr",
            SignWebhook(9906, 100000, "payment-qr-2"));
        Assert.Equal(HttpStatusCode.OK, secondTransfer.StatusCode);
        string managerToken = await LoginAsync("payment-manager@example.test");
        using var review = await SendAsync(HttpMethod.Get,
            "/api/billing/needs-action?type=PAYMENT", managerToken);
        Assert.Equal(HttpStatusCode.OK, review.StatusCode);
        var reviewBody = await review.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        int duplicateId = Assert.Single(reviewBody.GetProperty("items").EnumerateArray())
            .GetProperty("id").GetInt32();
        using var refund = await SendAsync(HttpMethod.Post, "/api/refunds", managerToken,
            new
            {
                sourceType = "PAYMENT",
                sourceId = duplicateId,
                amount = 100000,
                transferDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)),
                referenceCode = "FTPAYMENTQR2"
            });
        Assert.Equal(HttpStatusCode.Created, refund.StatusCode);
        using var reviewAfter = await SendAsync(HttpMethod.Get,
            "/api/billing/needs-action?type=PAYMENT", managerToken);
        var reviewAfterBody = await reviewAfter.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(0, reviewAfterBody.GetProperty("totalCount").GetInt32());
    }

    [PostgresFact]
    public async Task SignedWebhookRequiresBothStoredLinkAndCodeForNewAndLegacyQr()
    {
        await SeedMembershipOrderAsync();
        const long code = 7800000000000123L;
        var qr = new SCMS.Business.Services.Payments.PaymentQr("issued-link", "qr", "Test", "123", code);
        await _fixture.ExecuteAsync("""
            insert into orders (id, order_code, member_id, order_type, membership_id, amount, status, expires_at, provider_ref, qr_content)
            values (9930, 'DH00009930', 9902, 'MEMBERSHIP', 9904, 20000, 'CANCELLED', now(), 'issued-link', @qr),
                   (9931, 'DH00009931', 9902, 'MEMBERSHIP', 9904, 20000, 'CANCELLED', now(), 'legacy-link', 'old-qr')
            """, ("qr", System.Text.Json.JsonSerializer.Serialize(qr)));

        async Task Send(long orderCode, string link, string reference)
        {
            const int amount = 20000;
            string signed = $"amount={amount}&orderCode={orderCode}&paymentLinkId={link}&reference={reference}";
            string signature = Convert.ToHexStringLower(HMACSHA256.HashData(
                Encoding.UTF8.GetBytes("payment-integration-checksum"), Encoding.UTF8.GetBytes(signed)));
            using var response = await _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr",
                new { success = true, data = new { amount, orderCode, paymentLinkId = link, reference }, signature });
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }

        await Send(9930, "issued-link", "wrong-code");
        await Send(code, "foreign-link", "wrong-link");
        await Send(9931, "foreign-link", "legacy-id-collision");
        Assert.Equal(0, await _fixture.CountAsync("select count(*) from payments where order_id in (9930, 9931)"));
        await Send(code, "issued-link", "new-code");
        await Send(code, "issued-link", "new-code");
        await Send(9931, "legacy-link", "legacy-code");
        Assert.Equal(1, await _fixture.CountAsync("select count(*) from payments where order_id = 9930 and provider_txn_id = 'new-code'"));
        Assert.Equal(1, await _fixture.CountAsync("select count(*) from payments where order_id = 9931 and provider_txn_id = 'legacy-code'"));
    }

    [PostgresFact]
    public async Task MemberCancelsOnlyTheirPendingMembershipAndLatePaymentRequiresReview()
    {
        await SeedMembershipOrderAsync();
        var member = new User { Email = "cancel-member@example.test", FullName = "Cancel Member" };
        string hash = new PasswordHasher<User>().HashPassword(member, "Passphrase12");
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id, password_hash)
            VALUES (9940, @email, 'Cancel Member', (SELECT id FROM roles WHERE code='MEMBER'), @hash);
            INSERT INTO memberships (id,member_id,plan_id,duration_days,start_date,end_date,price,status)
            VALUES (9941,9940,9903,30,current_date,current_date+29,100000,'PENDING_PAYMENT');
            INSERT INTO orders (id,order_code,member_id,order_type,membership_id,amount,status,expires_at)
            VALUES (9942,'DH00009942',9940,'MEMBERSHIP',9941,100000,'PENDING',now()+interval '10 minutes');
            """, ("email", member.Email), ("hash", hash));
        string owner = await LoginAsync(member.Email);
        string other = await LoginAsync("payment-member@example.test");
        const string route = "/api/orders/9942/cancel";
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Post, route, other)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SendAsync(HttpMethod.Post, "/api/orders/9942/qr", owner)).StatusCode);
        var cancellations = await Task.WhenAll(SendAsync(HttpMethod.Post, route, owner), SendAsync(HttpMethod.Post, route, owner));
        Assert.All(cancellations, response => Assert.Equal(HttpStatusCode.NoContent, response.StatusCode));
        Assert.Equal(1, await _fixture.CountAsync("select count(*) from orders o join memberships m on m.id=o.membership_id where o.id=9942 and o.status='CANCELLED' and m.status='CANCELLED'"));
        Assert.Equal(HttpStatusCode.Conflict, (await SendAsync(HttpMethod.Post, "/api/orders/9942/qr", owner)).StatusCode);

        using var webhook = await _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr", SignWebhook(9942, 100000, "after-member-cancel"));
        Assert.Equal(HttpStatusCode.OK, webhook.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync("select count(*) from orders o join memberships m on m.id=o.membership_id where o.id=9942 and o.status='NEEDS_REVIEW' and m.status='CANCELLED'"));
        Assert.Equal(HttpStatusCode.Conflict, (await SendAsync(HttpMethod.Post, route, owner)).StatusCode);

        await _fixture.ExecuteAsync("""
            INSERT INTO memberships (id,member_id,plan_id,duration_days,start_date,end_date,price,status)
            VALUES (9943,9940,9903,30,current_date,current_date+29,100000,'PENDING_PAYMENT');
            INSERT INTO orders (id,order_code,member_id,order_type,membership_id,amount,status,expires_at)
            VALUES (9944,'DH00009944',9940,'MEMBERSHIP',9943,100000,'PENDING',now()-interval '1 second');
            """);
        Assert.Equal(HttpStatusCode.Conflict, (await SendAsync(HttpMethod.Post, "/api/orders/9944/cancel", owner)).StatusCode);
        await _fixture.ExecuteAsync("update orders set expires_at=now()+interval '5 minutes' where id=9944");
        var race = await Task.WhenAll(
            SendAsync(HttpMethod.Post, "/api/orders/9944/cancel", owner),
            _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr", SignWebhook(9944, 100000, "concurrent-cancel")));
        Assert.Equal(HttpStatusCode.OK, race[1].StatusCode);
        Assert.Contains(race[0].StatusCode, new[] { HttpStatusCode.NoContent, HttpStatusCode.Conflict });
        Assert.Equal(1, await _fixture.CountAsync("select count(*) from payments where order_id=9944"));
        bool cancelled = race[0].StatusCode == HttpStatusCode.NoContent;
        Assert.Equal(1, await _fixture.CountAsync(cancelled
            ? "select count(*) from orders o join memberships m on m.id=o.membership_id where o.id=9944 and o.status='NEEDS_REVIEW' and m.status='CANCELLED'"
            : "select count(*) from orders o join memberships m on m.id=o.membership_id where o.id=9944 and o.status='PAID' and m.status='ACTIVE'"));
        Assert.Equal(cancelled ? 0 : 1, await _fixture.CountAsync("select count(*) from invoices where order_id=9944"));
    }

    private static object SignWebhook(int orderId, long amount, string reference)
    {
        string data = $"amount={amount}&orderCode={orderId}&reference={reference}";
        string signature = Convert.ToHexStringLower(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes("payment-integration-checksum"), Encoding.UTF8.GetBytes(data)));
        return new { success = true, data = new { orderCode = orderId, amount, reference }, signature };
    }

    [PostgresFact]
    public async Task QrQuotaCountsCancelledOrdersAndStartsOnlyOneCooldown()
    {
        await SeedMembershipOrderAsync();
        await SeedQrAccountAsync(9700);
        string token = await LoginAsync("qr9700@example.test");
        for (int id = 9701; id <= 9703; id++)
        {
            await SeedQuotaOrderAsync(id, 9700);
            string route = $"/api/orders/{id}";
            Assert.Equal(HttpStatusCode.OK, (await SendAsync(HttpMethod.Post, route + "/qr", token)).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await SendAsync(HttpMethod.Post, route + "/qr", token)).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(HttpMethod.Post, route + "/cancel", token)).StatusCode);
        }
        await SeedQuotaOrderAsync(9704, 9700);
        for (int retry = 0; retry < 2; retry++)
        {
            using var denied = await SendAsync(HttpMethod.Post, "/api/orders/9704/qr", token);
            Assert.Equal(HttpStatusCode.TooManyRequests, denied.StatusCode);
            var body = await denied.Content.ReadFromJsonAsync<JsonElement>();
            Assert.True(body.GetProperty("retryAfterSeconds").GetInt32() >= 300);
            Assert.Equal(body.GetProperty("retryAfterSeconds").GetInt32(), denied.Headers.RetryAfter!.Delta!.Value.TotalSeconds);
        }
        Assert.Equal(1, await _fixture.CountAsync("select count(*) from orders where member_id=9700 and qr_blocked_at is not null"));
        Assert.Equal(3, await _fixture.CountAsync("select count(*) from orders where member_id=9700 and qr_content is not null and status='CANCELLED'"));
        Assert.Equal(1, await _fixture.CountAsync("select count(*) from orders where id=9704 and provider_ref is null and qr_content is null"));
    }

    [PostgresFact]
    public async Task DeskStaffCanIssueMoreThanThreeCodesAcrossWalkInOrders()
    {
        await SeedMembershipOrderAsync();
        await SeedQrAccountAsync(9710, "MANAGER");
        await SeedQrAccountAsync(9715, "RECEPTIONIST");
        foreach (int staffId in new[] { 9710, 9715 })
        {
            string staff = await LoginAsync($"qr{staffId}@example.test");
            for (int id = staffId + 1; id <= staffId + 4; id++)
            {
                await SeedQrAccountAsync(id);
                await SeedQuotaOrderAsync(id, id);
                using var qr = await SendAsync(HttpMethod.Post, $"/api/orders/{id}/qr", staff);
                Assert.Equal(HttpStatusCode.OK, qr.StatusCode);
            }
        }
    }

    [PostgresFact]
    public async Task QrQuotaRequiresBothTheFiveMinuteCooldownAndARollingWindowSlot()
    {
        await SeedMembershipOrderAsync();
        for (int id = 9720; id <= 9722; id++)
        {
            await SeedQrAccountAsync(id);
            await SeedQuotaOrderAsync(id, id);
            int oldestMinutes = id == 9721 ? 12 : 16;
            int blockedMinutes = id == 9720 ? 4 : 6;
            await _fixture.ExecuteAsync("""
                insert into orders(order_code,member_id,order_type,membership_id,amount,status,expires_at,qr_issued_by,qr_created_at)
                select 'QT' || @id::text || n, @id,'MEMBERSHIP',@id,100000,'CANCELLED',now(),@id,
                    now() - minutes * interval '1 minute' from (values (1,@oldest), (2,10), (3,9)) as issues(n,minutes);
                update orders set qr_blocked_at=now()-@blocked*interval '1 minute' where id=@id;
                """, ("id", id), ("oldest", oldestMinutes), ("blocked", blockedMinutes));
            string token = await LoginAsync($"qr{id}@example.test");
            using var response = await SendAsync(HttpMethod.Post, $"/api/orders/{id}/qr", token);
            Assert.Equal(id == 9722 ? HttpStatusCode.OK : HttpStatusCode.TooManyRequests, response.StatusCode);
            if (id != 9722)
            {
                int expectedSeconds = id == 9720 ? 60 : 180;
                Assert.InRange(response.Headers.RetryAfter!.Delta!.Value.TotalSeconds, expectedSeconds - 10, expectedSeconds);
            }
        }
    }

    [PostgresFact]
    public async Task TransactionHistoryRejectsAnonymousReceptionistAndCoach()
    {
        await SeedMembershipOrderAsync();
        const string route = "/api/transactions";
        using var anonymous = await _fixture.Client.GetAsync(route);
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
        await SeedQrAccountAsync(9730, "RECEPTIONIST");
        await SeedQrAccountAsync(9731, "COACH");
        foreach (int id in new[] { 9730, 9731 })
        {
            string token = await LoginAsync($"qr{id}@example.test");
            using var denied = await SendAsync(HttpMethod.Get, route, token);
            Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
        }
    }

    [PostgresFact]
    public async Task TransactionHistoryScopesRowsAndUsesActualQrAndPaymentTimes()
    {
        await SeedMembershipOrderAsync();
        await SeedQrAccountAsync(9740);
        await SeedQrAccountAsync(9741);
        await SeedQuotaOrderAsync(9742, 9740);
        await _fixture.ExecuteAsync("""
            update orders set qr_content='first', qr_created_at='2026-01-03T01:00:00Z', status='NEEDS_REVIEW' where id=9742;
            insert into payments(order_id,method,amount,provider_txn_id,received_at,is_duplicate) values
            (9742,'VIETQR',77000,'TX-9742','2026-01-03T01:01:00Z',false),
            (9742,'VIETQR',19000,'TX-9742-B','2026-01-03T01:02:00Z',true);
            """);
        await SeedQuotaOrderAsync(9743, 9740);
        await _fixture.ExecuteAsync("""
            update orders set status='PAID',qr_content='closed-at-counter' where id=9743;
            insert into payments(id,order_id,method,amount,cash_received,received_at)
            values (9743,9743,'CASH',100000,150000,'2026-01-01T01:00:00Z');
            """);
        await SeedQuotaOrderAsync(9744, 9741);
        await _fixture.ExecuteAsync("update orders set qr_content='other-member' where id=9744");
        await SeedQuotaOrderAsync(9745, 9740); // No QR and no money received.

        const string route = "/api/transactions";
        string member = await LoginAsync("qr9740@example.test");
        using var response = await SendAsync(HttpMethod.Get, route + "?memberId=9741", member);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(4, body.GetProperty("totalCount").GetInt32());
        var items = body.GetProperty("items").EnumerateArray().ToArray();
        var first = items.Single(x => x.GetProperty("transactionCode").GetString() == "TX-9742");
        Assert.Equal(77000, first.GetProperty("amount").GetInt64());
        Assert.Equal("NEEDS_REVIEW", first.GetProperty("status").GetString());
        Assert.Equal(new DateTime(2026, 1, 3, 1, 0, 0, DateTimeKind.Utc), first.GetProperty("qrCreatedAt").GetDateTime());
        Assert.Equal(first.GetProperty("qrCreatedAt").GetDateTime().AddMinutes(1), first.GetProperty("paidAt").GetDateTime());
        var duplicate = items.Single(x => x.GetProperty("transactionCode").GetString() == "TX-9742-B");
        Assert.Equal("DUPLICATE", duplicate.GetProperty("status").GetString());
        var cash = items.Single(x => x.GetProperty("method").GetString() == "CASH");
        Assert.Equal("GD00009743", cash.GetProperty("transactionCode").GetString());
        Assert.Equal(100000, cash.GetProperty("amount").GetInt64());
        Assert.Equal(JsonValueKind.Null, cash.GetProperty("qrCreatedAt").ValueKind);
        var cancelled = items.Single(x => x.GetProperty("transactionCode").ValueKind == JsonValueKind.Null);
        Assert.Equal("CANCELLED", cancelled.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, cancelled.GetProperty("paidAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, cancelled.GetProperty("qrCreatedAt").ValueKind);

        using var next = await SendAsync(HttpMethod.Get, route + "?page=2&pageSize=1", member);
        var nextPage = await next.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(4, nextPage.GetProperty("totalCount").GetInt32());
        Assert.Equal(items[1].GetRawText(), nextPage.GetProperty("items")[0].GetRawText());
        string manager = await LoginAsync("payment-manager@example.test");
        using var cashSearch = await SendAsync(HttpMethod.Get, route + "?keyword=gd00009743", manager);
        var cashRows = (await cashSearch.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("items");
        Assert.Equal("GD00009743", Assert.Single(cashRows.EnumerateArray()).GetProperty("transactionCode").GetString());

        using var all = await SendAsync(HttpMethod.Get, route + "?pageSize=100", manager);
        var managerRows = (await all.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("items").EnumerateArray().ToList();
        Assert.Contains(managerRows, x => x.GetProperty("transactionCode").GetString() == "TX-9742");
        using var filtered = await SendAsync(HttpMethod.Get, route +
            "?memberId=9740&keyword=M009740&method=VIETQR&status=DUPLICATE&fromDate=2026-01-03&toDate=2026-01-03", manager);
        var match = Assert.Single((await filtered.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("items").EnumerateArray());
        Assert.Equal(9742, match.GetProperty("orderId").GetInt32());
        Assert.Equal("QR quota test", match.GetProperty("memberName").GetString());
        Assert.Equal("M009740", match.GetProperty("memberCode").GetString());
        Assert.Equal("TX-9742-B", match.GetProperty("providerTxnId").GetString());
        Assert.NotEqual(default, match.GetProperty("orderCreatedAt").GetDateTime());
        Assert.Contains(managerRows, x => x.GetProperty("orderCode").GetString() == "DH00009744" && x.GetProperty("status").GetString() == "PENDING");
        await _fixture.ExecuteAsync("update orders set expires_at=now()-interval '1 second' where id=9744");
        string other = await LoginAsync("qr9741@example.test");
        using var expired = await SendAsync(HttpMethod.Get, route, other);
        var expiredRows = (await expired.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("items");
        Assert.Equal("EXPIRED", Assert.Single(expiredRows.EnumerateArray()).GetProperty("status").GetString());
        await _fixture.ExecuteAsync("update orders set status='CANCELLED' where id=9744");
        using var closed = await SendAsync(HttpMethod.Get, route, other);
        var closedRows = (await closed.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("items");
        Assert.Equal("CANCELLED", Assert.Single(closedRows.EnumerateArray()).GetProperty("status").GetString());
    }

    [PostgresFact]
    public async Task ReceptionistsCanHandOverAndSettleOrdersButCannotCancelMembershipOrders()
    {
        await SeedMembershipOrderAsync();
        await SeedQrAccountAsync(9780, "RECEPTIONIST");
        await SeedQrAccountAsync(9781, "RECEPTIONIST");
        await SeedQrAccountAsync(9782);
        await SeedQuotaOrderAsync(9783, 9782);
        await _fixture.ExecuteAsync("update orders set created_by=9780 where id=9783");
        string creator = await LoginAsync("qr9780@example.test");
        string colleague = await LoginAsync("qr9781@example.test");
        string manager = await LoginAsync("payment-manager@example.test");
        string member = await LoginAsync("qr9782@example.test");

        const string order = "/api/orders/9783";
        foreach (string token in new[] { creator, colleague, manager, member })
        {
            using var detail = await SendAsync(HttpMethod.Get, order, token);
            Assert.Equal(HttpStatusCode.OK, detail.StatusCode);
            using var qr = await SendAsync(HttpMethod.Post, order + "/qr", token);
            Assert.Equal(HttpStatusCode.OK, qr.StatusCode);
        }

        using var mismatch = await _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr",
            SignWebhook(9783, 95000, "handover-9783"));
        Assert.Equal(HttpStatusCode.OK, mismatch.StatusCode);
        await SeedQuotaOrderAsync(9784, 9782);
        await _fixture.ExecuteAsync("update orders set created_by=9780 where id=9784");
        using var visible = await SendAsync(HttpMethod.Get, "/api/orders?memberId=9782&pageSize=1", colleague);
        var page = await visible.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, page.GetProperty("totalCount").GetInt32());
        Assert.Equal(9784, page.GetProperty("items")[0].GetProperty("id").GetInt32());

        using var queue = await SendAsync(HttpMethod.Get, "/api/billing/needs-action?type=ORDER&pageSize=100", colleague);
        Assert.Equal(HttpStatusCode.OK, queue.StatusCode);
        var rows = (await queue.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("items");
        Assert.Contains(rows.EnumerateArray(), row => row.GetProperty("id").GetInt32() == 9783);
        using var resolve = await SendAsync(HttpMethod.Post, "/api/billing/needs-action/9783/resolve", colleague,
            new { action = "ACCEPT" });
        Assert.Equal(HttpStatusCode.NotFound, resolve.StatusCode);
        using var cash = await SendAsync(HttpMethod.Post, "/api/orders/9784/cash", colleague, new { amountReceived = 100000 });
        Assert.Equal(HttpStatusCode.OK, cash.StatusCode);
        await SeedQuotaOrderAsync(9785, 9782);
        await _fixture.ExecuteAsync("update orders set created_by=9780 where id=9785");
        using var cancel = await SendAsync(HttpMethod.Post, "/api/orders/9785/cancel", colleague);
        Assert.Equal(HttpStatusCode.Forbidden, cancel.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Post, "/api/orders/9785/cancel", creator)).StatusCode);
        using var search = await SendAsync(HttpMethod.Get, "/api/orders?keyword=dh00009785&status=PENDING&pageSize=1", colleague);
        var result = await search.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1, result.GetProperty("totalCount").GetInt32());
        Assert.Equal(9785, Assert.Single(result.GetProperty("items").EnumerateArray()).GetProperty("id").GetInt32());
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(HttpMethod.Post, "/api/orders/9785/cancel", manager)).StatusCode);
    }

    private async Task SeedQrAccountAsync(int id, string role = "MEMBER")
    {
        await _fixture.ExecuteAsync("""
            insert into users(id,email,full_name,role_id,password_hash)
            select @id, @email, 'QR quota test', (select id from roles where code=@role), password_hash from users where id=9902;
            insert into member_profiles(user_id,member_code,date_of_birth,gender) values (@id,@code,'2000-01-01','FEMALE')
            """, ("id", id), ("email", $"qr{id}@example.test"), ("role", role), ("code", $"M{id:D6}"));
    }

    private async Task SeedQuotaOrderAsync(int id, int memberId)
    {
        await _fixture.ExecuteAsync("""
            insert into memberships(id,member_id,plan_id,duration_days,start_date,end_date,price,status)
            values (@id,@member,9903,30,current_date,current_date+29,100000,'PENDING_PAYMENT');
            insert into orders(id,order_code,member_id,order_type,membership_id,amount,status,expires_at)
            values (@id,@code,@member,'MEMBERSHIP',@id,100000,'PENDING',now()+interval '15 minutes')
            """, ("id", id), ("code", $"DH{id:D8}"), ("member", memberId));
    }

    private async Task SeedMembershipOrderAsync()
    {
        var manager = new User { Email = "payment-manager@example.test", FullName = "Payment Manager" };
        var member = new User { Email = "payment-member@example.test", FullName = "Payment Member" };
        var hasher = new PasswordHasher<User>();
        string managerHash = hasher.HashPassword(manager, "Passphrase12");
        string memberHash = hasher.HashPassword(member, "Passphrase12");

        await _fixture.ExecuteAsync(
            "INSERT INTO users (id, email, full_name, role_id, password_hash) VALUES (9901, @managerEmail, @managerName, (SELECT id FROM roles WHERE code = 'MANAGER'), @managerHash), (9902, @memberEmail, @memberName, (SELECT id FROM roles WHERE code = 'MEMBER'), @memberHash) ON CONFLICT DO NOTHING",
            ("managerEmail", manager.Email), ("managerName", manager.FullName), ("managerHash", managerHash),
            ("memberEmail", member.Email), ("memberName", member.FullName), ("memberHash", memberHash));
        await _fixture.ExecuteAsync(
            "INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender) VALUES (9902, 'M009902', '2000-01-01', 'FEMALE') ON CONFLICT DO NOTHING");
        await _fixture.ExecuteAsync(
            "INSERT INTO membership_plans (id, name, price, duration_days) VALUES (9903, 'Payment plan', 100000, 30) ON CONFLICT DO NOTHING");
        await _fixture.ExecuteAsync(
            "INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price, status) VALUES (9904, 9902, 9903, 30, current_date, current_date + 29, 100000, 'PENDING_PAYMENT') ON CONFLICT DO NOTHING");
        await _fixture.ExecuteAsync(
            "INSERT INTO orders (id, order_code, member_id, order_type, membership_id, amount, status, expires_at, created_by) VALUES (9905, 'DH00009905', 9902, 'MEMBERSHIP', 9904, 100000, 'PENDING', now() + interval '10 minutes', 9901) ON CONFLICT DO NOTHING");
    }

    private async Task<string> LoginAsync(string email)
    {
        using var response = await _fixture.Client.PostAsJsonAsync("/api/auth/login",
            new { email, password = "Passphrase12" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        return body.GetProperty("accessToken").GetString()!;
    }

    private Task<HttpResponseMessage> SendCashAsync(string token)
    {
        return SendAsync(HttpMethod.Post, "/api/orders/9905/cash", token,
            new { amountReceived = 150000, note = "Paid at desk" });
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string route, string token, object? body = null)
    {
        using var request = new HttpRequestMessage(method, route);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body != null)
        {
            request.Content = JsonContent.Create(body);
        }

        return await _fixture.Client.SendAsync(request);
    }
}
