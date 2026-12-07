-- Prerequisite for e2e/scms78/coach-session-workspace.spec.ts.
-- Applied ONLY by the SCMS-78 test infrastructure (e2e/scms78/support/db.ts), which first verifies ownership (container label +
-- run marker younger than 6 hours) and prepends that guard. This file's own checks are weaker (a flag + the seed shape):
-- never run it by hand, on any database, because it deletes and rewrites rows.
-- Idempotent. Effects:
--   * enrols member 6 (Pham Thuy Linh) in class 1, so the class has two students;
--   * moves sessions 1-3 of class 1 to the very start of TODAY (Vietnam time) so they have already started
--     and are still before the default cutoff whenever the suite runs that day; session 4 to tomorrow;
--   * clears attendance/results of those sessions so every run starts from "not marked yet".
-- Session 4 of class 1 is left in the future on purpose (used for the "not started yet" lock test).
\if :{?disposable_test_db}
\else
  \echo 'REFUSING TO RUN: this file is applied only by the SCMS-78 test infrastructure after an ownership check;'
  \echo 'it must not be run by hand.'
  \quit
\endif

-- Abort unless the database still looks like seed-dev.sql (class 1 = Boi Ech Co Ban K01 owned by coach id 2).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM classes WHERE id = 1 AND coach_id = 2 AND name = 'Bơi Ếch Cơ Bản K01') THEN
    RAISE EXCEPTION 'Database does not match docs/db/seed-dev.sql (class 1 missing); refusing to modify it.';
  END IF;
END $$;

INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
SELECT 1, 6, 'ENROLLED', now(), 1
WHERE NOT EXISTS (
  SELECT 1 FROM enrollments
  WHERE class_id = 1 AND member_id = 6 AND status IN ('PENDING_PAYMENT', 'ENROLLED')
);

-- Tests that change the attendance cutoff restore it, but a crashed run must not poison the next one.
UPDATE system_settings SET value = '23:59' WHERE key = 'training.attendance_cutoff_time';

DELETE FROM session_results WHERE session_id IN (1, 2, 3);
DELETE FROM attendances WHERE session_id IN (1, 2, 3);

-- Sessions 1-3 start within the first millisecond of TODAY (Vietnam time), so they have already started at every
-- moment of the Vietnam day (no restriction right after midnight) and stay before the daily cutoff until
-- 23:59. The SCMS-78 runner waits when fewer than 12 minutes of the Vietnam day remain.
-- Session 4 is tomorrow 08:00 Vietnam time (always in the future).
-- The three sessions share room 1 and the schema forbids overlapping room intervals, so they are microseconds apart
-- and do not overlap: [0,300us), [400,700us), [800,1100us) after the Vietnam midnight.
UPDATE sessions s
SET starts_at = (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')
                + v.start_us * interval '1 microsecond',
    ends_at   = (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')
                + v.end_us * interval '1 microsecond',
    status = 'SCHEDULED',
    attendance_locked_at = NULL
FROM (VALUES (1, 0, 300), (2, 400, 700), (3, 800, 1100)) AS v(id, start_us, end_us)
WHERE s.id = v.id;

UPDATE sessions
SET starts_at = (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '1 day 8 hours') AT TIME ZONE 'Asia/Ho_Chi_Minh',
    ends_at   = (date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '1 day 9 hours 30 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh',
    status = 'SCHEDULED',
    attendance_locked_at = NULL
WHERE id = 4;
