-- Prerequisite for the C04/C05 specs: makes the training plans of class 1 deterministic instead of relying on the
-- plans that docs/db/seed-dev.sql happens to create (their dates depend on the day the seed was loaded).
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

-- A wide, fixed class window: the specs use fixed calendar dates (2026-12-xx) for plans.
UPDATE classes SET start_date = '2026-12-01', end_date = '2027-12-31', status = 'OPEN' WHERE id = 1;

UPDATE ai_recommendations SET applied_plan_id = NULL WHERE class_id = 1;
DELETE FROM training_plan_versions WHERE plan_id IN (SELECT id FROM training_plans WHERE class_id = 1);
DELETE FROM training_plans WHERE class_id = 1;

WITH class_plan AS (
  INSERT INTO training_plans (class_id, member_id, created_by) VALUES (1, NULL, 2) RETURNING id
), member_plan AS (
  INSERT INTO training_plans (class_id, member_id, created_by) VALUES (1, 5, 2) RETURNING id
)
INSERT INTO training_plan_versions (plan_id, version_no, title, content, effective_from, effective_to, created_by)
SELECT id, 1, 'Giáo án Bơi Ếch tuần 1-2 (cố định)',
       E'1. Khởi động trên cạn 10 phút\n2. Thở bóng + nổi sấp 15 phút\n3. Đập chân ếch với ván 4x25m\n4. Giãn cơ 8 phút',
       DATE '2026-12-07', DATE '2026-12-21', 2 FROM class_plan
UNION ALL
SELECT id, 1, 'Bài bổ trợ thở cho Nguyễn Văn An (cố định)',
       'Tập nhịp thở 3 giây hít vào - 5 giây thở ra dưới nước, lặp 3 hiệp x 10 lần.',
       DATE '2026-12-07', DATE '2026-12-21', 2 FROM member_plan;
