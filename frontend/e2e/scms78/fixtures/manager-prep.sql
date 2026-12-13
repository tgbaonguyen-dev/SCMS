-- Safety net for the seeded staff/member accounts the specs sign in with: clears a forced password change if one is set.
-- docs/db/seed-dev.sql (v1.5) already creates every user with must_change_password = FALSE, so this normally changes nothing;
-- it stays so that a seed that again leaves a temporary password does not block every login with PASSWORD_CHANGE_REQUIRED.
-- Accounts are located by e-mail only (no numeric ids); a missing account fails fast.
-- Applied ONLY by the SCMS-78 test infrastructure: by the runner (scripts/e2e-scms78.mjs) right after it creates the brand-new
-- database it owns, and by e2e/scms78/support/db.ts (which first verifies ownership). Both compose it into one guarded
-- transaction (scripts/lib/fixture-sql.mjs); run on its own it refuses with an ERROR (never \quit).
\set ON_ERROR_STOP on
\if :{?scms78_fixture_tx}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'this file is applied only by the SCMS-78 test infrastructure, inside its guarded transaction (scripts/lib/fixture-sql.mjs); it must not be run by hand.'; END $$;
\endif

DO $$
DECLARE
  v_email text;
  v_found int;
BEGIN
  FOREACH v_email IN ARRAY ARRAY[
    'manager@kinetra.local', 'coach.minh@kinetra.local', 'coach.hoa@kinetra.local',
    'reception.lan@kinetra.local', 'member.an@kinetra.local', 'member.linh@kinetra.local'
  ] LOOP
    SELECT count(*) INTO v_found FROM users WHERE lower(btrim(email)) = v_email;
    IF v_found <> 1 THEN
      RAISE EXCEPTION 'Fixture identity %: expected exactly one user with e-mail %, found %.',
        CASE WHEN v_found = 0 THEN 'missing' ELSE 'ambiguous' END, v_email, v_found;
    END IF;
  END LOOP;
END $$;

UPDATE users SET must_change_password = false
WHERE must_change_password
  AND lower(btrim(email)) IN (
    'manager@kinetra.local', 'coach.minh@kinetra.local', 'coach.hoa@kinetra.local',
    'reception.lan@kinetra.local', 'member.an@kinetra.local', 'member.linh@kinetra.local'
  );
