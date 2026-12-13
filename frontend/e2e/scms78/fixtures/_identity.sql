-- Fixture identity resolver. Composed into the guarded transaction by e2e/scms78/support/db.ts and by the runner
-- (scripts/lib/fixture-sql.mjs); refuses to run on its own. Read-only: nothing here modifies business data.
--
-- The SCMS-78 specs need one class, its coach and two students. They are located by BUSINESS identity (e-mail, member
-- code, class name + course + sport + coach), never by a numeric id, because ids depend on the insert order of the seed.
-- Each identity is resolved ONCE, in the DO block below: the lookup counts the rows that match the full identity, fails
-- fast with the missing or ambiguous identity named, and stores the verified id in pg_temp.fx_ids. The psql variables are
-- read back from that table, so no id is ever re-selected with a weaker condition than the one that was verified (a decoy
-- with the same name but another course, sport, coach or room can neither make the answer ambiguous nor be picked).
--
-- Sets psql variables: fx_coach_id, fx_hoa_id, fx_an_id, fx_linh_id, fx_class_id, fx_class_name, fx_room_id,
-- fx_foreign_class_id (a class of coach.hoa), fx_finished_class_id (a FINISHED class of the same coach without plans),
-- fx_equipment_id, fx_s1..fx_s4.
\set ON_ERROR_STOP on
\if :{?scms78_fixture_tx}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'this file is applied only by the SCMS-78 test infrastructure, inside its guarded transaction (scripts/lib/fixture-sql.mjs); it must not be run by hand.'; END $$;
\endif

DROP TABLE IF EXISTS pg_temp.fx_ids;
CREATE TEMP TABLE fx_ids (k text PRIMARY KEY, v bigint NOT NULL, t text);

CREATE OR REPLACE FUNCTION pg_temp.fx_one(label text, matches int) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  IF matches = 0 THEN
    RAISE EXCEPTION 'Fixture identity missing: % (docs/db/seed-dev.sql no longer provides it).', label;
  ELSIF matches > 1 THEN
    RAISE EXCEPTION 'Fixture identity ambiguous: % matches % rows.', label, matches;
  END IF;
END $f$;

DO $$
DECLARE
  v_coach int; v_hoa int; v_an int; v_linh int; v_class int; v_n int; v_room int; v_finished int; v_foreign int; v_equipment int; v_session int;
  c_class_name constant text := 'Bơi Ếch Cơ Bản K01';
