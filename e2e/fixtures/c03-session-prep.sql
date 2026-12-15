-- Prerequisite for e2e/specs/integration/coach-session-workspace.spec.ts and the other session/attendance specs.
-- Applied ONLY by the E2E test infrastructure (e2e/helpers/integration/db.ts), inside one guarded transaction that first
-- verifies ownership (container label + run marker younger than 6 hours) and resolves the fixture identities (_identity.sql).
-- It refuses to run unless it is inside that transaction (fail closed: an ERROR, not \quit); never run it by hand.
-- Idempotent. Effects, all on the fixture class resolved by business identity:
--   * the class has exactly two active students, An and Linh: Linh is enrolled when missing, and any OTHER active
--     enrollment (docs/db/seed-dev.sql v1.5 enrols three more students) is set to CANCELLED, because the specs assert the exact
--     roster of two (the original seed gave the class two students). Assessed impact: no shared spec reads the roster of this
--     class (grep of e2e/*.spec.ts), and in a combined run the shared project runs before this fixture is applied;
--   * sessions #1-#3 become three consecutive 60-minute lessons of TODAY (Vietnam time): 00:00-01:00, 01:00-02:00 and
--     02:00-03:00, so all three have started once the Vietnam clock is past 03:00 and are still before the 23:59 cutoff of
--     that day. The runner refuses to start outside that window (e2e/lib/day-boundary.mjs) instead of waiting;
--   * session #4 becomes a 60-minute lesson (10:00-11:00) on the first day after today on which neither the room nor the
--     coach has another SCHEDULED/COMPLETED session at that time, so it is always in the future and never collides;
--   * attendance and results of those sessions are cleared, so every run starts from "not marked yet".
-- The EXCLUDE constraints of the schema (no overlapping room or coach intervals) stay enabled and are what rejects a
-- colliding slot: the transaction then aborts and nothing is changed.
\set ON_ERROR_STOP on
\if :{?scms_e2e_fixture_tx}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'this file is applied only by the E2E test infrastructure, inside its guarded transaction (e2e/lib/fixture-sql.mjs); it must not be run by hand.'; END $$;
\endif
\if :{?fx_class_id}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'fixture identities (_identity.sql) were not resolved first.'; END $$;
\endif

-- UC31: qualify the test substitute for this class only in the disposable database.
INSERT INTO coach_sports (coach_id, sport_id)
SELECT :fx_hoa_id, course.sport_id
FROM classes c JOIN courses course ON course.id = c.course_id
WHERE c.id = :fx_class_id
ON CONFLICT DO NOTHING;

INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
SELECT :fx_class_id, :fx_linh_id, 'ENROLLED', now(), (SELECT id FROM users WHERE lower(btrim(email)) = 'manager@kinetra.local')
WHERE NOT EXISTS (
  SELECT 1 FROM enrollments
  WHERE class_id = :fx_class_id AND member_id = :fx_linh_id AND status IN ('PENDING_PAYMENT', 'ENROLLED')
);

UPDATE enrollments SET status = 'CANCELLED', cancelled_at = now()
WHERE class_id = :fx_class_id AND status IN ('PENDING_PAYMENT', 'ENROLLED') AND member_id NOT IN (:fx_an_id, :fx_linh_id);
UPDATE enrollments SET status = 'ENROLLED', cancelled_at = NULL
WHERE class_id = :fx_class_id AND member_id IN (:fx_an_id, :fx_linh_id) AND status = 'PENDING_PAYMENT';

-- Tests that change the attendance cutoff restore it, but a crashed run must not poison the next one.
UPDATE system_settings SET value = '23:59' WHERE key = 'training.attendance_cutoff_time';

DELETE FROM session_results WHERE session_id IN (:fx_s1, :fx_s2, :fx_s3, :fx_s4);
DELETE FROM attendances WHERE session_id IN (:fx_s1, :fx_s2, :fx_s3, :fx_s4);

UPDATE sessions s
SET starts_at = ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + time '00:00' + v.hour_offset * interval '1 hour') AT TIME ZONE 'Asia/Ho_Chi_Minh',
    ends_at   = ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + time '00:00' + (v.hour_offset + 1) * interval '1 hour') AT TIME ZONE 'Asia/Ho_Chi_Minh',
    status = 'SCHEDULED',
    attendance_locked_at = NULL
FROM (VALUES (1, 0), (2, 1), (3, 2)) AS v(seq_no, hour_offset)
WHERE s.class_id = :fx_class_id AND s.seq_no = v.seq_no;

-- psql does not substitute variables inside a dollar-quoted body: hand the class id to the block through a
-- transaction-local setting.
SELECT set_config('scms_e2e.fx_class_id', :'fx_class_id', true) \gset
DO $$
DECLARE
  v_class int := current_setting('scms_e2e.fx_class_id')::int;
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_start timestamptz;
  v_end timestamptz;
  v_done boolean := false;
BEGIN
  FOR i IN 1..90 LOOP
    v_start := ((v_today + i) + time '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh';
    v_end := v_start + interval '1 hour';
    IF NOT EXISTS (
      SELECT 1 FROM sessions other JOIN sessions mine ON mine.class_id = v_class AND mine.seq_no = 4
      WHERE other.id <> mine.id AND other.status IN ('SCHEDULED', 'COMPLETED')
        AND (other.room_id = mine.room_id OR other.coach_id = mine.coach_id)
        AND tstzrange(other.starts_at, other.ends_at) && tstzrange(v_start, v_end)
    ) THEN
      UPDATE sessions SET starts_at = v_start, ends_at = v_end, status = 'SCHEDULED', attendance_locked_at = NULL
      WHERE class_id = v_class AND seq_no = 4;
      v_done := true;
      EXIT;
    END IF;
  END LOOP;
  IF NOT v_done THEN
    RAISE EXCEPTION 'Fixture: no free 10:00-11:00 slot for session #4 of the fixture class in the next 90 days.';
  END IF;
END $$;
