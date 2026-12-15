using Microsoft.EntityFrameworkCore;

namespace SCMS.Data.Repositories.Notifications;

public sealed class ScheduledOperationsRepository
{
    private readonly AppDbContext _db;

    public ScheduledOperationsRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task AdvanceClassesAsync(DateTime now, CancellationToken ct)
    {
        await _db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE sessions SET status = 'COMPLETED'
            WHERE status = 'SCHEDULED' AND ends_at <= {now}
              AND EXISTS (SELECT 1 FROM classes c WHERE c.id = sessions.class_id
                AND c.deleted_at IS NULL AND c.status IN ('OPEN','ONGOING'));
            """, ct);
        await _db.Database.ExecuteSqlInterpolatedAsync($"""
            WITH bounds AS (
                SELECT class_id, min(starts_at) AS first_start, max(ends_at) AS last_end FROM sessions
                WHERE status IN ('SCHEDULED','COMPLETED') GROUP BY class_id
            )
            UPDATE classes c SET status = CASE WHEN b.last_end <= {now} THEN 'FINISHED' ELSE 'ONGOING' END,
                finished_at = CASE WHEN b.last_end <= {now} THEN b.last_end ELSE c.finished_at END,
                updated_at = {now}
            FROM bounds b WHERE c.id = b.class_id AND c.deleted_at IS NULL AND b.first_start <= {now}
              AND (c.status = 'OPEN' OR (c.status = 'ONGOING' AND b.last_end <= {now}));
            """, ct);
    }

    public async Task AdvanceMembershipsAsync(DateOnly today, DateTime now, CancellationToken ct)
    {
        // Release the partial unique ACTIVE slot before activating the paid successor.
        await _db.Memberships.Where(m => (m.Status == "ACTIVE" || m.Status == "PENDING_START") && m.EndDate < today)
            .ExecuteUpdateAsync(update => update.SetProperty(m => m.Status, "EXPIRED").SetProperty(m => m.UpdatedAt, now), ct);
        await _db.Memberships.Where(m => m.Status == "PENDING_START" && m.StartDate <= today && m.EndDate >= today)
            .ExecuteUpdateAsync(update => update.SetProperty(m => m.Status, "ACTIVE").SetProperty(m => m.UpdatedAt, now), ct);
    }

    public Task<string?> GetAttendanceCutoffAsync(CancellationToken ct) =>
        _db.SystemSettings.AsNoTracking().Where(s => s.Key == "training.attendance_cutoff_time")
            .Select(s => s.Value).SingleOrDefaultAsync(ct);

    public Task CloseAttendanceAsync(DateTime now, TimeOnly cutoff, CancellationToken ct) =>
        _db.Database.ExecuteSqlInterpolatedAsync($"""
            WITH due AS (
                UPDATE sessions SET attendance_locked_at = {now}
                WHERE status IN ('SCHEDULED','COMPLETED') AND attendance_locked_at IS NULL AND starts_at <= {now}
                  AND (((starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + {cutoff} + interval '1 minute')
                      AT TIME ZONE 'Asia/Ho_Chi_Minh') <= {now}
                RETURNING id, class_id, ends_at
            )
            INSERT INTO attendances (session_id,member_id,status,recorded_by,recorded_at)
            SELECT d.id, e.member_id, 'ABSENT', NULL, {now}
            FROM due d JOIN enrollments e ON e.class_id = d.class_id AND e.status = 'ENROLLED'
            WHERE e.enrolled_at IS NULL OR e.enrolled_at <= d.ends_at
            ON CONFLICT (session_id,member_id) DO NOTHING;
            """, ct);

    public Task ExpireChoicesAsync(DateTime now, CancellationToken ct) =>
        _db.Enrollments.Where(e => e.Status == "AWAITING_CHOICE" && e.ChoiceDeadline <= now)
            .ExecuteUpdateAsync(update => update.SetProperty(e => e.Status, "PENDING_DECISION"), ct);

    public Task RemindSessionsAsync(DateTime now, DateTime horizon, CancellationToken ct) =>
        _db.Database.ExecuteSqlInterpolatedAsync($"""
            WITH due AS (
                UPDATE sessions s SET reminder_sent_at = {now} FROM classes c
                WHERE c.id = s.class_id AND c.deleted_at IS NULL AND c.status IN ('OPEN','ONGOING')
                  AND s.status = 'SCHEDULED' AND s.reminder_sent_at IS NULL
                  AND s.starts_at > {now} AND s.starts_at <= {horizon}
                RETURNING s.id, s.class_id, s.starts_at, c.name
            )
            INSERT INTO notifications (user_id,event_type,title,content,link,created_at)
            SELECT e.member_id, 'SESSION_REMINDER', 'Nhắc buổi học',
                'Buổi học của lớp ' || d.name || ' bắt đầu lúc ' ||
                to_char(d.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh','HH24:MI DD/MM/YYYY') || '.',
                '/member/schedule?sessionId=' || d.id, {now}
            FROM due d JOIN enrollments e ON e.class_id = d.class_id AND e.status = 'ENROLLED';
            """, ct);

    public Task WarnLowEnrollmentAsync(DateTime now, DateTime horizon, CancellationToken ct) =>
        _db.Database.ExecuteSqlInterpolatedAsync($"""
            WITH due AS (
                UPDATE classes c SET low_enrollment_alerted_at = {now}
                FROM courses course
                WHERE c.course_id = course.id AND c.status = 'OPEN' AND c.deleted_at IS NULL
                  AND c.low_enrollment_alerted_at IS NULL AND c.low_enrollment_dismissed_at IS NULL
                  AND (SELECT min(s.starts_at) FROM sessions s WHERE s.class_id = c.id
                       AND s.status IN ('SCHEDULED','COMPLETED')) BETWEEN {now} AND {horizon}
                  AND (SELECT count(*) FROM enrollments e WHERE e.class_id = c.id AND e.status = 'ENROLLED') < course.min_capacity
                RETURNING c.id, c.name, course.min_capacity
            )
            INSERT INTO notifications (user_id,event_type,title,content,link,created_at)
            SELECT u.id, 'LOW_ENROLLMENT', 'Lớp chưa đủ sĩ số',
                'Lớp ' || d.name || ' chưa đủ sĩ số tối thiểu ' || d.min_capacity || ' học viên.',
                '/manager', {now}
            FROM due d CROSS JOIN users u JOIN roles r ON r.id = u.role_id
            WHERE r.code = 'MANAGER' AND u.status = 'ACTIVE';
            """, ct);

    public Task InviteReviewsAsync(DateTime now, DateTime since, CancellationToken ct) =>
        _db.Database.ExecuteSqlInterpolatedAsync($"""
            WITH due AS (
                UPDATE classes SET review_invite_sent_at = {now}
                WHERE status = 'FINISHED' AND deleted_at IS NULL AND review_invite_sent_at IS NULL
                  AND finished_at BETWEEN {since} AND {now}
                RETURNING id, name
            )
            INSERT INTO notifications (user_id,event_type,title,content,link,created_at)
            SELECT e.member_id, 'REVIEW_INVITE', 'Mời đánh giá lớp học',
                'Bạn có thể đánh giá lớp ' || d.name || ' và huấn luyện viên.',
                '/member/my-classes/' || d.id, {now}
            FROM due d JOIN enrollments e ON e.class_id = d.id AND e.status = 'ENROLLED'
            WHERE NOT EXISTS (SELECT 1 FROM class_reviews r WHERE r.class_id = d.id AND r.member_id = e.member_id);
            """, ct);

    public async Task<List<long>> RemindMembershipsAsync(DateTime now, DateOnly endDate, CancellationToken ct)
    {
        // Materialize only the newly inserted IDs for email. A retry sees the committed reminder markers.
        return await _db.Database.SqlQuery<long>($"""
            WITH due AS (
                UPDATE memberships m SET expiry_reminded_at = {now}
                WHERE m.status = 'ACTIVE' AND m.end_date = {endDate} AND m.expiry_reminded_at IS NULL
                  AND NOT EXISTS (SELECT 1 FROM memberships next WHERE next.member_id = m.member_id
                      AND next.start_date = m.end_date + 1 AND next.status IN ('PENDING_START','ACTIVE'))
                RETURNING m.member_id, m.end_date, m.plan_id
            )
            INSERT INTO notifications (user_id,event_type,title,content,link,created_at)
            SELECT d.member_id, 'MEMBERSHIP_EXPIRING', 'Gói thành viên sắp hết hạn',
                'Gói ' || p.name || ' của bạn hết hạn ngày ' || to_char(d.end_date,'DD/MM/YYYY') || '.',
                '/member/memberships', {now}
            FROM due d JOIN membership_plans p ON p.id = d.plan_id
            RETURNING id AS "Value"
            """).ToListAsync(ct);
    }
}
