-- Prerequisite for the C04/C05 specs: makes the training plans of the fixture class deterministic instead of relying on the
-- plans that docs/db/seed-dev.sql happens to create (their dates depend on the day the seed was loaded).
-- Applied ONLY by the SCMS-78 test infrastructure (e2e/scms78/support/db.ts), which first verifies ownership (container label +
-- run marker younger than 6 hours) and prepends that guard and _identity.sql (which defines the :fx_* variables).
-- It refuses to run unless it is inside that transaction (fail closed: an ERROR, not \quit); never run it by hand.
\set ON_ERROR_STOP on
\if :{?scms78_fixture_tx}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'this file is applied only by the SCMS-78 test infrastructure, inside its guarded transaction (scripts/lib/fixture-sql.mjs); it must not be run by hand.'; END $$;
\endif
\if :{?fx_class_id}
\else
  DO $$ BEGIN RAISE EXCEPTION 'REFUSING TO RUN: %', 'fixture identities (_identity.sql) were not resolved first.'; END $$;
\endif

-- A wide, fixed class window: the specs use fixed calendar dates (2026-12-xx) for plans. The class status is left as seeded.
UPDATE classes SET start_date = '2026-12-01', end_date = '2027-12-31' WHERE id = :fx_class_id;

UPDATE ai_recommendations SET applied_plan_id = NULL WHERE class_id = :fx_class_id;
DELETE FROM training_plan_versions WHERE plan_id IN (SELECT id FROM training_plans WHERE class_id = :fx_class_id);
DELETE FROM training_plans WHERE class_id = :fx_class_id;

WITH class_plan AS (
  INSERT INTO training_plans (class_id, member_id, created_by) VALUES (:fx_class_id, NULL, :fx_coach_id) RETURNING id
), member_plan AS (
  INSERT INTO training_plans (class_id, member_id, created_by) VALUES (:fx_class_id, :fx_an_id, :fx_coach_id) RETURNING id
)
INSERT INTO training_plan_versions (plan_id, version_no, title, content, effective_from, effective_to, created_by)
SELECT id, 1, 'Giáo án Bơi Ếch tuần 1-2 (cố định)',
       E'1. Khởi động trên cạn 10 phút\n2. Thở bóng + nổi sấp 15 phút\n3. Đập chân ếch với ván 4x25m\n4. Giãn cơ 8 phút',
       DATE '2026-12-07', DATE '2026-12-21', :fx_coach_id FROM class_plan
UNION ALL
SELECT id, 1, 'Bài bổ trợ thở cho Nguyễn Văn An (cố định)',
       'Tập nhịp thở 3 giây hít vào - 5 giây thở ra dưới nước, lặp 3 hiệp x 10 lần.',
       DATE '2026-12-07', DATE '2026-12-21', :fx_coach_id FROM member_plan;
