-- Prerequisite for the "24h lock" test in e2e/scms78/coach-member-profile.spec.ts.
-- Applied ONLY by the SCMS-78 test infrastructure (e2e/scms78/support/db.ts), which first verifies ownership (container label +
-- run marker younger than 6 hours) and prepends that guard and _identity.sql (which defines the :fx_* variables).
-- It refuses to run unless it is inside that transaction (fail closed: an ERROR, not \quit); never run it by hand.
-- Idempotent: keeps exactly one note by the class coach for member An in the fixture class that is 25 hours old.
\set ON_ERROR_STOP on
\if :{?scms78_fixture_tx}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'this file is applied only by the SCMS-78 test infrastructure, inside its guarded transaction (scripts/lib/fixture-sql.mjs); it must not be run by hand.'; END $$;
\endif
\if :{?fx_class_id}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'fixture identities (_identity.sql) were not resolved first.'; END $$;
\endif

DELETE FROM progress_notes WHERE content = 'E2E nhan xet cu (qua 24 gio)';
INSERT INTO progress_notes (class_id, member_id, coach_id, content, created_at)
VALUES (:fx_class_id, :fx_an_id, :fx_coach_id, 'E2E nhan xet cu (qua 24 gio)', now() - interval '25 hours');
