BEGIN;
CREATE TABLE IF NOT EXISTS coach_sports (
    coach_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sport_id INT NOT NULL REFERENCES sports(id) ON DELETE RESTRICT,
    PRIMARY KEY (coach_id, sport_id)
);

ALTER TABLE sessions
    ADD COLUMN IF NOT EXISTS session_type VARCHAR(30) NOT NULL DEFAULT 'REGULAR',
    ADD COLUMN IF NOT EXISTS makeup_for_session_id INT REFERENCES sessions(id),
    DROP CONSTRAINT IF EXISTS chk_makeup_source,
    ADD CONSTRAINT chk_makeup_source CHECK (
        session_type IN ('REGULAR', 'MAKEUP', 'EXTRA')
        AND (session_type = 'MAKEUP') = (makeup_for_session_id IS NOT NULL)
        AND makeup_for_session_id IS DISTINCT FROM id
    );
CREATE UNIQUE INDEX IF NOT EXISTS uq_sessions_live_makeup ON sessions(makeup_for_session_id)
    WHERE makeup_for_session_id IS NOT NULL AND status <> 'CANCELLED';
UPDATE equipment SET group_name = CASE group_name
    WHEN 'Dụng cụ Yoga' THEN 'TRAINING_ACCESSORY'
    WHEN 'Dụng cụ Bơi lội' THEN 'AQUATIC_EQUIPMENT'
    WHEN 'Bóng thi đấu' THEN 'SPORT_EQUIPMENT'
    WHEN 'Dụng cụ Cầu lông' THEN 'SPORT_EQUIPMENT'
    WHEN 'Dụng cụ Bóng bàn' THEN 'SPORT_EQUIPMENT'
    WHEN 'Dụng cụ Tennis' THEN 'SPORT_EQUIPMENT'
    WHEN 'Dụng cụ bổ trợ' THEN 'TRAINING_ACCESSORY'
    WHEN 'Thiết bị Gym' THEN CASE
        WHEN name LIKE 'Tạ đơn%' OR name LIKE 'Thanh đòn%' THEN 'WEIGHT'
        WHEN name LIKE 'Máy chạy bộ%' THEN 'FITNESS_MACHINE'
        ELSE group_name END
    ELSE group_name END
WHERE group_name NOT IN ('WEIGHT','FITNESS_MACHINE','TRAINING_ACCESSORY','SPORT_EQUIPMENT',
    'AQUATIC_EQUIPMENT','FACILITY','ELECTRONIC','OTHER');
DO $$
DECLARE unmapped text;
BEGIN
    SELECT string_agg(DISTINCT group_name, ', ') INTO unmapped FROM equipment
    WHERE group_name NOT IN ('WEIGHT','FITNESS_MACHINE','TRAINING_ACCESSORY','SPORT_EQUIPMENT',
        'AQUATIC_EQUIPMENT','FACILITY','ELECTRONIC','OTHER');
    IF unmapped IS NOT NULL THEN
        RAISE EXCEPTION 'Map equipment groups before upgrading: %', unmapped;
    END IF;
END $$;
ALTER TABLE equipment DROP CONSTRAINT IF EXISTS chk_equipment_group,
    ALTER COLUMN group_name TYPE VARCHAR(30),
    ADD CONSTRAINT chk_equipment_group CHECK (group_name IN (
        'WEIGHT', 'FITNESS_MACHINE', 'TRAINING_ACCESSORY', 'SPORT_EQUIPMENT',
        'AQUATIC_EQUIPMENT', 'FACILITY', 'ELECTRONIC', 'OTHER'));
ALTER TABLE courses DROP COLUMN IF EXISTS suggested_price;
COMMIT;
