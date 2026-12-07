-- Prerequisite for the "24h lock" test in e2e/coach-member-profile.spec.ts.
-- Applied ONLY by the SCMS-78 test infrastructure (e2e/scms78/support/db.ts), which first verifies ownership (container label +
-- run marker younger than 6 hours) and prepends that guard. This file's own checks are weaker (a flag + the seed shape):
-- never run it by hand, on any database, because it deletes and rewrites rows.
-- Idempotent: keeps exactly one note by coach 2 for member 5 in class 1 that is 25 hours old.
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

DELETE FROM progress_notes WHERE content = 'E2E nhan xet cu (qua 24 gio)';
INSERT INTO progress_notes (class_id, member_id, coach_id, content, created_at)
VALUES (1, 5, 2, 'E2E nhan xet cu (qua 24 gio)', now() - interval '25 hours');
