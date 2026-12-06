using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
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
