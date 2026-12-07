-- Prerequisite for e2e/coach-ai-recommendations.spec.ts: the AI endpoint allows 20 requests per coach per day, so
-- every run needs the previous runs' recommendations removed.
-- Applied ONLY by the SCMS-78 test infrastructure (e2e/scms78/support/db.ts), which first verifies ownership (container label +
-- run marker younger than 6 hours) and prepends that guard. This file's own checks are weaker (a flag + the seed shape):
-- never run it by hand, on any database, because it deletes and rewrites rows.
\if :{?disposable_test_db}
\else
  \echo 'REFUSING TO RUN: this file is applied only by the SCMS-78 test infrastructure after an ownership check;'
  \echo 'it must not be run by hand.'
  \quit
\endif
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM classes WHERE id = 1 AND coach_id = 2 AND name = 'Bơi Ếch Cơ Bản K01') THEN
    RAISE EXCEPTION 'Database does not match docs/db/seed-dev.sql (class 1 missing); refusing to modify it.';
  END IF;
END $$;

DELETE FROM ai_recommendations;