BEGIN
  -- Staff and students: e-mail identifies the person, the role proves the entity type.
  SELECT count(*), min(u.id) INTO v_n, v_coach FROM users u JOIN roles r ON r.id = u.role_id
   WHERE lower(btrim(u.email)) = 'coach.minh@kinetra.local' AND r.code = 'COACH' AND u.status = 'ACTIVE';
  PERFORM pg_temp.fx_one('ACTIVE COACH coach.minh@kinetra.local', v_n);

  SELECT count(*), min(u.id) INTO v_n, v_hoa FROM users u JOIN roles r ON r.id = u.role_id
   WHERE lower(btrim(u.email)) = 'coach.hoa@kinetra.local' AND r.code = 'COACH' AND u.status = 'ACTIVE';
  PERFORM pg_temp.fx_one('ACTIVE COACH coach.hoa@kinetra.local', v_n);

  SELECT count(*), min(u.id) INTO v_n, v_an FROM users u JOIN roles r ON r.id = u.role_id
    JOIN member_profiles p ON p.user_id = u.id
   WHERE lower(btrim(u.email)) = 'member.an@kinetra.local' AND r.code = 'MEMBER' AND u.status = 'ACTIVE' AND p.member_code = 'HV00001';
  PERFORM pg_temp.fx_one('ACTIVE MEMBER member.an@kinetra.local (HV00001)', v_n);

  SELECT count(*), min(u.id) INTO v_n, v_linh FROM users u JOIN roles r ON r.id = u.role_id
    JOIN member_profiles p ON p.user_id = u.id
   WHERE lower(btrim(u.email)) = 'member.linh@kinetra.local' AND r.code = 'MEMBER' AND u.status = 'ACTIVE' AND p.member_code = 'HV00002';
  PERFORM pg_temp.fx_one('ACTIVE MEMBER member.linh@kinetra.local (HV00002)', v_n);

  -- The class: name + course + sport, owned by that coach.
  SELECT count(*), min(c.id) INTO v_n, v_class FROM classes c
    JOIN courses co ON co.id = c.course_id JOIN sports sp ON sp.id = co.sport_id
   WHERE c.name = c_class_name AND c.deleted_at IS NULL
     AND co.name = 'Bơi Ếch Cơ Bản' AND sp.name = 'Bơi lội' AND c.coach_id = v_coach;
  PERFORM pg_temp.fx_one('class "Bơi Ếch Cơ Bản K01" (course "Bơi Ếch Cơ Bản", sport "Bơi lội", coach coach.minh)', v_n);

  -- Room and equipment of the class: the swim room owns the swim equipment (the coach facility-report spec relies on it).
  SELECT c.room_id INTO v_room FROM classes c WHERE c.id = v_class;
  SELECT count(*), min(e.id) INTO v_n, v_equipment FROM room_equipment re JOIN equipment e ON e.id = re.equipment_id
   WHERE re.room_id = v_room AND e.name = 'Phao lưng & ván tập bơi EVA' AND e.deleted_at IS NULL;
  PERFORM pg_temp.fx_one('equipment "Phao lưng & ván tập bơi EVA" in the class room', v_n);

  -- A class taught by ANOTHER coach, to prove the coach is refused access to it.
  SELECT count(*), min(c.id) INTO v_n, v_foreign FROM classes c
   WHERE c.name = 'Yoga Thư Giãn & Phục Hồi K00' AND c.deleted_at IS NULL AND c.coach_id = v_hoa;
  PERFORM pg_temp.fx_one('class "Yoga Thư Giãn & Phục Hồi K00" of coach.hoa', v_n);

  -- A finished class of the same coach that has no training plans (the "rapid class switching" spec switches to it).
  SELECT count(*), min(c.id) INTO v_n, v_finished FROM classes c
   WHERE c.name = 'Cầu Lông Cơ Bản K00' AND c.deleted_at IS NULL AND c.status = 'FINISHED' AND c.coach_id = v_coach;
  PERFORM pg_temp.fx_one('FINISHED class "Cầu Lông Cơ Bản K00" of coach.minh', v_n);
  SELECT count(*) INTO v_n FROM training_plans WHERE class_id = v_finished AND deleted_at IS NULL;
  IF v_n <> 0 THEN
    RAISE EXCEPTION 'Fixture precondition: the FINISHED class "Cầu Lông Cơ Bản K00" must have no training plans (found %).', v_n;
  END IF;

  -- Business preconditions of the fixture: member An is enrolled and the first four sessions exist.
  SELECT count(*) INTO v_n FROM enrollments WHERE class_id = v_class AND member_id = v_an AND status = 'ENROLLED';
  PERFORM pg_temp.fx_one('ENROLLED enrollment of member.an in the class', v_n);

  INSERT INTO pg_temp.fx_ids (k, v, t) VALUES
    ('coach', v_coach, NULL), ('hoa', v_hoa, NULL), ('an', v_an, NULL), ('linh', v_linh, NULL),
    ('class', v_class, c_class_name), ('room', v_room, NULL), ('equipment', v_equipment, NULL),
    ('foreign', v_foreign, NULL), ('finished', v_finished, NULL);
  FOR i IN 1..4 LOOP
    SELECT count(*), min(id) INTO v_n, v_session FROM sessions WHERE class_id = v_class AND seq_no = i;
    PERFORM pg_temp.fx_one(format('session #%s of the class', i), v_n);
    INSERT INTO pg_temp.fx_ids (k, v) VALUES ('s' || i, v_session);
  END LOOP;
END $$;

SELECT
  max(v) FILTER (WHERE k = 'coach')     AS fx_coach_id,
  max(v) FILTER (WHERE k = 'hoa')       AS fx_hoa_id,
  max(v) FILTER (WHERE k = 'an')        AS fx_an_id,
  max(v) FILTER (WHERE k = 'linh')      AS fx_linh_id,
  max(v) FILTER (WHERE k = 'class')     AS fx_class_id,
  max(t) FILTER (WHERE k = 'class')     AS fx_class_name,
  max(v) FILTER (WHERE k = 'room')      AS fx_room_id,
  max(v) FILTER (WHERE k = 'foreign')   AS fx_foreign_class_id,
  max(v) FILTER (WHERE k = 'finished')  AS fx_finished_class_id,
  max(v) FILTER (WHERE k = 'equipment') AS fx_equipment_id,
  max(v) FILTER (WHERE k = 's1')        AS fx_s1,
  max(v) FILTER (WHERE k = 's2')        AS fx_s2,
  max(v) FILTER (WHERE k = 's3')        AS fx_s3,
  max(v) FILTER (WHERE k = 's4')        AS fx_s4
FROM pg_temp.fx_ids \gset
