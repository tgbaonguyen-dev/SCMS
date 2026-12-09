using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using SCMS.Business.Services.Payments;

namespace SCMS.Tests;

public sealed class PaymentMaintenancePostgresTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _fixture;

    public PaymentMaintenancePostgresTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [PostgresFact]
    public async Task GatewayOutageDoesNotPreventExpiryAndNextTickRetriesTheSameLink()
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id,email,full_name,role_id) VALUES (9601,'qrretry@example.test','QR retry',3);
            INSERT INTO membership_plans (id,name,price,duration_days) VALUES (9601,'Retry plan',1000,30);
            INSERT INTO memberships (id,member_id,plan_id,duration_days,start_date,end_date,price)
            VALUES (9601,9601,9601,30,current_date,current_date+29,1000);
            INSERT INTO orders (id,order_code,member_id,order_type,membership_id,amount,expires_at,provider_ref)
            VALUES (9601,'DH00009601',9601,'MEMBERSHIP',9601,1000,now()-interval '1 minute','qr-9601');
            """);
        var handler = new RecoveringCancelHandler();
        using var client = new HttpClient(handler);
        var gateway = new PayOsGateway(client, Options.Create(new PayOsOptions()));
        using var scope = _fixture.Services.CreateScope();
        var job = ActivatorUtilities.CreateInstance<PaymentMaintenanceService>(scope.ServiceProvider, gateway);
        await job.ExpirePendingOrdersAsync();
        await job.CancelExpiredQrAsync();
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id=9601 AND status='EXPIRED' AND qr_cancel_pending"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM memberships WHERE id=9601 AND status='CANCELLED'"));
        handler.Available = true;
        await job.CancelExpiredQrAsync();
        await job.CancelExpiredQrAsync();
        Assert.Equal(2, handler.CancelAttempts);
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id=9601 AND NOT qr_cancel_pending"));
    }

    private sealed class RecoveringCancelHandler : HttpMessageHandler
    {
        public bool Available { get; set; }
        public int CancelAttempts { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            string link = request.RequestUri!.Segments[3].TrimEnd('/');
            bool isTarget = link == "qr-9601";
            if (isTarget && request.Method == HttpMethod.Post)
            {
                CancelAttempts++;
            }
            var response = !isTarget || Available
                ? new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(new { code = "00", data = new { id = link, status = "CANCELLED" } }) }
                : new HttpResponseMessage(HttpStatusCode.ServiceUnavailable);
            return Task.FromResult(response);
        }
    }

    [PostgresFact]
    public async Task OneExpiryTickDrainsMoreThanOnePageOfOverdueOrders()
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id,email,full_name,role_id) SELECT n,'batch'||n||'@example.test','Batch Member',3 FROM generate_series(9400,9500) n;
            INSERT INTO membership_plans (id,name,price,duration_days) VALUES (9400,'Batch plan',1000,30);
            INSERT INTO memberships (id,member_id,plan_id,duration_days,start_date,end_date,price)
            SELECT n,n,9400,30,current_date,current_date+29,1000 FROM generate_series(9400,9500) n;
            INSERT INTO orders (order_code,member_id,order_type,membership_id,amount,expires_at)
            SELECT 'DH'||lpad(n::text,8,'0'),n,'MEMBERSHIP',n,1000,now()-interval '1 minute'
            FROM generate_series(9400,9500) n;
            """);
        await _fixture.RunPaymentExpiryAsync();
        Assert.Equal(101, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE member_id BETWEEN 9400 AND 9500 AND status='EXPIRED'"));
    }

    [PostgresFact]
    public async Task ExpiryDiscardsConflictingChangesBeforeProcessingNextOrder()
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id)
            SELECT n, 'member' || n || '@example.test', 'Expiry Member', id
            FROM generate_series(9101, 9102) AS n CROSS JOIN roles WHERE code = 'MEMBER';
            INSERT INTO membership_plans (id, name, price, duration_days)
            VALUES (9101, 'Expiry plan', 1000, 30);
            INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price)
            SELECT n, n, 9101, 30, current_date, current_date + 29, 1000 FROM generate_series(9101, 9102) AS n;
            INSERT INTO orders (id, order_code, member_id, order_type, membership_id, amount, expires_at)
            SELECT n, 'DH' || lpad(n::text, 8, '0'), n, 'MEMBERSHIP', n, 1000, now() - interval '1 minute'
            FROM generate_series(9101, 9102) AS n;

            -- Returning no row from UPDATE reproduces EF's optimistic concurrency result.
            CREATE FUNCTION skip_first_expiry() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                RETURN NULL;
            END;
            $$;
            CREATE TRIGGER skip_first_expiry BEFORE UPDATE ON orders
            FOR EACH ROW WHEN (OLD.id = 9101) EXECUTE FUNCTION skip_first_expiry();
            """);

        await _fixture.RunPaymentExpiryAsync();

        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id = 9101 AND status = 'PENDING'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM memberships WHERE id = 9101 AND status = 'PENDING_PAYMENT'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id = 9102 AND status = 'EXPIRED'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM memberships WHERE id = 9102 AND status = 'CANCELLED'"));
    }

    [PostgresFact]
    public async Task ReconciliationRecordsItsTimestampWhenWebhookWinsDuringProviderLookup()
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id)
            VALUES (9220,'overlap@example.test','Overlap Member',(SELECT id FROM roles WHERE code='MEMBER'));
            INSERT INTO membership_plans (id,name,price,duration_days) VALUES (9220,'Overlap plan',1000,30);
            INSERT INTO memberships (id,member_id,plan_id,duration_days,start_date,end_date,price)
            VALUES (9220,9220,9220,30,current_date,current_date+29,1000);
            INSERT INTO orders (id,order_code,member_id,order_type,membership_id,amount,status,expires_at,provider_ref)
            VALUES (9220,'DH00009220',9220,'MEMBERSHIP',9220,1000,'EXPIRED',now()-interval '1 minute','qr-9220');
            """);
        using var client = new HttpClient(new ConcurrentWebhookHandler(_fixture));
        var gateway = new PayOsGateway(client, Options.Create(new PayOsOptions()));
        using var scope = _fixture.Services.CreateScope();
        var job = ActivatorUtilities.CreateInstance<PaymentMaintenanceService>(scope.ServiceProvider, gateway);
        await job.ReconcileOrdersAsync();
        Assert.Equal(1, await _fixture.CountAsync(
            "SELECT count(*) FROM orders WHERE id=9220 AND status='PAID' AND reconciled_at IS NOT NULL"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM payments WHERE order_id=9220"));
    }

    private sealed class ConcurrentWebhookHandler : HttpMessageHandler
    {
        private readonly AuthPostgresFixture _fixture;

        public ConcurrentWebhookHandler(AuthPostgresFixture fixture)
        {
            _fixture = fixture;
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            if (request.RequestUri!.AbsolutePath != "/v2/payment-requests/qr-9220")
            {
                return new HttpResponseMessage(HttpStatusCode.NotFound);
            }
            using var scope = _fixture.Services.CreateScope();
            var payment = new IncomingPayment(9220, "bank-9220", 1000, DateTime.UtcNow, "{}", "qr-9220");
            await scope.ServiceProvider.GetRequiredService<PaymentService>().RecordIncomingAsync(payment, ct);
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(new
                {
                    code = "00",
                    data = new { id = "qr-9220", orderCode = 9220, transactions = new[] { new { reference = "bank-9220", amount = 1000 } } }
                })
            };
        }
    }

    [PostgresFact]
    public async Task ReconciliationChecksOnlyOverdueQrOrdersWithoutAProviderPayment()
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id)
            VALUES (9200, 'reconcile@example.test', 'Reconciliation Member', (SELECT id FROM roles WHERE code = 'MEMBER'));
            INSERT INTO membership_plans (id, name, price, duration_days) VALUES (9200, 'Reconciliation plan', 1000, 30);
            INSERT INTO memberships (id, member_id, plan_id, duration_days, start_date, end_date, price)
            VALUES (9200, 9200, 9200, 30, current_date, current_date + 29, 1000);
            INSERT INTO orders (id, order_code, member_id, order_type, membership_id, amount, status, expires_at, provider_ref, reconciled_at)
            SELECT id, 'DH' || lpad(id::text, 8, '0'), 9200, 'MEMBERSHIP', 9200, 1000, status,
                   now() + expires_in, provider_ref, now() + last_checked
            FROM (VALUES
                (9199, 'EXPIRED',      interval '-1 hour', 'qr-9199', interval '-30 minutes'),
                (9201, 'PENDING',      interval '-1 minute', 'qr-9201', NULL),
                (9202, 'EXPIRED',      interval '-6 minutes', 'qr-9202', interval '-6 minutes'),
                (9203, 'CANCELLED',    interval '-1 minute', 'qr-9203', NULL),
                (9204, 'PAID',         interval '-1 minute', 'qr-9204', NULL),
                (9205, 'PAID',         interval '-1 minute', 'qr-9205', NULL),
                (9206, 'RESOLVED',     interval '-1 minute', 'qr-9206', NULL),
                (9207, 'NEEDS_REVIEW', interval '-1 minute', 'qr-9207', NULL),
                (9208, 'CANCELLED',    interval '1 hour', 'qr-9208', NULL),
                (9209, 'EXPIRED',      interval '-1 minute', NULL, NULL),
                (9210, 'EXPIRED',      interval '-3 minutes', 'qr-9210', interval '-2 minutes'),
                (9211, 'EXPIRED', interval '-49 hours', 'qr-9211', NULL)
            ) AS orders_to_check(id, status, expires_in, provider_ref, last_checked);
            INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
            VALUES (9204, 'CASH', 1000, NULL, now()), (9205, 'VIETQR', 1000, 'transfer-9205', now());
            CREATE FUNCTION skip_reconciliation_update() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                RETURN NULL;
            END;
            $$;
            CREATE TRIGGER skip_reconciliation BEFORE UPDATE ON orders
            FOR EACH ROW WHEN (OLD.id = 9199) EXECUTE FUNCTION skip_reconciliation_update();
            """);

        // Twelve minutes must leave the six-minute-old QR lookup alone.
        await _fixture.ExecuteAsync("UPDATE system_settings SET value = '12' WHERE key = 'payment.reconcile_interval_minutes'");
        using var scope = _fixture.Services.CreateScope();
        var job = scope.ServiceProvider.GetRequiredService<PaymentMaintenanceService>();
        await job.ReconcileScheduledAsync(DateTimeOffset.UnixEpoch.AddMinutes(23), CancellationToken.None);
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id = 9201 AND reconciled_at IS NULL"));
        await job.ReconcileScheduledAsync(DateTimeOffset.UnixEpoch.AddMinutes(24), CancellationToken.None);
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id = 9201 AND reconciled_at IS NOT NULL"));
        Assert.Equal(1, await _fixture.CountAsync(
            "SELECT count(*) FROM orders WHERE id = 9202 AND reconciled_at < now() - interval '5 minutes'"));
        await _fixture.ExecuteAsync("UPDATE system_settings SET value = '5' WHERE key = 'payment.reconcile_interval_minutes'");
        await _fixture.RunPaymentReconciliationAsync();

        Assert.Equal(1, await _fixture.CountAsync(
            "SELECT count(*) FROM orders WHERE id = 9199 AND reconciled_at < now() - interval '5 minutes'"));
        Assert.Equal(4, await _fixture.CountAsync(
            "SELECT count(*) FROM orders WHERE id BETWEEN 9201 AND 9204 AND reconciled_at > now() - interval '1 minute'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM orders WHERE id = 9211 AND reconciled_at IS NULL"));
        Assert.Equal(5, await _fixture.CountAsync(
            "SELECT count(*) FROM orders WHERE id BETWEEN 9205 AND 9209 AND reconciled_at IS NULL"));
        Assert.Equal(1, await _fixture.CountAsync(
            "SELECT count(*) FROM orders WHERE id = 9210 AND reconciled_at < now() - interval '1 minute'"));
    }
}
