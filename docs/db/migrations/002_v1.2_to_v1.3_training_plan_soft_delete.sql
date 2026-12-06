-- =====================================================================
-- SCMS / Kinetra — Upgrade Migration: v1.2-2026-12-02 -> v1.3-2026-12-06
-- Purpose: Add soft delete (deleted_at) to training_plans (UC44).
-- Usage:
--   docker exec -i scms-postgres psql -U scms -d scms -v ON_ERROR_STOP=1 < docs/db/migrations/002_v1.2_to_v1.3_training_plan_soft_delete.sql
-- =====================================================================

BEGIN;

ALTER TABLE training_plans ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

DROP INDEX IF EXISTS idx_training_plans_class_member;
CREATE INDEX IF NOT EXISTS idx_training_plans_class_member
    ON training_plans (class_id, member_id)
    WHERE deleted_at IS NULL;

COMMIT;
