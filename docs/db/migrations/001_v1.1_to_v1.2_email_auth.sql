-- =====================================================================
-- SCMS / Kinetra — Upgrade Migration: v1.1-2026-12-02 -> v1.2-2026-12-02
-- Purpose: Switch login/OTP from SMS (phone) to Email without wiping DB.
-- Usage:
--   docker exec -i scms-postgres psql -U scms -d scms -v ON_ERROR_STOP=1 < docs/db/migrations/001_v1.1_to_v1.2_email_auth.sql
-- =====================================================================

BEGIN;

-- 1. users: email becomes NOT NULL + case-insensitive unique; phone becomes optional contact info
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_phone_key;
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;

-- Backfill any dev rows that had NULL/blank email so NOT NULL & unique index succeed cleanly
UPDATE users
SET email = 'user_' || id || '@migrated.local'
WHERE email IS NULL OR BTRIM(email) = '';

ALTER TABLE users ALTER COLUMN email SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_norm ON users (LOWER(BTRIM(email)));
CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone) WHERE phone IS NOT NULL;

-- 2. otp_codes: replace phone column with email, migrate CHANGE_PHONE -> CHANGE_EMAIL
DROP INDEX IF EXISTS idx_otp_codes_phone_purpose_created;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name   = 'otp_codes'
          AND column_name  = 'phone'
    ) THEN
        ALTER TABLE otp_codes ADD COLUMN IF NOT EXISTS email TEXT;

        UPDATE otp_codes o
        SET email = COALESCE(
            (SELECT u.email FROM users u WHERE u.id = o.user_id),
            o.phone || '@migrated.local'
        )
        WHERE o.email IS NULL;

        ALTER TABLE otp_codes ALTER COLUMN email SET NOT NULL;
        ALTER TABLE otp_codes DROP COLUMN phone;
    END IF;
END $$;

UPDATE otp_codes
SET purpose = 'CHANGE_EMAIL'
WHERE purpose = 'CHANGE_PHONE';

CREATE INDEX IF NOT EXISTS idx_otp_codes_email_purpose_created
    ON otp_codes (LOWER(BTRIM(email)), purpose, created_at);

-- 3. permissions: rename #5 member.change_phone -> member.change_email
UPDATE permissions
SET code = 'member.change_email',
    name = 'Đổi Email hộ'
WHERE id = 5 AND code = 'member.change_phone';

COMMIT;
