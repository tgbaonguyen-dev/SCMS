-- Read-only review of legacy demo data. No writes, sequence changes or permission grants.
BEGIN READ ONLY;
SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';

-- Incomplete drafts can be regenerated through the manager's schedule preview.
-- Historical classes may have followed an earlier syllabus. Do not backfill their attendance.
SELECT c.id, c.name, c.status, count(s.id) AS actual, k.standard_sessions, c.start_date, c.end_date
FROM classes c JOIN courses k ON k.id = c.course_id
LEFT JOIN sessions s ON s.class_id = c.id AND s.session_type = 'REGULAR'
WHERE c.deleted_at IS NULL AND c.status IN ('DRAFT', 'FINISHED')
GROUP BY c.id, k.standard_sessions HAVING count(s.id) <> k.standard_sessions ORDER BY c.id;

-- Proposed regular slots only. Revalidate through the class API before saving.
WITH slots AS (
    SELECT c.id, c.room_id, c.coach_id, day::date + c.start_time AS starts,
           day::date + c.end_time AS ends
    FROM classes c JOIN courses k ON k.id = c.course_id
    CROSS JOIN LATERAL (
        SELECT d AS day FROM generate_series(c.start_date, c.start_date + 7 * k.standard_sessions, interval '1 day') d
        WHERE extract(isodow FROM d) = ANY(c.days_of_week) ORDER BY d LIMIT k.standard_sessions
    ) days
    WHERE c.status = 'DRAFT' AND c.deleted_at IS NULL
      AND (SELECT count(*) FROM sessions s WHERE s.class_id = c.id AND s.session_type = 'REGULAR') < k.standard_sessions
)
SELECT t.id, starts, ends,
       EXISTS (SELECT FROM holiday_closures h WHERE h.deleted_at IS NULL AND starts::date BETWEEN h.start_date AND h.end_date) AS holiday,
       EXISTS (SELECT FROM room_closures r WHERE r.room_id = t.room_id AND r.status = 'ACTIVE'
               AND r.starts_at < ends AND r.ends_at > starts) AS room_closed,
       EXISTS (SELECT FROM sessions s WHERE s.status NOT IN ('DRAFT','CANCELLED') AND s.class_id <> t.id
               AND (s.room_id = t.room_id OR s.coach_id = t.coach_id)
               AND s.starts_at < ends AND s.ends_at > starts) AS busy
FROM slots t ORDER BY t.id, starts;

SELECT s.id AS session_id, c.name, s.coach_id, k.sport_id, s.is_substitute
FROM sessions s JOIN classes c ON c.id = s.class_id JOIN courses k ON k.id = c.course_id
LEFT JOIN coach_sports cs ON cs.coach_id = s.coach_id AND cs.sport_id = k.sport_id
WHERE cs.coach_id IS NULL AND s.status <> 'CANCELLED';

SELECT id, order_code, paid_at, paid_at - interval '2 minutes' AS proposed_created_at,
       paid_at + interval '13 minutes' AS proposed_expires_at
FROM orders WHERE status = 'PAID' AND created_at = paid_at AND paid_at = expires_at ORDER BY id;

SELECT id, checked_in_at, checked_in_at::date + time '10:00' AS proposed_time
FROM check_ins WHERE checked_in_at::time NOT BETWEEN time '06:00' AND time '21:00';

SELECT r.id, m->>'name' AS metric, m->>'value' AS move_to_note
FROM session_results r CROSS JOIN LATERAL jsonb_array_elements(r.metrics) m
WHERE nullif(trim(m->>'unit'), '') IS NULL OR m->>'value' !~ '^[0-9]+([.][0-9]+)?$';

SELECT id, class_id, coach_id, title, sent_at FROM coach_messages WHERE lower(trim(title)) = 'zzz';
SELECT role_id, code, is_enabled, is_default FROM role_permissions rp JOIN permissions p ON rp.permission_id = p.id
WHERE code = 'message.email';
ROLLBACK;
