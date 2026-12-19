using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using SCMS.Business.Services.Membership.Memberships;
using SCMS.Business.Services.Scheduling.Classes;
using SCMS.Business.Services.Training.Extended;
using SCMS.Domain.Entities;

namespace SCMS.Tests;

public class CodexAuditFixesTests : IClassFixture<AuthPostgresFixture>
{
    private readonly AuthPostgresFixture _fixture;

    public CodexAuditFixesTests(AuthPostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public void AdjustMembershipDaysValidator_EnforcesTrimmedReasonLengthBetween5And500()
    {
        var validator = new AdjustMembershipDaysRequestValidator();

        Assert.False(validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 7, Reason = "1234" }).IsValid);
        Assert.False(validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 7, Reason = "   ab   " }).IsValid);
        Assert.True(validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 7, Reason = "Bù bảo trì sân" }).IsValid);
        Assert.False(validator.Validate(new AdjustMembershipDaysRequest { AddedDays = 7, Reason = new string('a', 501) }).IsValid);
    }

    [Fact]
    public void SaveBodyMeasurementValidator_RejectsMoreThanOneDecimalPlace()
    {
        var validator = new SaveBodyMeasurementRequestValidator();

        var invalid = validator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)),
            WeightKg = 65.25m
        });
        Assert.False(invalid.IsValid);

        var valid = validator.Validate(new SaveBodyMeasurementRequest
        {
            MeasuredOn = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)),
            WeightKg = 65.5m,
            BodyFatPct = 18.2m
        });
        Assert.True(valid.IsValid);
    }

    [Fact]
    public void PreviewScheduleValidator_RejectsNullSessionOverrideItem()
    {
        var validator = new PreviewScheduleRequestValidator();

        var result = validator.Validate(new PreviewScheduleRequest
        {
            CourseId = 1,
            CoachId = 2,
            RoomId = 3,
            StartDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(5),
            DaysOfWeek = [1, 3],
            StartTime = new TimeOnly(8, 0),
            EndTime = new TimeOnly(9, 0),
            SessionOverrides = [null!]
        });

        Assert.False(result.IsValid);
    }

    [PostgresFact]
    public async Task B01_TransferToFreeClass_CancelsWithoutRefund()
    {
        const int g = 9100;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES (@g + 10, 'b01@test.local', 'Member B01', 3);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES
                (@g + 1, @g, 'Paid Class B01', @g + 1, @g, 20, 100000, current_date + 7, current_date + 30, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'CANCELLED', @g),
                (@g + 2, @g, 'Free Class B01', @g + 1, @g, 20, 0, current_date + 7, current_date + 30, ARRAY[2]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g);
            INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
            VALUES (@g + 2, 1, now() + interval '7 days', now() + interval '7 days 1 hour', @g, @g + 1, 'SCHEDULED');
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 21, @g + 1, @g + 10, 'AWAITING_CHOICE');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, paid_at, expires_at)
            VALUES (@g + 31, 'DH00009131', @g + 10, 'CLASS', @g + 21, 100000, 'PAID', now(), now() + interval '15 minutes');
            INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
            VALUES (@g + 31, 'VIETQR', 100000, 'txn-b01', now());
            """, ("g", g));

        using var transfer = await StaffRequestAsync(token, $"/api/enrollments/{g + 21}/cancelled-class-choice",
            new { choice = "TRANSFER", targetClassId = g + 2 });
        Assert.Equal(HttpStatusCode.OK, transfer.StatusCode);
        int newEnrollmentId = await _fixture.CountAsync(
            $"SELECT id FROM enrollments WHERE class_id = {g + 2} AND member_id = {g + 10} AND status = 'ENROLLED'");

        using var cancel = await StaffRequestAsync(token, $"/api/enrollments/{newEnrollmentId}/cancel",
            new { reason = "Học viên hủy lớp miễn phí" });
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);
        JsonElement cancelJson = await cancel.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("CANCELLED", cancelJson.GetProperty("status").GetString());
    }

    [PostgresFact]
    public async Task B02_NonTransferredOverpayment_RefundsFullRecognizedAmount()
    {
        const int g = 9200;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES (@g + 10, 'b02@test.local', 'Member B02', 3);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES (@g + 1, @g, 'Overpay Class B02', @g + 1, @g, 20, 100000, current_date + 7, current_date + 30, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g);
            INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
            VALUES (@g + 1, 1, now() + interval '7 days', now() + interval '7 days 1 hour', @g, @g + 1, 'SCHEDULED');
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 21, @g + 1, @g + 10, 'EXPIRED');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, expires_at, review_reason)
            VALUES (@g + 31, 'DH00009231', @g + 10, 'CLASS', @g + 21, 100000, 'NEEDS_REVIEW', now(), 'AMOUNT_MISMATCH');
            INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
            VALUES (@g + 31, 'VIETQR', 120000, 'txn-b02', now());
            """, ("g", g));

        using var accept = await StaffRequestAsync(token, $"/api/billing/needs-action/{g + 31}/resolve",
            new { action = "ACCEPT", note = "Chấp nhận đơn trả thừa" });
        Assert.Equal(HttpStatusCode.NotFound, accept.StatusCode);
        Assert.Equal(0, await _fixture.CountAsync($"SELECT count(*) FROM enrollments WHERE class_id = {g + 1} AND status = 'ENROLLED'"));

        using var queue = await StaffRequestAsync(token, "/api/billing/needs-action?type=ORDER");
        Assert.Equal(HttpStatusCode.OK, queue.StatusCode);
        JsonElement queueJson = await queue.Content.ReadFromJsonAsync<JsonElement>();
        JsonElement row = queueJson.GetProperty("items").EnumerateArray().Single(r => r.GetProperty("id").GetInt32() == g + 31);
        Assert.Equal(100000, row.GetProperty("expectedAmount").GetInt64());
        Assert.Equal(120000, row.GetProperty("receivedAmount").GetInt64());
        Assert.Equal("AMOUNT_MISMATCH", row.GetProperty("reason").GetString());

        using var refund = await StaffRequestAsync(token, "/api/refunds", new
        {
            sourceType = "ORDER",
            sourceId = g + 31,
            amount = 120000,
            transferDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)),
            referenceCode = "FT9231",
            note = "Hoàn đủ khoản thực nhận"
        });
        Assert.Equal(HttpStatusCode.Created, refund.StatusCode);
    }

    [PostgresFact]
    public async Task B03_B04_B05_B06_B07_ClassOverridesOpenAndDismissGuards()
    {
        const int g = 9300;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO rooms (id, name, room_type, capacity) VALUES (@g + 2, 'Small Room B05', 'GENERAL', 5);
            INSERT INTO room_sports (room_id, sport_id) VALUES (@g + 2, @g);
            """, ("g", g));

        DateOnly startDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(5);

        // B06: null element in sessionOverrides returns 400 (never 500).
        using var nullOverride = await StaffRequestAsync(token, "/api/classes/preview-schedule", new
        {
            courseId = g,
            coachId = g + 1,
            roomId = g,
            startDate,
            daysOfWeek = new short[] { 1, 2, 3, 4, 5, 6, 7 },
            startTime = "08:00:00",
            endTime = "09:00:00",
            sessionOverrides = new object?[] { null }
        });
        Assert.Equal(HttpStatusCode.BadRequest, nullOverride.StatusCode);

        // B03: 5-minute session override is rejected with 400.
        using var shortOverride = await StaffRequestAsync(token, "/api/classes/preview-schedule", new
        {
            courseId = g,
            coachId = g + 1,
            roomId = g,
            startDate,
            daysOfWeek = new short[] { 1, 2, 3, 4, 5, 6, 7 },
            startTime = "08:00:00",
            endTime = "09:00:00",
            sessionOverrides = new[] { new { seqNo = 1, startTime = "10:00:00", endTime = "10:05:00" } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, shortOverride.StatusCode);

        // B05: preview checks maxStudents against overridden room capacity (15 > 5).
        using var capPreview = await StaffRequestAsync(token, "/api/classes/preview-schedule", new
        {
            courseId = g,
            coachId = g + 1,
            roomId = g,
            maxStudents = 15,
            startDate,
            daysOfWeek = new short[] { 1, 2, 3, 4, 5, 6, 7 },
            startTime = "08:00:00",
            endTime = "09:00:00",
            sessionOverrides = new[] { new { seqNo = 1, roomId = g + 2 } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, capPreview.StatusCode);

        // Create valid draft with session 1 overridden to 10:00-11:00.
        using var created = await StaffRequestAsync(token, "/api/classes", new
        {
            courseId = g,
            name = "Class B04",
            coachId = g + 1,
            roomId = g,
            maxStudents = 15,
            price = 100000,
            startDate,
            daysOfWeek = new short[] { 1, 2, 3, 4, 5, 6, 7 },
            startTime = "08:00:00",
            endTime = "09:00:00",
            sessionOverrides = new[] { new { seqNo = 1, startTime = "10:00:00", endTime = "11:00:00" } }
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        int classId = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32();

        // B04: tightening center opening hours to 06:00-09:30 blocks opening because session #1 is at 10:00-11:00.
        string tightHours = """[{"day":1,"open":"06:00","close":"09:30","closed":false},{"day":2,"open":"06:00","close":"09:30","closed":false},{"day":3,"open":"06:00","close":"09:30","closed":false},{"day":4,"open":"06:00","close":"09:30","closed":false},{"day":5,"open":"06:00","close":"09:30","closed":false},{"day":6,"open":"06:00","close":"09:30","closed":false},{"day":7,"open":"06:00","close":"09:30","closed":false}]""";
        string normalHours = """[{"day":1,"open":"06:00","close":"21:00","closed":false},{"day":2,"open":"06:00","close":"21:00","closed":false},{"day":3,"open":"06:00","close":"21:00","closed":false},{"day":4,"open":"06:00","close":"21:00","closed":false},{"day":5,"open":"06:00","close":"21:00","closed":false},{"day":6,"open":"06:00","close":"21:00","closed":false},{"day":7,"open":"06:00","close":"21:00","closed":false}]""";
        try
        {
            await _fixture.ExecuteAsync(
                "UPDATE system_settings SET value = @val WHERE key = 'center.opening_hours'",
                ("val", tightHours));

            using var blockedOpen = await StaffRequestAsync(token, $"/api/classes/{classId}/open", new { });
            Assert.Equal(HttpStatusCode.BadRequest, blockedOpen.StatusCode);
        }
        finally
        {
            await _fixture.ExecuteAsync(
                "UPDATE system_settings SET value = @val WHERE key = 'center.opening_hours'",
                ("val", normalHours));
        }

        // Now open succeeds.
        using var opened = await StaffRequestAsync(token, $"/api/classes/{classId}/open", new { });
        Assert.Equal(HttpStatusCode.OK, opened.StatusCode);

        // B07: dismissing low-enrollment warning BEFORE it was warned is rejected (400).
        using var prematureDismiss = await StaffRequestAsync(token, $"/api/classes/{classId}/dismiss-low-enrollment", new { });
        Assert.Equal(HttpStatusCode.BadRequest, prematureDismiss.StatusCode);

        // After warning timestamp is set, dismiss succeeds (200) and second dismiss is idempotent (only 1 audit log — C05).
        await _fixture.ExecuteAsync("UPDATE classes SET low_enrollment_alerted_at = now() WHERE id = @id", ("id", classId));
        using var validDismiss1 = await StaffRequestAsync(token, $"/api/classes/{classId}/dismiss-low-enrollment", new { });
        Assert.Equal(HttpStatusCode.OK, validDismiss1.StatusCode);
        using var validDismiss2 = await StaffRequestAsync(token, $"/api/classes/{classId}/dismiss-low-enrollment", new { });
        Assert.Equal(HttpStatusCode.OK, validDismiss2.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync(
            $"SELECT count(*) FROM audit_logs WHERE action = 'CLASS_LOW_ENROLLMENT_DISMISSED' AND entity_id = '{classId}'"));
    }

    [PostgresFact]
    public async Task C01_TransferPriceDiffUsesActualRecognizedPayment()
    {
        const int g = 9400;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES
                (@g + 10, 'c01a@test.local', 'Member C01A', 3),
                (@g + 11, 'c01b@test.local', 'Member C01B', 3);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES
                (@g + 1, @g, 'Old Class 100k', @g + 1, @g, 20, 100000, current_date + 7, current_date + 30, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'CANCELLED', @g),
                (@g + 2, @g, 'Target Class 110k', @g + 1, @g, 20, 110000, current_date + 7, current_date + 30, ARRAY[2]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g),
                (@g + 3, @g, 'Target Class 90k', @g + 1, @g, 20, 90000, current_date + 7, current_date + 30, ARRAY[3]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g);
            INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status) VALUES
                (@g + 2, 1, now() + interval '7 days', now() + interval '7 days 1 hour', @g, @g + 1, 'SCHEDULED'),
                (@g + 3, 1, now() + interval '8 days', now() + interval '8 days 1 hour', @g, @g + 1, 'SCHEDULED');
            -- Member A paid 120k (overpayment accepted) -> target 110k should enroll immediately with no diff order.
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 21, @g + 1, @g + 10, 'AWAITING_CHOICE');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, resolution, expires_at)
            VALUES (@g + 31, 'DH00009431', @g + 10, 'CLASS', @g + 21, 100000, 'RESOLVED', 'ACCEPTED', now());
            INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at) VALUES (@g + 31, 'VIETQR', 120000, 'txn-c01a', now());
            -- Member B paid 80k (underpayment accepted) -> target 90k should require 10k difference order.
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 22, @g + 1, @g + 11, 'AWAITING_CHOICE');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, resolution, expires_at)
            VALUES (@g + 32, 'DH00009432', @g + 11, 'CLASS', @g + 22, 100000, 'RESOLVED', 'ACCEPTED', now());
            INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at) VALUES (@g + 32, 'VIETQR', 80000, 'txn-c01b', now());
            """, ("g", g));

        using var transferA = await StaffRequestAsync(token, $"/api/enrollments/{g + 21}/cancelled-class-choice",
            new { choice = "TRANSFER", targetClassId = g + 2 });
        Assert.Equal(HttpStatusCode.OK, transferA.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync(
            $"SELECT count(*) FROM enrollments WHERE class_id = {g + 2} AND member_id = {g + 10} AND status = 'ENROLLED'"));

        using var transferB = await StaffRequestAsync(token, $"/api/enrollments/{g + 22}/cancelled-class-choice",
            new { choice = "TRANSFER", targetClassId = g + 3 });
        Assert.Equal(HttpStatusCode.OK, transferB.StatusCode);
        JsonElement jsonB = await transferB.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("PENDING_PAYMENT", jsonB.GetProperty("status").GetString());
        Assert.Equal(10000, jsonB.GetProperty("amount").GetInt64());
    }

    [PostgresFact]
    public async Task C02_C04_OpenRejectsMismatchedSessionCountAndCoachChangePreservesOverrides()
    {
        const int g = 9500;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES (@g + 2, @g || '@audit.coach2', 'Coach Two', 2);
            INSERT INTO coach_sports (coach_id, sport_id) VALUES (@g + 2, @g);
            INSERT INTO rooms (id, name, room_type, capacity) VALUES (@g + 2, 'Override Room C04', 'GENERAL', 15);
            INSERT INTO room_sports (room_id, sport_id) VALUES (@g + 2, @g);
            """, ("g", g));

        DateOnly startDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(5);
        using var created = await StaffRequestAsync(token, "/api/classes", new
        {
            courseId = g,
            name = "Class C02 C04",
            coachId = g + 1,
            roomId = g,
            maxStudents = 15,
            price = 100000,
            startDate,
            daysOfWeek = new short[] { 1, 2, 3, 4, 5, 6, 7 },
            startTime = "08:00:00",
            endTime = "09:00:00",
            sessionOverrides = new[] { new { seqNo = 1, roomId = g + 2, startTime = "10:00:00", endTime = "11:00:00" } }
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        int classId = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32();

        using var tooLarge = new HttpRequestMessage(HttpMethod.Put, $"/api/classes/{classId}")
        {
            Content = JsonContent.Create(new { coachId = g + 2, maxStudents = 16 })
        };
        tooLarge.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var rejected = await _fixture.Client.SendAsync(tooLarge);
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);
        Assert.Contains("Override Room C04", await rejected.Content.ReadAsStringAsync());

        // C04: Updating ONLY coachId preserves the custom room (g + 2) and time (10:00-11:00).
        using var putReq = new HttpRequestMessage(HttpMethod.Put, $"/api/classes/{classId}")
        {
            Content = JsonContent.Create(new { coachId = g + 2 })
        };
        putReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var updated = await _fixture.Client.SendAsync(putReq);
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync(
            $"SELECT count(*) FROM sessions WHERE class_id = {classId} AND seq_no = 1 AND room_id = {g + 2} AND coach_id = {g + 2}"));

        // C02: Increasing course.standard_sessions from 1 to 2 blocks opening the 1-session draft class.
        await _fixture.ExecuteAsync("UPDATE courses SET standard_sessions = 2 WHERE id = @id", ("id", g));
        using var blockedOpen = await StaffRequestAsync(token, $"/api/classes/{classId}/open", new { });
        Assert.Equal(HttpStatusCode.BadRequest, blockedOpen.StatusCode);
    }

    [PostgresFact]
    public async Task Uc10_CheckInEligibilityMatchesProfileAndRechecksBeforeForcedVisit()
    {
        const int g = 29600;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);
        int memberId = g + 10;
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES (@g + 10, 'uc10class@test.local', 'UC10 Class', 3);
            INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender)
            VALUES (@g + 10, 'M029610', '2000-01-01', 'MALE');
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date,
                days_of_week, start_time, end_time, status, created_by)
            VALUES (@g, @g, 'UC10 Class', @g + 1, @g, 20, 100000, current_date + 7, current_date + 30,
                ARRAY[1]::smallint[], '08:00', '09:00', 'OPEN', @g);
            """, ("g", g));

        async Task AssertAccessAsync(bool expected, bool force = false)
        {
            using var detail = await StaffRequestAsync(token, $"/api/members/{memberId}");
            Assert.Equal(HttpStatusCode.OK, detail.StatusCode);
            Assert.Equal(expected, (await detail.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("checkInEligible").GetBoolean());
            using var visit = await StaffRequestAsync(token, "/api/check-ins", new { memberId, force });
            Assert.Equal(expected ? HttpStatusCode.Created : HttpStatusCode.BadRequest, visit.StatusCode);
            if (!expected)
            {
                Assert.Contains("CHECK_IN_NOT_ELIGIBLE", await visit.Content.ReadAsStringAsync());
            }
        }

        await AssertAccessAsync(false);
        await _fixture.ExecuteAsync("INSERT INTO enrollments (class_id, member_id, status) VALUES (@g, @g + 10, 'PENDING_PAYMENT')", ("g", g));
        await AssertAccessAsync(false, true);
        await _fixture.ExecuteAsync("UPDATE enrollments SET status = 'ENROLLED' WHERE class_id = @g", ("g", g));
        await AssertAccessAsync(true);
        await _fixture.ExecuteAsync("UPDATE classes SET status = 'ONGOING' WHERE id = @g", ("g", g));
        await AssertAccessAsync(true, true);
        await _fixture.ExecuteAsync("UPDATE classes SET status = 'FINISHED' WHERE id = @g", ("g", g));
        await AssertAccessAsync(false, true);
        await _fixture.ExecuteAsync("UPDATE classes SET status = 'CANCELLED' WHERE id = @g", ("g", g));
        await AssertAccessAsync(false, true);
    }

    [PostgresFact]
    public async Task Uc10_DuplicateCheckInWithin30MinutesRequiresForceConfirmation()
    {
        const int g = 9600;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES (@g + 10, 'uc10@test.local', 'Member UC10', 3);
            INSERT INTO membership_plans (id, name, price, duration_days) VALUES (@g, 'UC10 Plan', 100000, 30);
            INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status)
            VALUES (@g + 10, @g, 30, current_date - 1, current_date + 28, 100000, 'ACTIVE');
            """, ("g", g));

        HttpResponseMessage[] attempts = await Task.WhenAll(
            StaffRequestAsync(token, "/api/check-ins", new { memberId = g + 10 }),
            StaffRequestAsync(token, "/api/check-ins", new { memberId = g + 10 }));
        using var first = Assert.Single(attempts, response => response.StatusCode == HttpStatusCode.Created);
        using var duplicate = Assert.Single(attempts, response => response.StatusCode == HttpStatusCode.Conflict);
        Assert.Contains("RECENT_CHECK_IN", await duplicate.Content.ReadAsStringAsync());

        using var forced = await StaffRequestAsync(token, "/api/check-ins", new { memberId = g + 10, force = true });
        Assert.Equal(HttpStatusCode.Created, forced.StatusCode);
    }

    [PostgresFact]
    public async Task D01_RejectsChangingAttendanceToAbsentWhenSessionResultExists()
    {
        const int g = 9700;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES (@g + 10, 'd01@test.local', 'Member D01', 3);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES (@g + 1, @g, 'Class D01', @g + 1, @g, 20, 100000, current_date - 1, current_date + 30, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'ONGOING', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
            VALUES (@g + 1, @g + 1, 1, now() - interval '2 days', now() - interval '2 days' + interval '1 hour', @g, @g + 1, 'COMPLETED', now() - interval '1 day');
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 21, @g + 1, @g + 10, 'ENROLLED');
            INSERT INTO attendances (session_id, member_id, status, recorded_by) VALUES (@g + 1, @g + 10, 'PRESENT', @g + 1);
            INSERT INTO session_results (session_id, member_id, completion_level, recorded_by) VALUES (@g + 1, @g + 10, 5, @g + 1);
            """, ("g", g));

        using var putReq = new HttpRequestMessage(HttpMethod.Put, $"/api/sessions/{g + 1}/attendances")
        {
            Content = JsonContent.Create(new
            {
                items = new[] { new { memberId = g + 10, status = "ABSENT" } },
                overrideReason = "Kiểm tra lại điểm danh"
            })
        };
        putReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var resp = await _fixture.Client.SendAsync(putReq);
        Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);

        // E03 & E04: null elements in items or metrics return 400 (never 500 or saved [null]).
        using var nullAttReq = new HttpRequestMessage(HttpMethod.Put, $"/api/sessions/{g + 1}/attendances")
        {
            Content = JsonContent.Create(new { items = new object?[] { null }, overrideReason = "Kiểm tra null" })
        };
        nullAttReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var nullAttResp = await _fixture.Client.SendAsync(nullAttReq);
        Assert.Equal(HttpStatusCode.BadRequest, nullAttResp.StatusCode);

        using var nullMetricReq = new HttpRequestMessage(HttpMethod.Put, $"/api/sessions/{g + 1}/results")
        {
            Content = JsonContent.Create(new
            {
                items = new[] { new { memberId = g + 10, completionLevel = 3, metrics = new object?[] { null } } },
                overrideReason = "Kiểm tra null metric"
            })
        };
        nullMetricReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var nullMetricResp = await _fixture.Client.SendAsync(nullMetricReq);
        Assert.Equal(HttpStatusCode.BadRequest, nullMetricResp.StatusCode);
    }

    [PostgresFact]
    public async Task E02_ClassReportCountsPartiallyRecordedSessionAsUnrecorded()
    {
        const int g = 9800;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES
                (@g + 10, 'e02a@test.local', 'Member A', 3),
                (@g + 11, 'e02b@test.local', 'Member B', 3);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES (@g + 1, @g, 'Class E02', @g + 1, @g, 20, 100000, current_date - 2, current_date + 20, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'ONGOING', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
            VALUES (@g + 1, @g + 1, 1, now() - interval '2 days', now() - interval '2 days' + interval '1 hour', @g, @g + 1, 'COMPLETED', now() - interval '1 day');
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, session_type, cancel_reason) VALUES
                (@g + 2, @g + 1, 2, now() + interval '2 days', now() + interval '2 days 1 hour', @g, @g + 1, 'SCHEDULED', 'EXTRA', NULL),
                (@g + 3, @g + 1, 3, now() + interval '3 days', now() + interval '3 days 1 hour', @g, @g + 1, 'CANCELLED', 'EXTRA', 'Room repair');
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES
                (@g + 21, @g + 1, @g + 10, 'ENROLLED'),
                (@g + 22, @g + 1, @g + 11, 'ENROLLED');
            INSERT INTO attendances (session_id, member_id, status, recorded_by) VALUES
                (@g + 1, @g + 10, 'PRESENT', @g + 1),
                (@g + 1, @g + 11, 'LATE', @g + 1);
            INSERT INTO session_results (session_id, member_id, completion_level, recorded_by) VALUES
                (@g + 1, @g + 10, 4, @g + 1);
            """, ("g", g));

        string from = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-5)).ToString("yyyy-MM-dd");
        string to = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)).ToString("yyyy-MM-dd");
        using var report1 = await StaffRequestAsync(token, $"/api/reports/classes?fromDate={from}&toDate={to}");
        Assert.Equal(HttpStatusCode.OK, report1.StatusCode);
        JsonElement json1 = await report1.Content.ReadFromJsonAsync<JsonElement>();
        JsonElement row1 = json1.GetProperty("classes").EnumerateArray().Single(r => r.GetProperty("classId").GetInt32() == g + 1);
        Assert.Equal(1, row1.GetProperty("standardSessions").GetInt32());
        Assert.Equal(2, row1.GetProperty("actualSessions").GetInt32());
        Assert.Equal(1, row1.GetProperty("completedSessions").GetInt32());
        Assert.Equal(1, row1.GetProperty("unrecordedSessions").GetInt32());

        // After recording the second attended member's result, unrecordedSessions drops to 0.
        await _fixture.ExecuteAsync(
            "INSERT INTO session_results (session_id, member_id, completion_level, recorded_by) VALUES (@s, @m, 5, @c)",
            ("s", g + 1), ("m", g + 11), ("c", g + 1));

        using var report2 = await StaffRequestAsync(token, $"/api/reports/classes?fromDate={from}&toDate={to}");
        Assert.Equal(HttpStatusCode.OK, report2.StatusCode);
        JsonElement json2 = await report2.Content.ReadFromJsonAsync<JsonElement>();
        JsonElement row2 = json2.GetProperty("classes").EnumerateArray().Single(r => r.GetProperty("classId").GetInt32() == g + 1);
        Assert.Equal(0, row2.GetProperty("unrecordedSessions").GetInt32());
    }

    [PostgresFact]
    public async Task G01_RevenueReportCountsRefundAfterClassTransfer()
    {
        const int g = 9900;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES (@g + 10, 'g01@test.local', 'Member G01', 3);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES
                (@g + 1, @g, 'Old 100k G01', @g + 1, @g, 20, 100000, current_date + 7, current_date + 30, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'CANCELLED', @g),
                (@g + 2, @g, 'Cheaper 70k G01', @g + 1, @g, 20, 70000, current_date + 7, current_date + 30, ARRAY[2]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g);
            INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
            VALUES (@g + 2, 1, now() + interval '7 days', now() + interval '7 days 1 hour', @g, @g + 1, 'SCHEDULED');
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 21, @g + 1, @g + 10, 'AWAITING_CHOICE');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, paid_at, expires_at)
            VALUES (@g + 31, 'DH00009931', @g + 10, 'CLASS', @g + 21, 100000, 'PAID', now(), now() + interval '15 minutes');
            INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
            VALUES (@g + 31, 'VIETQR', 100000, 'txn-g01', now());
            """, ("g", g));

        using var transfer = await StaffRequestAsync(token, $"/api/enrollments/{g + 21}/cancelled-class-choice",
            new { choice = "TRANSFER", targetClassId = g + 2 });
        Assert.Equal(HttpStatusCode.OK, transfer.StatusCode);
        int targetEnrollmentId = await _fixture.CountAsync(
            $"SELECT id FROM enrollments WHERE class_id = {g + 2} AND member_id = {g + 10} AND status = 'ENROLLED'");

        using var cancel = await StaffRequestAsync(token, $"/api/enrollments/{targetEnrollmentId}/cancel",
            new { reason = "Học viên hủy lớp đích" });
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

        DateOnly todayVn = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        using var refund = await StaffRequestAsync(token, "/api/refunds", new
        {
            sourceType = "ENROLLMENT",
            sourceId = targetEnrollmentId,
            amount = 70000,
            transferDate = todayVn,
            referenceCode = "FT9931",
            note = "Hoàn 70k sau chuyển lớp"
        });
        Assert.Equal(HttpStatusCode.Created, refund.StatusCode);

        string d = todayVn.ToString("yyyy-MM-dd");
        using var rev = await StaffRequestAsync(token, $"/api/reports/revenue?fromDate={d}&toDate={d}");
        Assert.Equal(HttpStatusCode.OK, rev.StatusCode);
        JsonElement revJson = await rev.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(revJson.GetProperty("refundedAmount").GetInt64() >= 70000);
    }

    [PostgresFact]
    public async Task H01_H02_BlocksEnrollingInEmptySessionClassAndMidnightReschedule()
    {
        const int g = 10100;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES (@g + 10, 'h01@test.local', 'Member H01', 3);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES
                (@g + 1, @g, 'Empty Class H01', @g + 1, @g, 20, 100000, current_date + 7, current_date + 30, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g),
                (@g + 2, @g, 'Midnight Class H02', @g + 1, @g, 20, 100000, current_date + 7, current_date + 30, ARRAY[2]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status) VALUES
                (@g + 1, @g + 1, 1, now() + interval '7 days', now() + interval '7 days 1 hour', @g, @g + 1, 'CANCELLED'),
                (@g + 2, @g + 2, 1, now() + interval '8 days', now() + interval '8 days 1 hour', @g, @g + 1, 'SCHEDULED');
            """, ("g", g));

        // H01: booking-check and enrollment reject class with zero active sessions.
        using var checkResp = await StaffRequestAsync(token, $"/api/classes/{g + 1}/booking-check?memberId={g + 10}");
        Assert.Equal(HttpStatusCode.OK, checkResp.StatusCode);
        JsonElement checkJson = await checkResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(checkJson.GetProperty("canEnroll").GetBoolean());

        using var enrollResp = await StaffRequestAsync(token, "/api/enrollments", new { classId = g + 1, memberId = g + 10 });
        Assert.Equal(HttpStatusCode.BadRequest, enrollResp.StatusCode);

        // H02: rescheduling to 20:00 -> 00:00 next day (Vietnam time) is rejected with 400.
        DateOnly futureVn = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(10);
        DateTime startUtc = DateTime.SpecifyKind(futureVn.ToDateTime(new TimeOnly(20, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime endUtc = DateTime.SpecifyKind(futureVn.AddDays(1).ToDateTime(new TimeOnly(0, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        using var putReq = new HttpRequestMessage(HttpMethod.Put, $"/api/sessions/{g + 2}/reschedule")
        {
            Content = JsonContent.Create(new
            {
                newStartsAt = startUtc,
                newEndsAt = endUtc,
                newRoomId = g,
                reason = "Thử dời sang nửa đêm"
            })
        };
        putReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var reschedResp = await _fixture.Client.SendAsync(putReq);
        Assert.Equal(HttpStatusCode.BadRequest, reschedResp.StatusCode);
    }

    [PostgresFact]
    public async Task I01_I02_I03_I05_OngoingOrderPayment_Uc37Guard_LastSessionCancel_ReminderReset()
    {
        const int g = 10200;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES
                (@g + 10, 'i01@test.local', 'Member I01', 3),
                (@g + 11, 'i02@test.local', 'Member I02', 3);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES
                (@g + 1, @g, 'Ongoing Class I01', @g + 1, @g, 20, 120000, current_date, current_date + 30, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'ONGOING', @g),
                (@g + 2, @g, 'Started Open Class I02', @g + 1, @g, 20, 120000, current_date - 1, current_date + 30, ARRAY[2]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g),
                (@g + 3, @g, 'Single Session Class I03', @g + 1, @g, 20, 120000, current_date + 7, current_date + 30, ARRAY[3]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, reminder_sent_at) VALUES
                (@g + 1, @g + 1, 1, now() - interval '10 minutes', now() + interval '50 minutes', @g, @g + 1, 'SCHEDULED', NULL),
                (@g + 2, @g + 2, 1, now() - interval '3 hours', now() - interval '2 hours', @g, @g + 1, 'SCHEDULED', NULL),
                (@g + 3, @g + 3, 1, now() + interval '7 days', now() + interval '7 days 1 hour', @g, @g + 1, 'SCHEDULED', now() - interval '1 hour');
            -- I01: Pending order & reserved PENDING_PAYMENT seat created before class started.
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 21, @g + 1, @g + 10, 'PENDING_PAYMENT');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, expires_at)
            VALUES (@g + 31, 'DH00010231', @g + 10, 'CLASS', @g + 21, 120000, 'PENDING', now() + interval '14 minutes');
            -- I02: Needs-review order trying to ACCEPT into a class whose first session already started.
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 22, @g + 2, @g + 11, 'EXPIRED');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, expires_at, review_reason)
            VALUES (@g + 32, 'DH00010232', @g + 11, 'CLASS', @g + 22, 120000, 'NEEDS_REVIEW', now(), 'AMOUNT_MISMATCH');
            INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at) VALUES (@g + 32, 'VIETQR', 90000, 'txn-i02', now());
            """, ("g", g));

        // I01: Cash payment completes the reserved PENDING_PAYMENT seat even though class is ONGOING.
        using var cashResp = await StaffRequestAsync(token, $"/api/orders/{g + 31}/cash", new { amountReceived = 120000 });
        Assert.Equal(HttpStatusCode.OK, cashResp.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM enrollments WHERE id = {g + 21} AND status = 'ENROLLED'"));

        // I02: UC37 ACCEPT rejects class whose first session already started.
        using var acceptResp = await StaffRequestAsync(token, $"/api/billing/needs-action/{g + 32}/resolve",
            new { action = "ACCEPT", note = "Thử chấp nhận vào lớp đã khai giảng" });
        Assert.Equal(HttpStatusCode.NotFound, acceptResp.StatusCode);

        // I03: Cancelling the only remaining active session of a class via UC30 is rejected (400).
        using var cancelLastResp = await StaffRequestAsync(token, $"/api/sessions/{g + 3}/cancel",
            new { reason = "Thử hủy buổi cuối", isEmergency = false });
        Assert.Equal(HttpStatusCode.BadRequest, cancelLastResp.StatusCode);

        // I05: Rescheduling session to a different date resets reminder_sent_at to NULL.
        DateOnly newDateVn = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(12);
        DateTime startUtc = DateTime.SpecifyKind(newDateVn.ToDateTime(new TimeOnly(9, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime endUtc = DateTime.SpecifyKind(newDateVn.ToDateTime(new TimeOnly(10, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        using var putReq = new HttpRequestMessage(HttpMethod.Put, $"/api/sessions/{g + 3}/reschedule")
        {
            Content = JsonContent.Create(new { newStartsAt = startUtc, newEndsAt = endUtc, newRoomId = g, reason = "Dời sang ngày mới" })
        };
        putReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var reschedResp = await _fixture.Client.SendAsync(putReq);
        Assert.Equal(HttpStatusCode.OK, reschedResp.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE id = {g + 3} AND reminder_sent_at IS NULL"));

        // I05 same-day: rescheduling to a different time on the same Vietnam date (>2h ahead) also resets reminder_sent_at.
        await _fixture.ExecuteAsync($"UPDATE sessions SET reminder_sent_at = now() WHERE id = {g + 3}");
        DateTime sameDayStartUtc = DateTime.SpecifyKind(newDateVn.ToDateTime(new TimeOnly(14, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime sameDayEndUtc = DateTime.SpecifyKind(newDateVn.ToDateTime(new TimeOnly(15, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        using var sameDayReq = new HttpRequestMessage(HttpMethod.Put, $"/api/sessions/{g + 3}/reschedule")
        {
            Content = JsonContent.Create(new { newStartsAt = sameDayStartUtc, newEndsAt = sameDayEndUtc, newRoomId = g, reason = "Dời giờ cùng ngày" })
        };
        sameDayReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var sameDayResp = await _fixture.Client.SendAsync(sameDayReq);
        Assert.Equal(HttpStatusCode.OK, sameDayResp.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE id = {g + 3} AND reminder_sent_at IS NULL"));
    }

    [PostgresFact]
    public async Task I03_J01_ConcurrentCancelLock_ZeroSessionPaymentGuard_LateWebhookConsistency()
    {
        const int g = 10300;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES
                (@g + 10, 'i03-zero@test.local', 'Member Zero', 3),
                (@g + 11, 'j01-unswept@test.local', 'Member Unswept', 3),
                (@g + 12, 'j01-swept@test.local', 'Member Swept', 3);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES
                (@g + 1, @g, 'Concurrent Cancel Class', @g + 1, @g, 20, 120000, current_date + 7, current_date + 30, ARRAY[1,3]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g),
                (@g + 2, @g, 'Zero Active Session Class', @g + 1, @g, 20, 120000, current_date + 7, current_date + 30, ARRAY[2]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g),
                (@g + 3, @g, 'Ongoing Late Class J01', @g + 1, @g, 20, 120000, current_date, current_date + 30, ARRAY[4]::smallint[], '08:00'::time, '09:00'::time, 'ONGOING', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status) VALUES
                (@g + 1, @g + 1, 1, now() + interval '7 days', now() + interval '7 days 1 hour', @g, @g + 1, 'SCHEDULED'),
                (@g + 2, @g + 1, 2, now() + interval '9 days', now() + interval '9 days 1 hour', @g, @g + 1, 'SCHEDULED'),
                (@g + 3, @g + 2, 1, now() + interval '11 days', now() + interval '11 days 1 hour', @g, @g + 1, 'CANCELLED'),
                (@g + 4, @g + 3, 1, now() - interval '10 minutes', now() + interval '50 minutes', @g, @g + 1, 'SCHEDULED');
            -- Legacy zero-active-session OPEN class with valid PENDING order
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 21, @g + 2, @g + 10, 'PENDING_PAYMENT');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, expires_at)
            VALUES (@g + 31, 'DH00010331', @g + 10, 'CLASS', @g + 21, 120000, 'PENDING', now() + interval '14 minutes');
            -- J01: Two expired orders on the same ONGOING class: one unswept (PENDING), one already swept (EXPIRED)
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES
                (@g + 22, @g + 3, @g + 11, 'PENDING_PAYMENT'),
                (@g + 23, @g + 3, @g + 12, 'EXPIRED');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, expires_at) VALUES
                (@g + 32, 'DH00010332', @g + 11, 'CLASS', @g + 22, 120000, 'PENDING', now() - interval '10 seconds'),
                (@g + 33, 'DH00010333', @g + 12, 'CLASS', @g + 23, 120000, 'EXPIRED', now() - interval '10 seconds');
            """, ("g", g));

        // I03: Two concurrent cancellations on a 2-session class must leave exactly 1 active session.
        Task<HttpResponseMessage> cancelA = StaffRequestAsync(token, $"/api/sessions/{g + 1}/cancel",
            new { reason = "Hủy đồng thời buổi 1", isEmergency = false });
        Task<HttpResponseMessage> cancelB = StaffRequestAsync(token, $"/api/sessions/{g + 2}/cancel",
            new { reason = "Hủy đồng thời buổi 2", isEmergency = false });
        HttpResponseMessage[] cancelResults = await Task.WhenAll(cancelA, cancelB);
        try
        {
            HttpStatusCode[] codes = [cancelResults[0].StatusCode, cancelResults[1].StatusCode];
            Assert.Contains(HttpStatusCode.OK, codes);
            Assert.Contains(HttpStatusCode.BadRequest, codes);
        }
        finally
        {
            foreach (HttpResponseMessage r in cancelResults)
            {
                r.Dispose();
            }
        }
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE class_id = {g + 1} AND status = 'SCHEDULED'"));
        // K01: Class start_date and end_date must match the single remaining scheduled session's Vietnam date.
        Assert.Equal(1, await _fixture.CountAsync($"""
            SELECT count(*) FROM classes c
            JOIN sessions s ON s.class_id = c.id AND s.status = 'SCHEDULED'
            WHERE c.id = {g + 1}
              AND c.start_date = (s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
              AND c.end_date = (s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
            """));

        // I03 defensive: OPEN class with zero active sessions blocks QR, cash, and routes webhook to NEEDS_REVIEW.
        using var qrResp = await StaffRequestAsync(token, $"/api/orders/{g + 31}/qr", new { });
        Assert.Equal(HttpStatusCode.Conflict, qrResp.StatusCode);
        using var cashResp = await StaffRequestAsync(token, $"/api/orders/{g + 31}/cash", new { amountReceived = 120000 });
        Assert.Equal(HttpStatusCode.Conflict, cashResp.StatusCode);
        using var zeroWebhook = await WebhookAsync(g + 31, 120000, $"i03-zero-{g + 31}");
        Assert.Equal(HttpStatusCode.OK, zeroWebhook.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM orders WHERE id = {g + 31} AND status = 'NEEDS_REVIEW' AND review_reason = 'LATE_NO_SEAT'"));
        Assert.Equal(0, await _fixture.CountAsync($"SELECT count(*) FROM enrollments WHERE id = {g + 21} AND status = 'ENROLLED'"));

        // J01: Both unswept PENDING (past expires_at) and swept EXPIRED orders on an ONGOING class route to NEEDS_REVIEW consistently.
        using var unsweptWebhook = await WebhookAsync(g + 32, 120000, $"j01-unswept-{g + 32}");
        Assert.Equal(HttpStatusCode.OK, unsweptWebhook.StatusCode);
        using var sweptWebhook = await WebhookAsync(g + 33, 120000, $"j01-swept-{g + 33}");
        Assert.Equal(HttpStatusCode.OK, sweptWebhook.StatusCode);
        Assert.Equal(2, await _fixture.CountAsync($"SELECT count(*) FROM orders WHERE id IN ({g + 32}, {g + 33}) AND status = 'NEEDS_REVIEW' AND review_reason = 'LATE_NO_SEAT'"));
        Assert.Equal(0, await _fixture.CountAsync($"SELECT count(*) FROM enrollments WHERE id IN ({g + 22}, {g + 23}) AND status = 'ENROLLED'"));
    }

    [PostgresFact]
    public async Task L01_To_L05_HolidayClosureSessionGuardsAndSync()
    {
        const int g = 10400;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);

        DateOnly holidayDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(40);
        // Ensure holidayDate is Monday (ISO 1) so push-to-end lands predictably 7 days later.
        int daysToMonday = ((int)DayOfWeek.Monday - (int)holidayDate.DayOfWeek + 7) % 7;
        holidayDate = holidayDate.AddDays(daysToMonday);
        DateOnly moveDate = holidayDate.AddDays(3);
        DateTime sessionStartUtc = DateTime.SpecifyKind(holidayDate.ToDateTime(new TimeOnly(8, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime sessionEndUtc = DateTime.SpecifyKind(holidayDate.ToDateTime(new TimeOnly(9, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);

        await _fixture.ExecuteAsync("""
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES
                (@g + 1, @g, 'Holiday Single Class L01', @g + 1, @g, 20, 120000, @hDate, @hDate, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g),
                (@g + 2, @g, 'Holiday Push Class L05', @g + 1, @g, 20, 120000, @hDate, @hDate, ARRAY[1]::smallint[], '10:00'::time, '11:00'::time, 'OPEN', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, reminder_sent_at) VALUES
                (@g + 1, @g + 1, 1, @sStart, @sEnd, @g, @g + 1, 'SCHEDULED', now() - interval '1 hour'),
                (@g + 2, @g + 2, 1, @sStart + interval '2 hours', @sEnd + interval '2 hours', @g, @g + 1, 'SCHEDULED', now() - interval '1 hour');
            """, ("g", g), ("hDate", holidayDate), ("sStart", sessionStartUtc), ("sEnd", sessionEndUtc));

        // L01: Cancelling the last remaining active session via UC26 holiday creation must be rejected (400).
        using var l01Resp = await StaffRequestAsync(token, "/api/holiday-closures", new
        {
            name = "Holiday L01",
            startDate = holidayDate,
            endDate = holidayDate,
            sessionActions = new object[] { new { sessionId = g + 2, action = "PUSH_TO_END" }, new { sessionId = g + 1, action = "CANCEL", reason = "Bảo trì phòng", isEmergency = false } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, l01Resp.StatusCode);

        // L02: Rescheduling outside opening hours (22:00-23:00 VN) via UC26 must be rejected (400).
        DateTime outsideStartUtc = DateTime.SpecifyKind(moveDate.ToDateTime(new TimeOnly(22, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime outsideEndUtc = DateTime.SpecifyKind(moveDate.ToDateTime(new TimeOnly(23, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        using var l02Resp = await StaffRequestAsync(token, "/api/holiday-closures", new
        {
            name = "Holiday L02",
            startDate = holidayDate,
            endDate = holidayDate,
            sessionActions = new object[] { new { sessionId = g + 2, action = "PUSH_TO_END" }, new { sessionId = g + 1, action = "RESCHEDULE", newStartsAt = outsideStartUtc, newEndsAt = outsideEndUtc, isEmergency = false } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, l02Resp.StatusCode);

        // L04: Rescheduling with changed duration (90 min instead of 60 min) via UC26 must be rejected (400).
        DateTime durStartUtc = DateTime.SpecifyKind(moveDate.ToDateTime(new TimeOnly(10, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime durEndUtc = DateTime.SpecifyKind(moveDate.ToDateTime(new TimeOnly(11, 30)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        using var l04Resp = await StaffRequestAsync(token, "/api/holiday-closures", new
        {
            name = "Holiday L04",
            startDate = holidayDate,
            endDate = holidayDate,
            sessionActions = new object[] { new { sessionId = g + 2, action = "PUSH_TO_END" }, new { sessionId = g + 1, action = "RESCHEDULE", newStartsAt = durStartUtc, newEndsAt = durEndUtc, isEmergency = false } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, l04Resp.StatusCode);

        // L03 + L05: Valid 60-min reschedule inside opening hours updates class dates & resets reminder_sent_at;
        // pushing session g+2 to end also updates class dates & resets reminder_sent_at.
        DateTime validEndUtc = DateTime.SpecifyKind(moveDate.ToDateTime(new TimeOnly(11, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        using var validResp = await StaffRequestAsync(token, "/api/holiday-closures", new
        {
            name = "Holiday L03 L05",
            startDate = holidayDate,
            endDate = holidayDate,
            sessionActions = new object[]
            {
                new { sessionId = g + 1, action = "RESCHEDULE", newStartsAt = durStartUtc, newEndsAt = validEndUtc, isEmergency = false },
                new { sessionId = g + 2, action = "PUSH_TO_END", isEmergency = false }
            }
        });
        Assert.Equal(HttpStatusCode.Created, validResp.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM classes WHERE id = {g + 1} AND start_date = '{moveDate:yyyy-MM-dd}' AND end_date = '{moveDate:yyyy-MM-dd}'"));
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE id = {g + 1} AND reminder_sent_at IS NULL"));
        DateOnly pushedDate = holidayDate.AddDays(7);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM classes WHERE id = {g + 2} AND start_date = '{pushedDate:yyyy-MM-dd}' AND end_date = '{pushedDate:yyyy-MM-dd}'"));
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE id = {g + 2} AND reminder_sent_at IS NULL"));
    }

    [PostgresFact]
    public async Task M01_To_M07_And_H10_RoomClosureGuards_NameValidation_CoachReportThreshold()
    {
        const int g = 10500;
        await SeedBaseAsync(g);
        string mgrToken = await ManagerTokenAsync(g);

        DateOnly closureDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(50);
        DateOnly moveDate = closureDate.AddDays(2);
        DateTime sessionStartUtc = DateTime.SpecifyKind(closureDate.ToDateTime(new TimeOnly(8, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime sessionEndUtc = DateTime.SpecifyKind(closureDate.ToDateTime(new TimeOnly(9, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);

        var coach = new User { Email = $"{g + 1}@audit.coach", FullName = "Coach" };
        string hash = new PasswordHasher<User>().HashPassword(coach, "Passphrase12");
        await _fixture.ExecuteAsync("""
            UPDATE users SET password_hash = @hash WHERE id = @g + 1;
            INSERT INTO role_permissions (role_id, permission_id, is_enabled, is_default)
            SELECT 2, id, true, false FROM permissions WHERE code = 'report.class'
            ON CONFLICT (role_id, permission_id) DO UPDATE SET is_enabled = true;
            INSERT INTO users (id, email, full_name, role_id, password_hash) VALUES
                (@g + 10, 'm04@test.local', 'Valid Member', 3, @hash);
            INSERT INTO member_profiles (user_id, member_code, date_of_birth, gender)
            VALUES (@g + 10, 'M010510', '2000-01-01', 'MALE');
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES
                (@g + 1, @g, 'Room Closure Single Class M01', @g + 1, @g, 20, 120000, @cDate, @cDate, ARRAY[1]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g),
                (@g + 2, @g, 'Coach Report Class H10', @g + 1, @g, 20, 120000, current_date - 10, current_date - 1, ARRAY[1]::smallint[], '10:00'::time, '11:00'::time, 'COMPLETED', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, reminder_sent_at) VALUES
                (@g + 1, @g + 1, 1, @sStart, @sEnd, @g, @g + 1, 'SCHEDULED', now() - interval '1 hour');
            INSERT INTO enrollments (id, class_id, member_id, status) VALUES (@g + 20, @g + 2, @g + 10, 'ENROLLED');
            INSERT INTO class_reviews (class_id, member_id, coach_id, class_rating, coach_rating, comment)
            VALUES (@g + 2, @g + 10, @g + 1, 4, 5, 'Single review below threshold');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, amount, status, paid_at, expires_at)
            VALUES (@g + 30, 'DH00010530', @g + 10, 'CLASS', @g + 20, 120000, 'PAID', now(), now());
            INSERT INTO payments (id, order_id, method, amount, received_at) VALUES (@g + 30, @g + 30, 'CASH', 120000, now());
            INSERT INTO invoices (id, receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
            VALUES (@g + 30, 'BN2026-010530', 'ORIGINAL', @g + 30, @g + 30, 'Valid Member', 'Class fee', 120000, @g, now());
            """, ("g", g), ("hash", hash), ("cDate", closureDate), ("sStart", sessionStartUtc), ("sEnd", sessionEndUtc));

        // M01: Room closure cannot cancel the last active session.
        using var m01Resp = await StaffRequestAsync(mgrToken, "/api/room-closures", new
        {
            roomId = g,
            closureType = "MAINTENANCE",
            startsAt = sessionStartUtc.AddMinutes(-30),
            endsAt = sessionEndUtc.AddMinutes(30),
            reason = "Bảo trì phòng",
            sessionActions = new[] { new { sessionId = g + 1, action = "CANCEL", reason = "Bảo trì phòng", isEmergency = false } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, m01Resp.StatusCode);

        // M02: Room closure reschedule outside opening hours (22:00-23:00 VN) is rejected.
        DateTime outsideStartUtc = DateTime.SpecifyKind(moveDate.ToDateTime(new TimeOnly(22, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime outsideEndUtc = DateTime.SpecifyKind(moveDate.ToDateTime(new TimeOnly(23, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        using var m02Resp = await StaffRequestAsync(mgrToken, "/api/room-closures", new
        {
            roomId = g,
            closureType = "MAINTENANCE",
            startsAt = sessionStartUtc.AddMinutes(-30),
            endsAt = sessionEndUtc.AddMinutes(30),
            reason = "Bảo trì phòng",
            sessionActions = new[] { new { sessionId = g + 1, action = "RESCHEDULE", newStartsAt = outsideStartUtc, newEndsAt = outsideEndUtc, isEmergency = false } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, m02Resp.StatusCode);

        // M03: Valid room closure reschedule updates class StartDate/EndDate and resets ReminderSentAt.
        DateTime validStartUtc = DateTime.SpecifyKind(moveDate.ToDateTime(new TimeOnly(9, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime validEndUtc = DateTime.SpecifyKind(moveDate.ToDateTime(new TimeOnly(10, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        using var m03Resp = await StaffRequestAsync(mgrToken, "/api/room-closures", new
        {
            roomId = g,
            closureType = "MAINTENANCE",
            startsAt = sessionStartUtc.AddMinutes(-30),
            endsAt = sessionEndUtc.AddMinutes(30),
            reason = "Bảo trì phòng",
            sessionActions = new[] { new { sessionId = g + 1, action = "RESCHEDULE", newStartsAt = validStartUtc, newEndsAt = validEndUtc, isEmergency = false } }
        });
        Assert.Equal(HttpStatusCode.Created, m03Resp.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM classes WHERE id = {g + 1} AND start_date = '{moveDate:yyyy-MM-dd}' AND end_date = '{moveDate:yyyy-MM-dd}'"));
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE id = {g + 1} AND reminder_sent_at IS NULL"));

        // M04: Member profile rejects invalid full names (single char / digits).
        using var memLogin = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email = "m04@test.local", password = "Passphrase12" });
        Assert.Equal(HttpStatusCode.OK, memLogin.StatusCode);
        string memToken = (await memLogin.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("accessToken").GetString()!;
        using var badProfileReq = new HttpRequestMessage(HttpMethod.Put, "/api/members/me/profile")
        {
            Content = JsonContent.Create(new { fullName = "Tuan 123" })
        };
        badProfileReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", memToken);
        using var m04Resp = await _fixture.Client.SendAsync(badProfileReq);
        Assert.Equal(HttpStatusCode.BadRequest, m04Resp.StatusCode);

        // M05: Invoice adjustment rejects invalid payerName ("9").
        using var m05Resp = await StaffRequestAsync(mgrToken, $"/api/invoices/{g + 30}/adjust", new
        {
            payerName = "9",
            reason = "Điều chỉnh tên người nộp"
        });
        Assert.Equal(HttpStatusCode.BadRequest, m05Resp.StatusCode);

        // H10: Coach class report hides ratings below threshold (1 < 3); Manager still sees them.
        using var coachLogin = await _fixture.Client.PostAsJsonAsync("/api/auth/login", new { email = $"{g}@audit.coach", password = "Passphrase12" });
        Assert.Equal(HttpStatusCode.OK, coachLogin.StatusCode);
        string coachToken = (await coachLogin.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("accessToken").GetString()!;

        string range = $"fromDate={DateOnly.FromDateTime(DateTime.UtcNow).AddDays(-15):yyyy-MM-dd}&toDate={DateOnly.FromDateTime(DateTime.UtcNow):yyyy-MM-dd}";
        using var coachReport = await StaffRequestAsync(coachToken, $"/api/reports/classes?{range}");
        Assert.Equal(HttpStatusCode.OK, coachReport.StatusCode);
        JsonElement coachRow = (await coachReport.Content.ReadFromJsonAsync<JsonElement>())
            .GetProperty("classes").EnumerateArray().First(c => c.GetProperty("classId").GetInt32() == g + 2);
        Assert.Equal(JsonValueKind.Null, coachRow.GetProperty("averageClassRating").ValueKind);
        Assert.Equal(JsonValueKind.Null, coachRow.GetProperty("averageCoachRating").ValueKind);

        using var mgrReport = await StaffRequestAsync(mgrToken, $"/api/reports/classes?{range}");
        Assert.Equal(HttpStatusCode.OK, mgrReport.StatusCode);
        JsonElement mgrRow = (await mgrReport.Content.ReadFromJsonAsync<JsonElement>())
            .GetProperty("classes").EnumerateArray().First(c => c.GetProperty("classId").GetInt32() == g + 2);
        Assert.Equal(4.0, mgrRow.GetProperty("averageClassRating").GetDouble());
        Assert.Equal(5.0, mgrRow.GetProperty("averageCoachRating").GetDouble());
    }

    [PostgresFact]
    public async Task P01_To_P04_And_N01_N02_ConcurrencyAndPushOpeningHours()
    {
        const int g = 10600;
        await SeedBaseAsync(g);
        string mgrToken = await ManagerTokenAsync(g);

        DateOnly sameDay = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(60);
        DateTime s1Start = DateTime.SpecifyKind(sameDay.ToDateTime(new TimeOnly(10, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime s1End = DateTime.SpecifyKind(sameDay.ToDateTime(new TimeOnly(11, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime s2Start = DateTime.SpecifyKind(sameDay.ToDateTime(new TimeOnly(13, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime s2End = DateTime.SpecifyKind(sameDay.ToDateTime(new TimeOnly(14, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);

        DateOnly pushHoliday = sameDay.AddDays(5);
        int toMon = ((int)DayOfWeek.Monday - (int)pushHoliday.DayOfWeek + 7) % 7;
        pushHoliday = pushHoliday.AddDays(toMon);
        DateTime earlyStart = DateTime.SpecifyKind(pushHoliday.ToDateTime(new TimeOnly(10, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);
        DateTime earlyEnd = DateTime.SpecifyKind(pushHoliday.ToDateTime(new TimeOnly(11, 0)) - TimeSpan.FromHours(7), DateTimeKind.Utc);

        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES
                (@g + 10, 'p01@test.local', 'Member P01', 3),
                (@g + 11, 'p02@test.local', 'Member P02', 3),
                (@g + 12, 'p03@test.local', 'Member P03', 3),
                (@g + 13, 'p04@test.local', 'Member P04', 3);
            INSERT INTO membership_plans (id, name, duration_days, price)
            VALUES (@g, 'Plan 30d P01', 30, 100000);
            -- P01: Active 30d membership + two expired 30d memberships paid concurrently
            INSERT INTO memberships (id, member_id, plan_id, duration_days, price, start_date, end_date, status) VALUES
                (@g + 1, @g + 10, @g, 30, 100000, current_date, current_date + 29, 'ACTIVE'),
                (@g + 2, @g + 10, @g, 30, 100000, current_date + 30, current_date + 59, 'CANCELLED'),
                (@g + 3, @g + 10, @g, 30, 100000, current_date + 30, current_date + 59, 'CANCELLED');
            INSERT INTO orders (id, order_code, member_id, order_type, membership_id, amount, status, expires_at) VALUES
                (@g + 101, 'DH00010601', @g + 10, 'MEMBERSHIP', @g + 2, 100000, 'EXPIRED', now() - interval '1 minute'),
                (@g + 102, 'DH00010602', @g + 10, 'MEMBERSHIP', @g + 3, 100000, 'EXPIRED', now() - interval '1 minute');

            -- P02: Two OPEN classes of same sport, two expired orders paid concurrently
            INSERT INTO rooms (id, name, room_type, capacity) VALUES (@g + 1, 'Room P02', 'GENERAL', 20);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by) VALUES
                (@g + 1, @g, 'P02 Class A', @g + 1, @g, 20, 150000, @sameDay + 1, @sameDay + 1, ARRAY[2]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g),
                (@g + 2, @g, 'P02 Class B', @g + 1, @g + 1, 20, 150000, @sameDay + 2, @sameDay + 2, ARRAY[3]::smallint[], '08:00'::time, '09:00'::time, 'OPEN', @g),
                (@g + 3, @g, 'P03 Cancelled A', @g + 1, @g, 20, 100000, @sameDay + 3, @sameDay + 3, ARRAY[4]::smallint[], '08:00'::time, '09:00'::time, 'CANCELLED', @g),
                (@g + 4, @g, 'N01 SameDay Class', @g + 1, @g, 20, 100000, @sameDay, @sameDay, ARRAY[1]::smallint[], '10:00'::time, '11:00'::time, 'OPEN', @g),
                (@g + 5, @g, 'N02 Early Slot Class', @g + 1, @g + 1, 20, 100000, @pushHoliday, @pushHoliday, ARRAY[1]::smallint[], '05:00'::time, '06:00'::time, 'OPEN', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status) VALUES
                (@g + 1, @g + 1, 1, @s1Start + interval '1 day', @s1End + interval '1 day', @g, @g + 1, 'SCHEDULED'),
                (@g + 2, @g + 2, 1, @s1Start + interval '2 days', @s1End + interval '2 days', @g + 1, @g + 1, 'SCHEDULED'),
                (@g + 3, @g + 4, 1, @s1Start, @s1End, @g, @g + 1, 'SCHEDULED'),
                (@g + 4, @g + 4, 2, @s2Start, @s2End, @g, @g + 1, 'SCHEDULED'),
                (@g + 5, @g + 5, 1, @earlyStart, @earlyEnd, @g + 1, @g + 1, 'SCHEDULED');

            INSERT INTO enrollments (id, class_id, member_id, status) VALUES
                (@g + 21, @g + 1, @g + 11, 'EXPIRED'),
                (@g + 22, @g + 2, @g + 11, 'EXPIRED'),
                -- P03: Cancelled source enrollment awaiting choice
                (@g + 23, @g + 3, @g + 12, 'AWAITING_CHOICE'),
                -- P04: Source enrollment with late expired B and pending sibling C
                (@g + 24, @g + 3, @g + 13, 'AWAITING_CHOICE'),
                (@g + 25, @g + 1, @g + 13, 'EXPIRED'),
                (@g + 26, @g + 2, @g + 13, 'PENDING_PAYMENT');
            INSERT INTO orders (id, order_code, member_id, order_type, enrollment_id, source_enrollment_id, amount, status, expires_at) VALUES
                (@g + 103, 'DH00010603', @g + 11, 'CLASS', @g + 21, NULL, 150000, 'EXPIRED', now() - interval '1 minute'),
                (@g + 104, 'DH00010604', @g + 11, 'CLASS', @g + 22, NULL, 150000, 'EXPIRED', now() - interval '1 minute'),
                (@g + 105, 'DH00010605', @g + 12, 'CLASS', @g + 23, NULL, 100000, 'PAID', now()),
                (@g + 106, 'DH00010606', @g + 13, 'CLASS', @g + 24, NULL, 100000, 'PAID', now()),
                (@g + 107, 'DH00010607', @g + 13, 'CLASS_DIFFERENCE', @g + 25, @g + 24, 50000, 'EXPIRED', now() - interval '1 minute'),
                (@g + 108, 'DH00010608', @g + 13, 'CLASS_DIFFERENCE', @g + 26, @g + 24, 50000, 'PENDING', now() + interval '14 minutes');
            """, ("g", g), ("sameDay", sameDay), ("s1Start", s1Start), ("s1End", s1End), ("s2Start", s2Start), ("s2End", s2End),
            ("pushHoliday", pushHoliday), ("earlyStart", earlyStart), ("earlyEnd", earlyEnd));

        // P01: Two concurrent late membership webhooks stack sequentially without overlapping (90 total days).
        HttpResponseMessage[] p01Resps = await Task.WhenAll(
            WebhookAsync(g + 101, 100000, $"p01-a-{g}"),
            WebhookAsync(g + 102, 100000, $"p01-b-{g}"));
        foreach (HttpResponseMessage r in p01Resps)
        {
            Assert.Equal(HttpStatusCode.OK, r.StatusCode);
            r.Dispose();
        }
        Assert.Equal(0, await _fixture.CountAsync($"""
            SELECT count(*) FROM memberships a
            JOIN memberships b ON a.member_id = b.member_id AND a.id < b.id
            WHERE a.member_id = {g + 10}
              AND a.status IN ('ACTIVE', 'PENDING_START')
              AND b.status IN ('ACTIVE', 'PENDING_START')
              AND a.start_date <= b.end_date AND b.start_date <= a.end_date
            """));

        // P02: Two concurrent late class webhooks for same sport only enroll one; the other goes to NEEDS_REVIEW.
        HttpResponseMessage[] p02Resps = await Task.WhenAll(
            WebhookAsync(g + 103, 150000, $"p02-a-{g}"),
            WebhookAsync(g + 104, 150000, $"p02-b-{g}"));
        foreach (HttpResponseMessage r in p02Resps)
        {
            Assert.Equal(HttpStatusCode.OK, r.StatusCode);
            r.Dispose();
        }
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM enrollments WHERE id IN ({g + 21}, {g + 22}) AND status = 'ENROLLED'"));
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM orders WHERE id IN ({g + 103}, {g + 104}) AND status = 'NEEDS_REVIEW'"));

        // P03: Concurrent UC33 choice (TRANSFER vs REFUND) only allows one to succeed.
        HttpResponseMessage[] p03Resps = await Task.WhenAll(
            StaffRequestAsync(mgrToken, $"/api/enrollments/{g + 23}/cancelled-class-choice", new { choice = "TRANSFER", targetClassId = g + 1 }),
            StaffRequestAsync(mgrToken, $"/api/enrollments/{g + 23}/cancelled-class-choice", new { choice = "REFUND" }));
        try
        {
            Assert.Equal(1, p03Resps.Count(r => r.StatusCode == HttpStatusCode.OK));
        }
        finally
        {
            foreach (HttpResponseMessage r in p03Resps)
            {
                r.Dispose();
            }
        }

        // P04: Late payment B completes transfer, cancels sibling pending order C, releases seat C, and blocks QR on C.
        using var p04Hook = await WebhookAsync(g + 107, 50000, $"p04-b-{g}");
        Assert.Equal(HttpStatusCode.OK, p04Hook.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM orders WHERE id = {g + 107} AND status = 'PAID'"));
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM orders WHERE id = {g + 108} AND status = 'CANCELLED'"));
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM enrollments WHERE id = {g + 26} AND status = 'EXPIRED'"));
        using var p04Qr = await StaffRequestAsync(mgrToken, $"/api/orders/{g + 108}/qr", new { });
        Assert.Equal(HttpStatusCode.Conflict, p04Qr.StatusCode);

        // N01: Concurrent room closure cancellations on a same-day 2-session class must leave 1 SCHEDULED session.
        HttpResponseMessage[] n01Resps = await Task.WhenAll(
            StaffRequestAsync(mgrToken, "/api/room-closures", new
            {
                roomId = g,
                closureType = "MAINTENANCE",
                startsAt = s1Start.AddMinutes(-15),
                endsAt = s1End.AddMinutes(15),
                reason = "Chặn sáng",
                sessionActions = new[] { new { sessionId = g + 3, action = "CANCEL", reason = "Bảo trì phòng", isEmergency = false } }
            }),
            StaffRequestAsync(mgrToken, "/api/room-closures", new
            {
                roomId = g,
                closureType = "MAINTENANCE",
                startsAt = s2Start.AddMinutes(-15),
                endsAt = s2End.AddMinutes(15),
                reason = "Chặn chiều",
                sessionActions = new[] { new { sessionId = g + 4, action = "CANCEL", reason = "Bảo trì phòng", isEmergency = false } }
            }));
        try
        {
            Assert.Equal(1, n01Resps.Count(r => r.StatusCode == HttpStatusCode.Created));
            Assert.Equal(1, n01Resps.Count(r => r.StatusCode == HttpStatusCode.BadRequest));
        }
        finally
        {
            foreach (HttpResponseMessage r in n01Resps)
            {
                r.Dispose();
            }
        }
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE class_id = {g + 4} AND status = 'SCHEDULED'"));

        // N02: Push-to-end whose default class slot (05:00-06:00 VN) is outside opening hours (06:00-21:00) is rejected (400).
        using var n02Resp = await StaffRequestAsync(mgrToken, "/api/holiday-closures", new
        {
            name = "Holiday N02",
            startDate = pushHoliday,
            endDate = pushHoliday,
            sessionActions = new[] { new { sessionId = g + 5, action = "PUSH_TO_END", isEmergency = false } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, n02Resp.StatusCode);
    }

    private Task<HttpResponseMessage> WebhookAsync(int orderId, long amount, string reference)
    {
        string signed = $"amount={amount}&orderCode={orderId}&reference={reference}";
        string signature = Convert.ToHexStringLower(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes("payment-integration-checksum"), Encoding.UTF8.GetBytes(signed)));
        return _fixture.Client.PostAsJsonAsync("/api/webhooks/vietqr", new
        {
            code = "00",
            success = true,
            data = new { orderCode = orderId, amount, reference },
            signature
        });
    }

    [PostgresFact]
    public async Task ManagerCanAddAndReplaceSessionsWithoutChangingClassPrice()
    {
        const int g = 17901;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);
        DateTime start = DateTime.UtcNow.Date.AddDays(85).AddHours(3);
        await _fixture.ExecuteAsync("""
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES (@g, @g, 'Manual sessions', @g + 1, @g, 10, 800000, @day, @day, ARRAY[1]::smallint[], '10:00', '11:00', 'OPEN', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
            VALUES (@g, @g, 1, @start, @start + interval '1 hour', @g, @g + 1, 'SCHEDULED');
            """, ("g", g), ("start", start), ("day", DateOnly.FromDateTime(start)));

        using var extra = await StaffRequestAsync(token, "/api/sessions", new
        {
            classId = g,
            coachId = g + 1,
            roomId = g,
            sessionType = "EXTRA",
            startsAt = start.AddDays(1),
            endsAt = start.AddDays(1).AddHours(1)
        });
        Assert.True(extra.IsSuccessStatusCode, await extra.Content.ReadAsStringAsync());
        var replacement = new
        {
            classId = g,
            coachId = g + 1,
            roomId = g,
            sessionType = "MAKEUP",
            makeupForSessionId = g,
            cancelOriginal = true,
            reason = "Bảo trì",
            startsAt = start.AddDays(1),
            endsAt = start.AddDays(1).AddHours(1)
        };
        using var conflict = await StaffRequestAsync(token, "/api/sessions", replacement);
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE id={g} AND status='SCHEDULED'"));
        var valid = replacement with { startsAt = start.AddDays(2), endsAt = start.AddDays(2).AddHours(1) };
        using var saved = await StaffRequestAsync(token, "/api/sessions", valid);
        Assert.True(saved.IsSuccessStatusCode, await saved.Content.ReadAsStringAsync());
        using var duplicate = await StaffRequestAsync(token, "/api/sessions", valid with { cancelOriginal = false });
        Assert.Equal(HttpStatusCode.BadRequest, duplicate.StatusCode);
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE makeup_for_session_id={g} AND session_type='MAKEUP'"));
        Assert.Equal(1, await _fixture.CountAsync($"SELECT count(*) FROM classes WHERE id={g} AND price=800000"));
    }

    [PostgresFact]
    public async Task SubstituteRequiresAssignedSportAndSessionCannotOverlapAnotherEnrollment()
    {
        const int g = 18101;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);
        DateTime start = DateTime.UtcNow.Date.AddDays(91).AddHours(3);
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES
                (@g + 2, 'sub18103@audit.local', 'Coach Test', 2),
                (@g + 3, 'member18104@audit.local', 'Member Test', 3);
            INSERT INTO rooms (id, name, room_type, capacity) VALUES (@g + 1, 'Other room 18102', 'GENERAL', 20);
            INSERT INTO room_sports VALUES (@g + 1, @g);
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES (@g, @g, 'First class', @g + 1, @g, 10, 0, @day, @day, ARRAY[1]::smallint[], '10:00', '11:00', 'OPEN', @g),
                   (@g + 1, @g, 'Other class', @g + 2, @g + 1, 10, 100000, @day, @day, ARRAY[1]::smallint[], '10:00', '11:00', 'OPEN', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
            VALUES (@g, @g, 1, @start, @start + interval '1 hour', @g, @g + 1, 'SCHEDULED'),
                   (@g + 1, @g + 1, 1, @start + interval '1 day', @start + interval '25 hours', @g + 1, @g + 2, 'SCHEDULED');
            INSERT INTO enrollments (id, class_id, member_id, status)
            VALUES (@g, @g, @g + 3, 'ENROLLED'), (@g + 1, @g + 1, @g + 3, 'ENROLLED');
            """, ("g", g), ("start", start), ("day", DateOnly.FromDateTime(start)));

        var wrongSport = new
        {
            courseId = g,
            name = "Unqualified coach",
            coachId = g + 2,
            roomId = g,
            maxStudents = 10,
            price = 0,
            startDate = DateOnly.FromDateTime(start),
            daysOfWeek = new[] { 1 },
            startTime = "08:00:00",
            endTime = "09:00:00"
        };
        foreach (string endpoint in new[] { "/api/classes/preview-schedule", "/api/classes" })
        {
            using var invalid = await StaffRequestAsync(token, endpoint, wrongSport);
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
            JsonElement error = await invalid.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Contains("chưa được gán bộ môn", error.GetProperty("message").GetString());
        }

        using var mainRejected = await StaffRequestAsync(token, $"/api/classes/{g}/change-coach", new { newCoachId = g + 2, reason = "Coach away" });
        Assert.Equal(HttpStatusCode.BadRequest, mainRejected.StatusCode);
        string route = $"/api/sessions/{g}/substitute-coach";
        var sub = new { substituteCoachId = g + 2, reason = "Coach away" };
        using var rejected = await StaffRequestAsync(token, route, sub);
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);
        using var update = new HttpRequestMessage(HttpMethod.Put, $"/api/staff/{g + 2}")
        {
            Content = JsonContent.Create(new { fullName = "Coach Test", sportIds = new[] { g } })
        };
        update.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var assigned = await _fixture.Client.SendAsync(update);
        Assert.True(assigned.IsSuccessStatusCode, await assigned.Content.ReadAsStringAsync());
        using var removal = new HttpRequestMessage(HttpMethod.Put, $"/api/staff/{g + 2}")
        {
            Content = JsonContent.Create(new { fullName = "Coach Test", sportIds = Array.Empty<int>() })
        };
        removal.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        using var refused = await _fixture.Client.SendAsync(removal);
        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);

        using var accepted = await StaffRequestAsync(token, route, sub);
        Assert.True(accepted.IsSuccessStatusCode, await accepted.Content.ReadAsStringAsync());

        var extra = new
        {
            classId = g,
            coachId = g + 1,
            roomId = g,
            sessionType = "EXTRA",
            startsAt = start.AddDays(1),
            endsAt = start.AddDays(1).AddHours(1)
        };
        using var enrolled = await StaffRequestAsync(token, "/api/sessions", extra);
        Assert.Equal(HttpStatusCode.Conflict, enrolled.StatusCode);
        await _fixture.ExecuteAsync("""
            UPDATE enrollments SET status='PENDING_PAYMENT' WHERE id=@id;
            INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at)
            VALUES ('DH00018102', @id + 2, 'CLASS', @id, 100000, 'PENDING', now() + interval '10 minutes');
            """, ("id", g + 1));
        using var held = await StaffRequestAsync(token, "/api/sessions", extra);
        Assert.Equal(HttpStatusCode.Conflict, held.StatusCode);
        await _fixture.ExecuteAsync("UPDATE orders SET expires_at=now() - interval '1 minute' WHERE enrollment_id=@id", ("id", g + 1));
        using var expired = await StaffRequestAsync(token, "/api/sessions", extra);
        Assert.True(expired.IsSuccessStatusCode, await expired.Content.ReadAsStringAsync());
    }

    [PostgresFact]
    public async Task RoomBlockResolvesOnlyOverlappingSessionsAndRejectsPartialChanges()
    {
        const int g = 18201;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);
        DateTime start = DateTime.UtcNow.Date.AddDays(83).AddHours(3);
        await _fixture.ExecuteAsync("""
            INSERT INTO classes (id, course_id, name, coach_id, room_id, capacity, price, start_date, end_date, days_of_week, start_time, end_time, status, created_by)
            VALUES (@g, @g, 'Closure boundary', @g + 1, @g, 10, 0, @day, @day, ARRAY[1]::smallint[], '10:00', '11:00', 'OPEN', @g);
            INSERT INTO sessions (id, class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
            SELECT @g + i, @g, i, @start + (i-2) * interval '1 hour', @start + (i-1) * interval '1 hour', @g, @g + 1, 'SCHEDULED'
            FROM generate_series(1, 4) AS i;
            """, ("g", g), ("start", start), ("day", DateOnly.FromDateTime(start)));

        const string path = "/api/room-closures";
        var block = new { roomId = g, closureType = "MAINTENANCE", startsAt = start, endsAt = start.AddHours(2) };
        using var preview = await StaffRequestAsync(token, path + "/preview-conflicts", block);
        Assert.Equal(HttpStatusCode.OK, preview.StatusCode);
        var rows = (await preview.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("affectedSessions");
        Assert.Equal(new[] { g + 2, g + 3 }, rows.EnumerateArray().Select(row => row.GetProperty("sessionId").GetInt32()));
        using var missing = await StaffRequestAsync(token, path, block);
        Assert.Equal(HttpStatusCode.Conflict, missing.StatusCode);
        var first = new { sessionId = g + 2, action = "CANCEL", reason = "Maintenance" };
        var second = first with { sessionId = g + 3 };
        var invalid = new { block.roomId, block.closureType, block.startsAt, block.endsAt, sessionActions = new[] { first, second with { reason = "" } } };
        using var failed = await StaffRequestAsync(token, path, invalid);
        Assert.Equal(HttpStatusCode.BadRequest, failed.StatusCode);
        Assert.Equal(4, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE class_id={g} AND status='SCHEDULED'"));
        Assert.Equal(0, await _fixture.CountAsync($"SELECT count(*) FROM room_closures WHERE room_id={g}"));
        using var saved = await StaffRequestAsync(token, path, invalid with { sessionActions = new[] { first, second } });
        Assert.True(saved.IsSuccessStatusCode, await saved.Content.ReadAsStringAsync());
        Assert.Equal(2, await _fixture.CountAsync($"SELECT count(*) FROM sessions WHERE class_id={g} AND status='CANCELLED'"));
        using var overlap = await StaffRequestAsync(token, path, block);
        Assert.Equal(HttpStatusCode.Conflict, overlap.StatusCode);
    }

    [PostgresFact]
    public async Task RoomCreationChecksPhotoCategoryCapacityAndDuplicateName()
    {
        const int g = 19201;
        await SeedBaseAsync(g);
        string token = await ManagerTokenAsync(g);
        var room = new
        {
            name = "Studio 19201",
            roomType = "Studio",
            capacity = 20,
            sportIds = new[] { g },
            imageUrls = new[] { "/uploads/rooms/0123456789abcdef0123456789abcdef.jpg" }
        };
        using var wrongPhoto = await StaffRequestAsync(token, "/api/rooms",
            room with { imageUrls = new[] { "/uploads/avatars/0123456789abcdef0123456789abcdef.jpg" } });
        Assert.Equal(HttpStatusCode.BadRequest, wrongPhoto.StatusCode);
        using var tooLarge = await StaffRequestAsync(token, "/api/rooms", room with { capacity = 501 });
        Assert.Equal(HttpStatusCode.BadRequest, tooLarge.StatusCode);
        using var missing = await StaffRequestAsync(token, "/api/rooms", room);
        Assert.Equal(HttpStatusCode.BadRequest, missing.StatusCode);
        room = room with { imageUrls = Array.Empty<string>() };
        using var valid = await StaffRequestAsync(token, "/api/rooms", room);
        Assert.Equal(HttpStatusCode.Created, valid.StatusCode);
        using var duplicate = await StaffRequestAsync(token, "/api/rooms", room with { name = " studio 19201 " });
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    private async Task SeedBaseAsync(int g)
    {
        await _fixture.ExecuteAsync("""
            INSERT INTO users (id, email, full_name, role_id) VALUES
                (@g, @g || '@audit.mgr', 'Manager', 1),
                (@g + 1, @g || '@audit.coach', 'Coach', 2);
            INSERT INTO sports (id, name) VALUES (@g, 'Audit Sport ' || @g);
            INSERT INTO coach_sports (coach_id, sport_id) VALUES (@g + 1, @g);
            INSERT INTO courses (id, sport_id, name, standard_sessions, learning_outcome, syllabus)
            VALUES (@g, @g, 'Audit Course ' || @g, 1, 'Learn', 'Practice');
            INSERT INTO rooms (id, name, room_type, capacity) VALUES (@g, 'Audit Room ' || @g, 'GENERAL', 20);
            INSERT INTO room_sports (room_id, sport_id) VALUES (@g, @g);
            """, ("g", g));
    }

    private async Task<string> ManagerTokenAsync(int managerId)
    {
        var manager = new User { Email = $"{managerId}@audit.mgr", FullName = "Manager" };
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
}
