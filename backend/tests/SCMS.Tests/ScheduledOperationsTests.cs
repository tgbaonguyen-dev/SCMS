using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using SCMS.Business.Services.Identity;
using SCMS.Business.Services.Notifications;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public sealed class ScheduledOperationsTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _fixture;

    public ScheduledOperationsTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    private async Task RunAsync(Func<CenterJobs, Task> run)
    {
        using var scope = _fixture.Services.CreateScope();
        await run(scope.ServiceProvider.GetRequiredService<CenterJobs>());
    }

    [PostgresFact]
    public async Task ClassAndSessionJobsNotifyOnceAndReleaseExpiredSeats()
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id,email,full_name,role_id) VALUES
                (751,'coach751@example.test','Coach',2),(752,'member752@example.test','Member',3),
                (753,'member753@example.test','Pending',3);
            INSERT INTO sports (id,name) VALUES (751,'Test sport');
            INSERT INTO rooms (id,name,room_type,capacity) VALUES (751,'Test room','Studio',10);
            INSERT INTO courses (id,sport_id,name,standard_sessions,min_capacity,learning_outcome,syllabus,suggested_price)
            VALUES (751,751,'Test course',1,2,'Learn','Practice',100);
            INSERT INTO classes (id,course_id,name,coach_id,room_id,capacity,price,start_date,end_date,days_of_week,start_time,end_time,status,created_by)
            VALUES (751,751,'Test class',751,751,10,100,current_date,current_date,ARRAY[1]::smallint[],'09:00','10:00','OPEN',1);
            INSERT INTO sessions (id,class_id,seq_no,starts_at,ends_at,room_id,coach_id,status)
            VALUES (751,751,1,now()+interval '110 minutes',now()+interval '170 minutes',751,751,'SCHEDULED');
            INSERT INTO enrollments (id,class_id,member_id,status) VALUES (752,751,752,'ENROLLED'),(753,751,753,'PENDING_PAYMENT');
            INSERT INTO orders (order_code,member_id,order_type,enrollment_id,amount,expires_at,created_at)
            VALUES ('DH00000753',753,'CLASS',753,100,now()-interval '1 second',now()-interval '15 minutes 1 second');
            """);
        await _fixture.RunPaymentExpiryAsync();
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE id=753 AND status='EXPIRED'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE class_id=751 AND status IN ('ENROLLED','PENDING_PAYMENT')"));
        await _fixture.ExecuteAsync("UPDATE system_settings SET value='1' WHERE key='class.session_reminder_hours'");
        await RunAsync(j => j.RemindSessionsAsync());
        Assert.Equal(0, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE event_type='SESSION_REMINDER'"));
        await _fixture.ExecuteAsync("UPDATE system_settings SET value='2' WHERE key='class.session_reminder_hours'");
        await Task.WhenAll(RunAsync(j => j.RemindSessionsAsync()), RunAsync(j => j.RemindSessionsAsync()));
        await Task.WhenAll(RunAsync(j => j.WarnLowEnrollmentAsync()), RunAsync(j => j.WarnLowEnrollmentAsync()));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE event_type='SESSION_REMINDER'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE event_type='LOW_ENROLLMENT' AND user_id=1"));
        await _fixture.ExecuteAsync("UPDATE sessions SET starts_at=now()-interval '1 minute' WHERE id=751");
        await RunAsync(j => j.AdvanceClassesAsync());
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM classes WHERE id=751 AND status='ONGOING'"));
        await _fixture.ExecuteAsync("UPDATE sessions SET ends_at=now()-interval '1 second' WHERE id=751");
        await RunAsync(j => j.AdvanceClassesAsync());
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM classes WHERE id=751 AND status='FINISHED' AND finished_at IS NOT NULL"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM sessions WHERE id=751 AND status='COMPLETED'"));
        await Task.WhenAll(RunAsync(j => j.InviteReviewsAsync()), RunAsync(j => j.InviteReviewsAsync()));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE event_type='REVIEW_INVITE' AND user_id=752"));
        await _fixture.ExecuteAsync("UPDATE sessions SET starts_at=now()-interval '2 days',ends_at=now()-interval '47 hours' WHERE id=751");
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id,email,full_name,role_id) VALUES (754,'present754@example.test','Present',3);
            INSERT INTO enrollments (class_id,member_id,status) VALUES (751,754,'ENROLLED');
            INSERT INTO attendances (session_id,member_id,status,recorded_by) VALUES (751,754,'PRESENT',751);
            """);
        await Task.WhenAll(RunAsync(j => j.CloseAttendanceAsync()), RunAsync(j => j.CloseAttendanceAsync()));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM attendances WHERE session_id=751 AND member_id=754 AND status='PRESENT' AND recorded_by=751"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM attendances WHERE session_id=751 AND member_id=752 AND status='ABSENT' AND recorded_by IS NULL"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM sessions WHERE id=751 AND attendance_locked_at IS NOT NULL"));
        await _fixture.ExecuteAsync("UPDATE enrollments SET status='AWAITING_CHOICE',choice_deadline=now()-interval '1 hour' WHERE id=752");
        await RunAsync(j => j.ExpireChoicesAsync());
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM enrollments WHERE id=752 AND status='PENDING_DECISION'"));
    }

    [PostgresFact]
    public async Task NotificationApiScopesCountsAndReadOperationsToTheSignedInMember()
    {
        var user = new User { Email = "inbox@example.test", FullName = "Inbox" };
        string hash = new AuthPasswordHasher().Hash(user, "Passphrase12");
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id,email,full_name,role_id,password_hash,status,must_change_password)
            VALUES (798,'inbox@example.test','Inbox',3,@hash,'ACTIVE',false);
            INSERT INTO notifications (id,user_id,event_type,title,content)
            VALUES (7901,798,'TEST','Mine','A'),(7902,798,'TEST','Mine','B'),(7903,1,'TEST','Other','C');
            """, ("hash", hash));
        using var client = _fixture.CreateIsolatedClient();
        const string inbox = "/api/notifications/me";
        using var anonymous = await client.GetAsync(inbox);
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
        using var login = await client.PostAsJsonAsync("/api/auth/login", new { email = user.Email, password = "Passphrase12" });
        login.EnsureSuccessStatusCode();
        var session = await login.Content.ReadFromJsonAsync<JsonElement>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.GetProperty("accessToken").GetString());
        var page = await client.GetFromJsonAsync<JsonElement>(inbox + "?unreadOnly=true&page=1&pageSize=1");
        Assert.Equal(2, page.GetProperty("totalCount").GetInt32());
        Assert.Equal(2, page.GetProperty("unreadCount").GetInt32());
        Assert.Equal(1, page.GetProperty("items").GetArrayLength());
        using var other = await client.PatchAsync("/api/notifications/7903/read", null);
        Assert.Equal(HttpStatusCode.NotFound, other.StatusCode);
        for (int i = 0; i < 2; i++)
        {
            using var own = await client.PatchAsync("/api/notifications/7901/read", null);
            Assert.Equal(HttpStatusCode.NoContent, own.StatusCode);
        }
        var remaining = await client.GetFromJsonAsync<JsonElement>(inbox + "?unreadOnly=true");
        Assert.Equal(1, remaining.GetProperty("unreadCount").GetInt32());
        using var all = await client.PostAsync(inbox + "/read-all", null);
        Assert.Equal(HttpStatusCode.NoContent, all.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE id=7903 AND read_at IS NULL"));
        var empty = await client.GetFromJsonAsync<JsonElement>(inbox + "?unreadOnly=true");
        Assert.Equal(0, empty.GetProperty("items").GetArrayLength());
    }

    [PostgresFact]
    public async Task MembershipChangesActivateSuccessorsAndSuppressDuplicateReminders()
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id,email,full_name,role_id)
            SELECT id,'member'||id||'@example.test','Member',3 FROM generate_series(791,793) id;
            INSERT INTO membership_plans (id,name,price,duration_days) VALUES (791,'Test plan',100,10);
            INSERT INTO memberships (id,member_id,plan_id,duration_days,start_date,end_date,price,status)
            SELECT id,member_id,791,10,day+start_offset,day+end_offset,100,status
            FROM (VALUES (791,791,-10,-1,'ACTIVE'),(792,791,0,9,'PENDING_START'),
                (793,792,-2,7,'ACTIVE'),(794,792,8,17,'PENDING_START'),(795,793,-2,7,'ACTIVE'))
                AS rows(id,member_id,start_offset,end_offset,status)
            CROSS JOIN (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day) calendar;
            """);
        await RunAsync(j => j.AdvanceMembershipsAsync());
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM memberships WHERE id=791 AND status='EXPIRED'"));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM memberships WHERE id=792 AND status='ACTIVE'"));
        await Task.WhenAll(RunAsync(j => j.RemindMembershipsAsync()), RunAsync(j => j.RemindMembershipsAsync()));
        Assert.Equal(1, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE event_type='MEMBERSHIP_EXPIRING' AND user_id=793"));
        Assert.Equal(0, await _fixture.CountAsync("SELECT count(*) FROM notifications WHERE event_type='MEMBERSHIP_EXPIRING' AND user_id=792"));
        Assert.Equal(1, _fixture.CountNotificationEmails("member793@example.test", "Gói thành viên sắp hết hạn"));
        Assert.Equal(0, _fixture.CountNotificationEmails("member792@example.test", "Gói thành viên sắp hết hạn"));
    }
}
