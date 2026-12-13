-- Prints the resolved fixture identities as one line of JSON. Read-only. Composed after _identity.sql (which defines the
-- :fx_* variables) by the runner and by e2e/scms78/support/db.ts; not a standalone script (an undefined :fx_* variable is a
-- syntax error, so it fails closed).
\set ON_ERROR_STOP on
\if :{?scms78_fixture_tx}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'this file is applied only by the SCMS-78 test infrastructure, inside its guarded transaction (scripts/lib/fixture-sql.mjs); it must not be run by hand.'; END $$;
\endif
\pset tuples_only on
\pset format unaligned
SELECT json_build_object(
  'classId', :fx_class_id,
  'className', :'fx_class_name',
  'classLabel', (SELECT c.name || ' (' || sp.name || ')' FROM classes c JOIN courses co ON co.id = c.course_id
                 JOIN sports sp ON sp.id = co.sport_id WHERE c.id = :fx_class_id),
  'foreignClassId', :fx_foreign_class_id,
  'finishedClassId', :fx_finished_class_id,
  'roomId', :fx_room_id,
  'equipmentId', :fx_equipment_id,
  'coach', (SELECT json_build_object('id', u.id, 'name', u.full_name, 'email', u.email) FROM users u WHERE u.id = :fx_coach_id),
  'otherCoach', (SELECT json_build_object('id', u.id, 'name', u.full_name, 'email', u.email) FROM users u WHERE u.id = :fx_hoa_id),
  'an', (SELECT json_build_object('id', u.id, 'name', u.full_name, 'email', u.email) FROM users u WHERE u.id = :fx_an_id),
  'linh', (SELECT json_build_object('id', u.id, 'name', u.full_name, 'email', u.email) FROM users u WHERE u.id = :fx_linh_id),
  'sessionIds', json_build_array(:fx_s1, :fx_s2, :fx_s3, :fx_s4)
);
