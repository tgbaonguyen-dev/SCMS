-- Prerequisite for every SCMS-78 spec (Manager role) and for smoke/sidebar specs:
-- docs/db/seed-dev.sql leaves the seeded Manager with must_change_password = true, which makes every
-- Manager request fail with PASSWORD_CHANGE_REQUIRED and every Manager login land on /change-password.
-- Applied ONLY by the SCMS-78 test infrastructure: by the runner (scripts/e2e-scms78.mjs) right after it creates the brand-new
-- database it owns, and by e2e/scms78/support/db.ts (which first verifies ownership and prepends that guard). This file's own
-- checks are weaker (a flag + the seed shape): never run it by hand, on any database.
-- Shared specs (smoke, sidebar-layout) need this prerequisite too; see e2e/README.md.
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

UPDATE users SET must_change_password = false
WHERE email IN (
  'manager@kinetra.local', 'coach.minh@kinetra.local', 'coach.hoa@kinetra.local',
  'reception.lan@kinetra.local', 'member.an@kinetra.local', 'member.linh@kinetra.local'
);
