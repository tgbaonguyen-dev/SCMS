BEGIN;
ALTER TABLE attendances ALTER COLUMN recorded_by DROP NOT NULL;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'attendances'::regclass
                   AND conname = 'ck_attendances_automatic_absence') THEN
        ALTER TABLE attendances ADD CONSTRAINT ck_attendances_automatic_absence
            CHECK (recorded_by IS NOT NULL OR status = 'ABSENT');
    END IF;
END $$;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS qr_cancel_pending BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_orders_pending_qr_cancel ON orders(id) WHERE qr_cancel_pending;
COMMIT;
