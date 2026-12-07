-- Prepended by e2e/scms78/support/db.ts (runGuardedSql) after the ownership guard. Not a standalone script.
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

