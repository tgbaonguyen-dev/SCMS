-- =====================================================================
-- SCMS / Kinetra — Upgrade Migration: v1.2-2026-12-02 -> v1.3-2026-12-06
-- Purpose:
--   1. Add soft delete (deleted_at) to training_plans (UC44).
--   2. Add soft delete (deleted_at) to equipment (UC21) with partial unique name index.
--   3. Add applied_plan_id and applied_at to ai_recommendations (UC49).
-- Usage:
--   docker exec -i scms-postgres psql -U scms -d scms -v ON_ERROR_STOP=1 < docs/db/migrations/002_v1.2_to_v1.3_training_plan_soft_delete.sql
-- =====================================================================

BEGIN;

-- 1. training_plans: soft delete
ALTER TABLE training_plans ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

DROP INDEX IF EXISTS idx_training_plans_class_member;
CREATE INDEX IF NOT EXISTS idx_training_plans_class_member
    ON training_plans (class_id, member_id)
    WHERE deleted_at IS NULL;

-- 2. equipment: soft delete + partial unique case-insensitive name index
ALTER TABLE equipment ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

DROP INDEX IF EXISTS uq_equipment_name_ci;
CREATE UNIQUE INDEX IF NOT EXISTS uq_equipment_name_ci
    ON equipment (LOWER(BTRIM(name)))
    WHERE deleted_at IS NULL;

-- 3. ai_recommendations: track which training plan a recommendation was applied to
ALTER TABLE ai_recommendations
    ADD COLUMN IF NOT EXISTS applied_plan_id INT REFERENCES training_plans(id) ON DELETE SET NULL;

ALTER TABLE ai_recommendations
    ADD COLUMN IF NOT EXISTS applied_at TIMESTAMPTZ;

COMMIT;
