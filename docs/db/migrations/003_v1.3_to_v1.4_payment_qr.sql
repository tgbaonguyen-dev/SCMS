BEGIN;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS qr_created_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS qr_issued_by INT REFERENCES users(id),
    ADD COLUMN IF NOT EXISTS qr_blocked_at TIMESTAMPTZ;

-- Use recorded issuance times when upgrading older development installations.
UPDATE orders o SET qr_created_at = issued.created_at, qr_issued_by = issued.actor_id
FROM (SELECT DISTINCT ON (entity_id) entity_id, actor_id, created_at
      FROM audit_logs WHERE entity_type = 'ORDER' AND action = 'PAYMENT_QR_ISSUED'
      ORDER BY entity_id, created_at, id) issued
WHERE o.id::text = issued.entity_id AND o.qr_created_at IS NULL;

UPDATE orders o SET qr_blocked_at = blocked.created_at
FROM (SELECT entity_id, actor_id, MAX(created_at) AS created_at FROM audit_logs
      WHERE entity_type = 'ORDER' AND action = 'PAYMENT_QR_BLOCKED'
      GROUP BY entity_id, actor_id) blocked
WHERE o.id::text = blocked.entity_id AND o.member_id = blocked.actor_id AND o.qr_blocked_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_provider_ref ON orders(provider_ref) WHERE provider_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_qr_issuer_time ON orders(qr_issued_by, qr_created_at) WHERE qr_created_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_member_block ON orders(member_id, qr_blocked_at) WHERE qr_blocked_at IS NOT NULL;
COMMIT;
