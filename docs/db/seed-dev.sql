-- =============================================================================
-- SCMS (Kinetra) - Development Demo Seed Data (PostgreSQL 17)
-- =============================================================================
-- Prerequisite: docs/db/v1.2-2026-12-02/schema.sql has already been applied
-- (roles, permissions, role_permissions, system_settings, and manager id=1).
--
-- Safe to run multiple times (idempotent).
-- Usage:
--   docker exec -i scms-postgres psql -U scms -d scms < docs/db/seed-dev.sql
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Demo Users (Manager password + Coach, Receptionist, 2 Members)
-- Dev password for all 6 seeded accounts: Kinetra@2026
-- (ASP.NET Core Identity V3 PBKDF2-SHA512, 210,000 iterations)
-- -----------------------------------------------------------------------------
INSERT INTO users (email, password_hash, full_name, role_id, status, phone)
VALUES
    ('coach.minh@kinetra.local',    'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==', 'Trần Quang Minh', 2, 'ACTIVE', '0901000002'),
    ('coach.hoa@kinetra.local',     'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==', 'Nguyễn Thị Hoa',  2, 'ACTIVE', '0901000005'),
    ('reception.lan@kinetra.local', 'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==', 'Lê Thị Lan',      4, 'ACTIVE', '0901000004'),
    ('member.an@kinetra.local',     'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==', 'Nguyễn Văn An',   3, 'ACTIVE', '0901000003'),
    ('member.linh@kinetra.local',   'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==', 'Phạm Thùy Linh',  3, 'ACTIVE', '0901000006')
ON CONFLICT DO NOTHING;

-- Backfill valid dev password hash for seeded accounts previously inserted with NULL / placeholder
UPDATE users
SET password_hash = 'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ=='
WHERE email IN (
    'manager@kinetra.local',
    'coach.minh@kinetra.local',
    'coach.hoa@kinetra.local',
    'reception.lan@kinetra.local',
    'member.an@kinetra.local',
    'member.linh@kinetra.local'
)
  AND (password_hash IS NULL OR password_hash = 'DEV_PLACEHOLDER_HASH');

-- Coach profiles
INSERT INTO coach_profiles (user_id, bio, years_experience, specialties, certifications)
SELECT u.id,
       'Huấn luyện viên bơi lội và thể lực tổng hợp, 7 năm kinh nghiệm giảng dạy người mới.',
       7,
       'Bơi lội, Gym & Thể hình, Cầu lông',
       ARRAY['Chứng chỉ HLV Bơi Quốc gia', 'Chứng chỉ Sơ cấp cứu Hồ bơi']
FROM users u
WHERE u.email = 'coach.minh@kinetra.local'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO coach_profiles (user_id, bio, years_experience, specialties, certifications)
SELECT u.id,
       'Huấn luyện viên Yoga, Bóng chuyền và Bóng rổ phong trào, 5 năm kinh nghiệm.',
       5,
       'Yoga, Bóng chuyền, Bóng rổ, Bóng bàn, Tennis',
       ARRAY['Chứng chỉ Yoga 200h', 'Chứng chỉ HLV Bóng chuyền Cơ bản']
FROM users u
WHERE u.email = 'coach.hoa@kinetra.local'
ON CONFLICT (user_id) DO NOTHING;

-- Member profiles (An: ai_consent = TRUE; Linh: ai_consent = FALSE for UC49 testing)
INSERT INTO member_profiles (
    user_id, member_code, date_of_birth, gender, training_goal,
    health_answers, has_health_flag, health_declared_at,
    emergency_contact_name, emergency_contact_phone, ai_consent, ai_consent_at
)
SELECT u.id, 'HV00001', DATE '1999-05-15', 'MALE', 'Tăng sức bền tim mạch và bơi ếch đúng kỹ thuật',
       '[false,false,false,false,false,false,false,null,false]'::jsonb, FALSE, NOW(),
       'Nguyễn Văn Bình', '0909111222', TRUE, NOW()
FROM users u
WHERE u.email = 'member.an@kinetra.local'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO member_profiles (
    user_id, member_code, date_of_birth, gender, training_goal,
    health_answers, has_health_flag, health_declared_at,
    emergency_contact_name, emergency_contact_phone, ai_consent, ai_consent_at
)
SELECT u.id, 'HV00002', DATE '2001-09-20', 'FEMALE', 'Cải thiện độ dẻo dai và giảm căng thẳng vai gáy',
       '[false,false,false,false,false,false,false,false,false]'::jsonb, FALSE, NOW(),
       'Phạm Văn Hùng', '0909333444', FALSE, NULL
FROM users u
WHERE u.email = 'member.linh@kinetra.local'
ON CONFLICT (user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Sports (8 sports matching the 8 official coaching PDF manuals)
-- -----------------------------------------------------------------------------
INSERT INTO sports (name, description, status)
SELECT v.name, v.description, 'ACTIVE'
FROM (VALUES
    ('Yoga',           'Yoga căn bản, hô hấp Pranayama và cải thiện độ linh hoạt theo Common Yoga Protocol.'),
    ('Bơi lội',        'Đào tạo bơi ếch, bơi sải, kỹ thuật thở và an toàn dưới nước cho mọi cấp độ.'),
    ('Bóng rổ',        'Kỹ thuật nhồi bóng, chuyền bóng, ném rổ và phối hợp đội hình theo chuẩn FIBA/WABC.'),
    ('Bóng chuyền',    'Kỹ thuật đệm bóng, chuyền hai, phát bóng và chiến thuật theo giáo trình FIVB.'),
    ('Bóng bàn',       'Kỹ thuật cầm vợt, di chuyển bộ chân, giao bóng và đánh thuận/trái tay.'),
    ('Tennis',         'Kỹ thuật đánh thuận tay, trái tay, giao bóng và di chuyển trên sân quần vợt.'),
    ('Gym & Thể hình', 'Huấn luyện sức mạnh nền tảng, Squat/Bench/Deadlift và thể lực an toàn.'),
    ('Cầu lông',       'Kỹ thuật cầm vợt, di chuyển 6 góc sân, phông cầu, đập cầu và bỏ nhỏ.')
) AS v(name, description)
WHERE NOT EXISTS (
    SELECT 1 FROM sports s WHERE LOWER(BTRIM(s.name)) = LOWER(BTRIM(v.name)) AND s.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 3. Equipment
-- -----------------------------------------------------------------------------
INSERT INTO equipment (name, group_name, unit)
SELECT v.name, v.group_name, v.unit
FROM (VALUES
    ('Thảm tập Yoga TPE 6mm',    'Dụng cụ Yoga',      'tấm'),
    ('Phao lưng & ván tập bơi',  'Dụng cụ Bơi lội',   'bộ'),
    ('Bóng rổ da chuẩn số 7',    'Bóng thi đấu',      'quả'),
    ('Bóng chuyền tiêu chuẩn',   'Bóng thi đấu',      'quả'),
    ('Thanh đòn Olympic & tạ',   'Thiết bị Gym',      'bộ'),
    ('Vợt & ống cầu lông',       'Dụng cụ Cầu lông',  'bộ')
) AS v(name, group_name, unit)
WHERE NOT EXISTS (
    SELECT 1 FROM equipment e WHERE LOWER(BTRIM(e.name)) = LOWER(BTRIM(v.name))
);

-- -----------------------------------------------------------------------------
-- 4. Rooms + Room-Sports + Room-Equipment
-- -----------------------------------------------------------------------------
INSERT INTO rooms (name, room_type, capacity, area_m2, location, description, status)
SELECT v.name, v.room_type, v.capacity, v.area_m2, v.location, v.description, 'ACTIVE'
FROM (VALUES
    ('Studio Yoga A1',      'Phòng Studio',         20,  85.00, 'Tầng 2 - Khu A', 'Sàn gỗ chống trượt, ánh sáng tự nhiên, điều hòa êm.'),
    ('Hồ bơi Trong nhà B1', 'Hồ bơi 25m',           25, 312.50, 'Tầng 1 - Khu B', 'Hồ bơi 4 làn tiêu chuẩn 25m, hệ thống lọc nước tuần hoàn.'),
    ('Sân Đa năng C1',      'Sân trong nhà',        30, 420.00, 'Tầng 1 - Khu C', 'Sân sàn gỗ đạt chuẩn thi đấu bóng rổ và bóng chuyền.'),
    ('Khu Bóng bàn & Cầu lông D1', 'Sân trong nhà', 24, 280.00, 'Tầng 2 - Khu D', 'Gồm 4 sân cầu lông và 4 bàn bóng bàn tiêu chuẩn.'),
    ('Sân Tennis Ngoài trời E1',   'Sân ngoài trời',16, 650.00, 'Khu E - Sân ngoài', 'Mặt sân cứng phủ Acrylic, có đèn LED buổi tối.'),
    ('Phòng Gym & Sức mạnh G1',    'Phòng Gym',     25, 220.00, 'Tầng 2 - Khu G', 'Đầy đủ khung Squat Rack, ghế đẩy ngực và tạ rời.')
) AS v(name, room_type, capacity, area_m2, location, description)
WHERE NOT EXISTS (
    SELECT 1 FROM rooms r WHERE LOWER(BTRIM(r.name)) = LOWER(BTRIM(v.name))
);

-- Link rooms <-> sports
INSERT INTO room_sports (room_id, sport_id)
SELECT r.id, s.id
FROM (VALUES
    ('Studio Yoga A1',             'Yoga'),
    ('Hồ bơi Trong nhà B1',        'Bơi lội'),
    ('Sân Đa năng C1',             'Bóng rổ'),
    ('Sân Đa năng C1',             'Bóng chuyền'),
    ('Khu Bóng bàn & Cầu lông D1', 'Bóng bàn'),
    ('Khu Bóng bàn & Cầu lông D1', 'Cầu lông'),
    ('Sân Tennis Ngoài trời E1',   'Tennis'),
    ('Phòng Gym & Sức mạnh G1',    'Gym & Thể hình')
) AS m(room_name, sport_name)
JOIN rooms r ON LOWER(BTRIM(r.name)) = LOWER(BTRIM(m.room_name))
JOIN sports s ON LOWER(BTRIM(s.name)) = LOWER(BTRIM(m.sport_name)) AND s.deleted_at IS NULL
ON CONFLICT DO NOTHING;

-- Link rooms <-> equipment
INSERT INTO room_equipment (room_id, equipment_id, total_qty, broken_qty)
SELECT r.id, e.id, m.total_qty, m.broken_qty
FROM (VALUES
    ('Studio Yoga A1',             'Thảm tập Yoga TPE 6mm',   25, 0),
    ('Hồ bơi Trong nhà B1',        'Phao lưng & ván tập bơi', 30, 1),
    ('Sân Đa năng C1',             'Bóng rổ da chuẩn số 7',   15, 0),
    ('Sân Đa năng C1',             'Bóng chuyền tiêu chuẩn',  15, 0),
    ('Khu Bóng bàn & Cầu lông D1', 'Vợt & ống cầu lông',      20, 1),
    ('Phòng Gym & Sức mạnh G1',    'Thanh đòn Olympic & tạ',  12, 0)
) AS m(room_name, eq_name, total_qty, broken_qty)
JOIN rooms r ON LOWER(BTRIM(r.name)) = LOWER(BTRIM(m.room_name))
JOIN equipment e ON LOWER(BTRIM(e.name)) = LOWER(BTRIM(m.eq_name))
ON CONFLICT (room_id, equipment_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. Courses (8 courses - 1 per sport with realistic syllabus for Gemini AI)
-- -----------------------------------------------------------------------------
INSERT INTO courses (sport_id, name, level, standard_sessions, min_capacity, learning_outcome, syllabus, suggested_price, status)
SELECT s.id, v.course_name, v.level, v.sessions, v.min_cap, v.outcome, v.syllabus, v.price, 'ACTIVE'
FROM (VALUES
    ('Yoga', 'Yoga Căn Bản 12 Buổi', 'BASIC', 12, 5,
     'Thực hiện chuẩn chuỗi khởi động khớp, 15 tư thế đứng/ngồi cơ bản và hít thở Pranayama an toàn.',
     'Buổi 1-3: Làm nóng khớp & hơi thở; Buổi 4-8: Tư thế đứng & thăng bằng; Buổi 9-12: Tư thế ngồi, thư giãn và chuỗi 45 phút hoàn chỉnh.',
     1200000),
    ('Bơi lội', 'Bơi Ếch Cơ Bản 12 Buổi', 'BASIC', 12, 4,
     'Tự tin thở dưới nước, nổi thả lỏng và bơi ếch liên tục tối thiểu 25m đúng nhịp.',
     'Buổi 1-3: Làm quen nước, thở bóng, nổi sấp; Buổi 4-7: Kỹ thuật chân ếch với ván; Buổi 8-12: Quạt tay và phối hợp tay-chân-thở.',
     1800000),
    ('Bóng rổ', 'Bóng Rổ Nền Tảng 12 Buổi', 'BASIC', 12, 6,
     'Nắm vững tư thế phòng thủ, nhồi bóng 2 tay, chuyền ngực và lên rổ cơ bản.',
     'Buổi 1-4: Bộ chân & kiểm soát bóng; Buổi 5-8: Chuyền bắt & ném gần; Buổi 9-12: Lên rổ & đấu tập 3v3.',
     1500000),
    ('Bóng chuyền', 'Bóng Chuyền Cơ Bản 12 Buổi', 'BASIC', 12, 6,
     'Đệm bóng ổn định, chuyền bóng cao tay, phát bóng thấp tay qua lưới và hiểu vị trí xoay vòng.',
     'Buổi 1-4: Tư thế chuẩn bị & đệm bóng; Buổi 5-8: Chuyền cao tay & phát bóng; Buổi 9-12: Phối hợp bước 1-2-3 & thi đấu tập.',
     1400000),
    ('Bóng bàn', 'Bóng Bàn Nhập Môn 12 Buổi', 'BASIC', 12, 4,
     'Cầm vợt đúng chuẩn, đôi công thuận tay/trái tay liên tục 10 chạm và giao bóng hợp lệ.',
     'Buổi 1-3: Cầm vợt & cảm giác bóng; Buổi 4-8: Đánh đều thuận tay & trái tay; Buổi 9-12: Giao bóng cơ bản & di chuyển bước ngang.',
     1300000),
    ('Tennis', 'Tennis Cơ Bản 12 Buổi', 'BASIC', 12, 4,
     'Thực hiện đúng kỹ thuật Forehand, Backhand, giao bóng cơ bản và đánh qua lại ở cuối sân.',
     'Buổi 1-4: Cầm vợt & Forehand; Buổi 5-8: Backhand & di chuyển tách bước; Buổi 9-12: Volley, giao bóng và tính điểm set đấu.',
     2200000),
    ('Gym & Thể hình', 'Sức Mạnh Nền Tảng 12 Buổi', 'BASIC', 12, 4,
     'Thực hiện chuẩn form Squat, Bench Press, Deadlift, biết tự khởi động và kiểm soát mức tạ an toàn.',
     'Buổi 1-4: Khởi động khớp, core & Bodyweight Squat; Buổi 5-8: Kỹ thuật thanh đòn Squat & Bench Press; Buổi 9-12: Deadlift & lịch tập 3 buổi/tuần.',
     1600000),
    ('Cầu lông', 'Cầu Lông Cơ Bản 12 Buổi', 'BASIC', 12, 4,
     'Cầm vợt đúng kỹ thuật, giao cầu thấp/cao tay, di chuyển 6 góc sân và phông cầu cuối sân.',
     'Buổi 1-4: Cầm vợt, tâng cầu & di chuyển cơ bản; Buổi 5-8: Phông cầu & giao cầu; Buổi 9-12: Bỏ nhỏ, đập cầu cơ bản & đánh đôi.',
     1350000)
) AS v(sport_name, course_name, level, sessions, min_cap, outcome, syllabus, price)
JOIN sports s ON LOWER(BTRIM(s.name)) = LOWER(BTRIM(v.sport_name)) AND s.deleted_at IS NULL
WHERE NOT EXISTS (
    SELECT 1 FROM courses c WHERE LOWER(BTRIM(c.name)) = LOWER(BTRIM(v.course_name)) AND c.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 6. Membership Plans
-- -----------------------------------------------------------------------------
INSERT INTO membership_plans (name, price, duration_days, description, is_on_sale)
SELECT v.name, v.price, v.days, v.description, TRUE
FROM (VALUES
    ('Gói Hội Viên 1 Tháng', 500000,  30,  'Sử dụng khu vực tập tự do và phòng thay đồ trong 30 ngày.'),
    ('Gói Hội Viên 3 Tháng', 1350000, 90,  'Tiết kiệm 10%, tập tự do trong 90 ngày liên tục.'),
    ('Gói Hội Viên 6 Tháng', 2400000, 180, 'Tiết kiệm 20%, tối đa thời hạn 180 ngày theo quy định trung tâm.')
) AS v(name, price, days, description)
WHERE NOT EXISTS (
    SELECT 1 FROM membership_plans mp WHERE LOWER(BTRIM(mp.name)) = LOWER(BTRIM(v.name)) AND mp.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 7. Sample Open Classes + Sessions + 1 Enrolled Member + 1 Body Measurement
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_coach_minh INT;
    v_coach_hoa  INT;
    v_member_an  INT;
    v_course_swim INT;
    v_course_yoga INT;
    v_room_swim  INT;
    v_room_yoga  INT;
    v_cls_swim   INT;
    v_cls_yoga   INT;
    v_base_date  DATE := CURRENT_DATE + 1;
BEGIN
    SELECT id INTO v_coach_minh FROM users WHERE email = 'coach.minh@kinetra.local';
    SELECT id INTO v_coach_hoa  FROM users WHERE email = 'coach.hoa@kinetra.local';
    SELECT id INTO v_member_an  FROM users WHERE email = 'member.an@kinetra.local';
    SELECT id INTO v_course_swim FROM courses WHERE name = 'Bơi Ếch Cơ Bản 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_course_yoga FROM courses WHERE name = 'Yoga Căn Bản 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_room_swim  FROM rooms WHERE name = 'Hồ bơi Trong nhà B1';
    SELECT id INTO v_room_yoga  FROM rooms WHERE name = 'Studio Yoga A1';

    -- Class 1: Swimming (OPEN)
    SELECT id INTO v_cls_swim FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01' AND deleted_at IS NULL;
    IF v_cls_swim IS NULL THEN
        INSERT INTO classes (
            course_id, name, coach_id, room_id, capacity, price,
            start_date, end_date, days_of_week, start_time, end_time,
            status, created_by
        ) VALUES (
            v_course_swim, 'Bơi Ếch Cơ Bản K01', v_coach_minh, v_room_swim, 12, 1800000,
            v_base_date, v_base_date + 14, ARRAY[1::smallint, 3::smallint, 5::smallint],
            TIME '08:00', TIME '09:30', 'OPEN', 1
        ) RETURNING id INTO v_cls_swim;

        INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
        VALUES
            (v_cls_swim, 1, (v_base_date     + TIME '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_base_date     + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_room_swim, v_coach_minh, 'SCHEDULED'),
            (v_cls_swim, 2, (v_base_date + 2 + TIME '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_base_date + 2 + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_room_swim, v_coach_minh, 'SCHEDULED'),
            (v_cls_swim, 3, (v_base_date + 4 + TIME '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_base_date + 4 + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_room_swim, v_coach_minh, 'SCHEDULED'),
            (v_cls_swim, 4, (v_base_date + 7 + TIME '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_base_date + 7 + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_room_swim, v_coach_minh, 'SCHEDULED');

        INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
        VALUES (v_cls_swim, v_member_an, 'ENROLLED', NOW(), 1);
    END IF;

    -- Class 2: Yoga (OPEN)
    SELECT id INTO v_cls_yoga FROM classes WHERE name = 'Yoga Căn Bản K01' AND deleted_at IS NULL;
    IF v_cls_yoga IS NULL THEN
        INSERT INTO classes (
            course_id, name, coach_id, room_id, capacity, price,
            start_date, end_date, days_of_week, start_time, end_time,
            status, created_by
        ) VALUES (
            v_course_yoga, 'Yoga Căn Bản K01', v_coach_hoa, v_room_yoga, 15, 1200000,
            v_base_date, v_base_date + 14, ARRAY[2::smallint, 4::smallint, 6::smallint],
            TIME '18:00', TIME '19:15', 'OPEN', 1
        ) RETURNING id INTO v_cls_yoga;

        INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
        VALUES
            (v_cls_yoga, 1, (v_base_date + 1 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_base_date + 1 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_room_yoga, v_coach_hoa, 'SCHEDULED'),
            (v_cls_yoga, 2, (v_base_date + 3 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_base_date + 3 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_room_yoga, v_coach_hoa, 'SCHEDULED'),
            (v_cls_yoga, 3, (v_base_date + 5 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_base_date + 5 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_room_yoga, v_coach_hoa, 'SCHEDULED'),
            (v_cls_yoga, 4, (v_base_date + 8 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_base_date + 8 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_room_yoga, v_coach_hoa, 'SCHEDULED');

        INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
        VALUES (v_cls_yoga, v_member_an, 'ENROLLED', NOW(), 1);
    END IF;

    -- Sample body measurement for Member An
    IF NOT EXISTS (SELECT 1 FROM body_measurements WHERE member_id = v_member_an AND deleted_at IS NULL) THEN
        INSERT INTO body_measurements (
            member_id, measured_on, method, weight_kg, height_cm, bmi,
            body_fat_pct, skeletal_muscle_kg, waist_cm, hip_cm, waist_hip_ratio,
            resting_hr, bp_systolic, bp_diastolic, note, recorded_by
        ) VALUES (
            v_member_an, CURRENT_DATE, 'BODY_COMPOSITION', 70.0, 175.0, 22.9,
            18.5, 33.2, 80.0, 95.0, 0.84,
            68, 118, 76, 'Đo đầu khóa — thể trạng bình thường', v_coach_minh
        );
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 8. Room Closures & Holiday Closures
-- -----------------------------------------------------------------------------
INSERT INTO room_closures (room_id, starts_at, ends_at, closure_type, note, status, created_by)
SELECT r.id,
       (CURRENT_DATE + 20 + TIME '13:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (CURRENT_DATE + 20 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       'MAINTENANCE',
       'Bảo trì định kỳ hệ thống lọc nước hồ bơi',
       'ACTIVE',
       1
FROM rooms r
WHERE r.name = 'Hồ bơi Trong nhà B1'
  AND NOT EXISTS (
      SELECT 1 FROM room_closures rc WHERE rc.room_id = r.id AND rc.note = 'Bảo trì định kỳ hệ thống lọc nước hồ bơi'
  );

INSERT INTO holiday_closures (name, start_date, end_date, created_by)
SELECT v.name, v.start_date, v.end_date, 1
FROM (VALUES
    ('Tết Dương lịch 2027',      DATE '2027-01-01', DATE '2027-01-02'),
    ('Nghỉ lễ 30/4 - 1/5/2027',  DATE '2027-04-30', DATE '2027-05-01')
) AS v(name, start_date, end_date)
WHERE NOT EXISTS (
    SELECT 1 FROM holiday_closures hc WHERE hc.name = v.name AND hc.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 9. Memberships, Adjustments, Orders, Payments, Invoices, Check-ins
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_member_an   INT;
    v_member_linh INT;
    v_reception   INT;
    v_plan_1m     INT;
    v_plan_3m     INT;
    v_mem_an      INT;
    v_mem_linh_1  INT;
    v_enr_swim    INT;
    v_ord_1       INT;
    v_ord_2       INT;
    v_pay_1       INT;
    v_pay_2       INT;
BEGIN
    SELECT id INTO v_member_an   FROM users WHERE email = 'member.an@kinetra.local';
    SELECT id INTO v_member_linh FROM users WHERE email = 'member.linh@kinetra.local';
    SELECT id INTO v_reception   FROM users WHERE email = 'reception.lan@kinetra.local';
    SELECT id INTO v_plan_1m     FROM membership_plans WHERE name = 'Gói Hội Viên 1 Tháng' AND deleted_at IS NULL;
    SELECT id INTO v_plan_3m     FROM membership_plans WHERE name = 'Gói Hội Viên 3 Tháng' AND deleted_at IS NULL;

    -- Active membership + adjustment for Member An
    SELECT id INTO v_mem_an FROM memberships WHERE member_id = v_member_an AND status = 'ACTIVE' LIMIT 1;
    IF v_mem_an IS NULL THEN
        INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
        VALUES (v_member_an, v_plan_1m, 30, CURRENT_DATE - 5, CURRENT_DATE + 29, 500000, 'ACTIVE', v_reception)
        RETURNING id INTO v_mem_an;

        INSERT INTO membership_adjustments (membership_id, days, reason, adjusted_by)
        VALUES (v_mem_an, 5, 'Cộng bù ngày bảo trì hồ bơi định kỳ', 1);
    END IF;

    -- Active + Queued memberships for Member Linh
    SELECT id INTO v_mem_linh_1 FROM memberships WHERE member_id = v_member_linh AND status = 'ACTIVE' LIMIT 1;
    IF v_mem_linh_1 IS NULL THEN
        INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
        VALUES (v_member_linh, v_plan_1m, 30, CURRENT_DATE - 10, CURRENT_DATE + 19, 500000, 'ACTIVE', v_reception)
        RETURNING id INTO v_mem_linh_1;

        INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
        VALUES (v_member_linh, v_plan_3m, 90, CURRENT_DATE + 20, CURRENT_DATE + 109, 1350000, 'PENDING_START', v_reception);
    END IF;

    -- Self-heal legacy dev seed rows that used 'QUEUED' instead of 'PENDING_START'
    UPDATE memberships SET status = 'PENDING_START' WHERE status = 'QUEUED';

    -- Paid Order + Cash Payment + Invoice for Member An's membership
    SELECT id INTO v_ord_1 FROM orders WHERE order_code = 'ORD0000001';
    IF v_ord_1 IS NULL THEN
        INSERT INTO orders (
            order_code, member_id, order_type, membership_id, amount, status,
            expires_at, paid_at, created_by
        ) VALUES (
            'ORD0000001', v_member_an, 'MEMBERSHIP', v_mem_an, 500000, 'PAID',
            NOW() - INTERVAL '4 days', NOW() - INTERVAL '5 days', v_reception
        ) RETURNING id INTO v_ord_1;

        INSERT INTO payments (order_id, method, amount, received_at, cash_received, collected_by, note)
        VALUES (v_ord_1, 'CASH', 500000, NOW() - INTERVAL '5 days', 500000, v_reception, 'Thu tiền mặt tại quầy')
        RETURNING id INTO v_pay_1;

        INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by)
        VALUES ('BL20260001', 'ORIGINAL', v_ord_1, v_pay_1, 'Nguyễn Văn An', 'Thanh toán Gói Hội Viên 1 Tháng', 500000, v_reception);
    END IF;

    -- Paid Order + VietQR Payment + Invoice for Member An's Swimming enrollment
    SELECT e.id INTO v_enr_swim
    FROM enrollments e
    JOIN classes c ON c.id = e.class_id
    WHERE e.member_id = v_member_an AND c.name = 'Bơi Ếch Cơ Bản K01'
    LIMIT 1;

    SELECT id INTO v_ord_2 FROM orders WHERE order_code = 'ORD0000002';
    IF v_ord_2 IS NULL AND v_enr_swim IS NOT NULL THEN
        INSERT INTO orders (
            order_code, member_id, order_type, enrollment_id, amount, status,
            expires_at, paid_at, provider_ref, created_by
        ) VALUES (
            'ORD0000002', v_member_an, 'CLASS', v_enr_swim, 1800000, 'PAID',
            NOW() - INTERVAL '2 days', NOW() - INTERVAL '3 days', 'PAYOS-DEMO-0002', v_member_an
        ) RETURNING id INTO v_ord_2;

        INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at, note)
        VALUES (v_ord_2, 'VIETQR', 1800000, 'TXN-VIETQR-DEMO-0002', NOW() - INTERVAL '3 days', 'Thanh toán VietQR tự động')
        RETURNING id INTO v_pay_2;

        INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by)
        VALUES ('BL20260002', 'ORIGINAL', v_ord_2, v_pay_2, 'Nguyễn Văn An', 'Học phí lớp Bơi Ếch Cơ Bản K01', 1800000, NULL);
    END IF;

    -- Check-ins
    IF NOT EXISTS (SELECT 1 FROM check_ins WHERE member_id = v_member_an) THEN
        INSERT INTO check_ins (member_id, checked_in_at, recorded_by)
        VALUES
            (v_member_an,   NOW() - INTERVAL '2 days',  v_reception),
            (v_member_an,   NOW() - INTERVAL '3 hours', v_reception),
            (v_member_linh, NOW() - INTERVAL '1 day',   v_reception);
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 10. Support Tickets & Replies, Notifications
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_member_an   INT;
    v_member_linh INT;
    v_coach_minh  INT;
    v_reception   INT;
    v_room_swim   INT;
    v_eq_float    INT;
    v_ticket_1    INT;
    v_ticket_2    INT;
BEGIN
    SELECT id INTO v_member_an   FROM users WHERE email = 'member.an@kinetra.local';
    SELECT id INTO v_member_linh FROM users WHERE email = 'member.linh@kinetra.local';
    SELECT id INTO v_coach_minh  FROM users WHERE email = 'coach.minh@kinetra.local';
    SELECT id INTO v_reception   FROM users WHERE email = 'reception.lan@kinetra.local';
    SELECT id INTO v_room_swim   FROM rooms WHERE name = 'Hồ bơi Trong nhà B1';
    SELECT id INTO v_eq_float    FROM equipment WHERE name = 'Phao lưng & ván tập bơi';

    -- Ticket 1: FACILITY (has both room_id and equipment_id per chk_support_tickets_facility)
    SELECT id INTO v_ticket_1 FROM support_tickets WHERE title = 'Hỏng dây đeo phao lưng hồ bơi B1' LIMIT 1;
    IF v_ticket_1 IS NULL THEN
        INSERT INTO support_tickets (owner_id, created_by, category, title, content, room_id, equipment_id, status)
        VALUES (
            v_coach_minh, v_coach_minh, 'FACILITY',
            'Hỏng dây đeo phao lưng hồ bơi B1',
            'Phát hiện 1 bộ phao lưng bị đứt khóa cài ở tủ số 2 hồ bơi B1.',
            v_room_swim, v_eq_float, 'IN_PROGRESS'
        ) RETURNING id INTO v_ticket_1;

        INSERT INTO support_ticket_replies (ticket_id, author_id, content, status_after)
        VALUES (v_ticket_1, v_reception, 'Đã tiếp nhận và chuyển bộ phận kỹ thuật thay khóa mới trong hôm nay.', 'IN_PROGRESS');
    END IF;

    -- Ticket 2: CLASS (DONE)
    SELECT id INTO v_ticket_2 FROM support_tickets WHERE title = 'Hỏi lịch mở lớp Yoga buổi sáng' LIMIT 1;
    IF v_ticket_2 IS NULL THEN
        INSERT INTO support_tickets (owner_id, created_by, category, title, content, status)
        VALUES (
            v_member_linh, v_member_linh, 'CLASS',
            'Hỏi lịch mở lớp Yoga buổi sáng',
            'Trung tâm có dự kiến mở thêm lớp Yoga 6h30 sáng tháng sau không ạ?',
            'DONE'
        ) RETURNING id INTO v_ticket_2;

        INSERT INTO support_ticket_replies (ticket_id, author_id, content, status_after)
        VALUES (v_ticket_2, v_reception, 'Có bạn nhé, trung tâm dự kiến mở lớp Yoga Sáng K02 vào tuần sau.', 'DONE');
    END IF;

    -- Self-heal old dev databases that still hold pre-PR#69 enum strings or broken notification links.
    UPDATE support_tickets SET category = 'CLASS' WHERE category = 'GENERAL';
    UPDATE support_tickets SET status = 'DONE' WHERE status = 'RESOLVED';
    UPDATE support_ticket_replies SET status_after = 'DONE' WHERE status_after = 'RESOLVED';

    -- Notifications (mix of unread and read)
    IF NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = v_member_an) THEN
        INSERT INTO notifications (user_id, event_type, title, content, link, read_at)
        VALUES
            (v_member_an,  'PAYMENT_SUCCESS',      'Thanh toán thành công',       'Đơn ORD0000002 lớp Bơi Ếch Cơ Bản K01 đã hoàn tất.', '/member/my-classes', NOW() - INTERVAL '2 days'),
            (v_member_an,  'TRAINING_PLAN_UPDATED','Kế hoạch tập mới',            'HLV Trần Quang Minh vừa cập nhật giáo án tuần 1-4 cho lớp Bơi.', '/member/my-classes', NULL),
            (v_coach_minh, 'TICKET_UPDATED',       'Phiếu hỗ trợ đang xử lý',     'Phiếu báo hỏng phao lưng hồ bơi B1 đã chuyển trạng thái Đang xử lý.', '/coach/sessions', NULL),
            (1,            'LOW_ENROLLMENT_ALERT', 'Nhắc kiểm tra sĩ số lớp',     'Lớp Bơi Ếch Cơ Bản K01 hiện chưa đạt sĩ số tối thiểu.', '/manager/courses', NULL);
    ELSE
        UPDATE notifications SET link = '/member/my-classes' WHERE link = '/member/classes';
        UPDATE notifications SET link = '/coach/sessions' WHERE link = '/coach/tickets';
        UPDATE notifications SET link = '/manager/courses' WHERE link = '/manager/classes';
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 11. Finished Class (Badminton K00) + Attendance, Results, Training Plans,
--     Progress Notes, Coach Messages, Class Reviews, AI Recommendation, Audit Logs
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_coach_minh   INT;
    v_coach_hoa    INT;
    v_member_an    INT;
    v_member_linh  INT;
    v_course_badm  INT;
    v_room_badm    INT;
    v_cls_swim     INT;
    v_cls_badm     INT;
    v_sess_badm_1  INT;
    v_sess_badm_2  INT;
    v_plan_class   INT;
    v_plan_member  INT;
    v_msg_id       INT;
BEGIN
    SELECT id INTO v_coach_minh  FROM users WHERE email = 'coach.minh@kinetra.local';
    SELECT id INTO v_coach_hoa   FROM users WHERE email = 'coach.hoa@kinetra.local';
    SELECT id INTO v_member_an   FROM users WHERE email = 'member.an@kinetra.local';
    SELECT id INTO v_member_linh FROM users WHERE email = 'member.linh@kinetra.local';
    SELECT id INTO v_course_badm FROM courses WHERE name = 'Cầu Lông Cơ Bản 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_room_badm   FROM rooms WHERE name = 'Khu Bóng bàn & Cầu lông D1';
    SELECT id INTO v_cls_swim    FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01' AND deleted_at IS NULL;

    -- Finished Badminton class for realistic attendance, results & reviews
    SELECT id INTO v_cls_badm FROM classes WHERE name = 'Cầu Lông Cơ Bản K00' AND deleted_at IS NULL;
    IF v_cls_badm IS NULL THEN
        INSERT INTO classes (
            course_id, name, coach_id, room_id, capacity, price,
            start_date, end_date, days_of_week, start_time, end_time,
            status, finished_at, created_by
        ) VALUES (
            v_course_badm, 'Cầu Lông Cơ Bản K00', v_coach_minh, v_room_badm, 12, 1350000,
            CURRENT_DATE - 20, CURRENT_DATE - 3, ARRAY[2::smallint, 4::smallint, 6::smallint],
            TIME '19:00', TIME '20:30', 'FINISHED', NOW() - INTERVAL '3 days', 1
        ) RETURNING id INTO v_cls_badm;

        INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
        VALUES (
            v_cls_badm, 1,
            (CURRENT_DATE - 10 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
            (CURRENT_DATE - 10 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh',
            v_room_badm, v_coach_minh, 'COMPLETED', NOW() - INTERVAL '9 days'
        ) RETURNING id INTO v_sess_badm_1;

        INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
        VALUES (
            v_cls_badm, 2,
            (CURRENT_DATE - 5 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
            (CURRENT_DATE - 5 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh',
            v_room_badm, v_coach_minh, 'COMPLETED', NOW() - INTERVAL '4 days'
        ) RETURNING id INTO v_sess_badm_2;

        INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
        VALUES
            (v_cls_badm, v_member_an,   'ENROLLED', NOW() - INTERVAL '22 days', 1),
            (v_cls_badm, v_member_linh, 'ENROLLED', NOW() - INTERVAL '22 days', 1);

        -- Attendances
        INSERT INTO attendances (session_id, member_id, status, recorded_by, recorded_at)
        VALUES
            (v_sess_badm_1, v_member_an,   'PRESENT', v_coach_minh, NOW() - INTERVAL '10 days'),
            (v_sess_badm_1, v_member_linh, 'LATE',    v_coach_minh, NOW() - INTERVAL '10 days'),
            (v_sess_badm_2, v_member_an,   'PRESENT', v_coach_minh, NOW() - INTERVAL '5 days'),
            (v_sess_badm_2, v_member_linh, 'PRESENT', v_coach_minh, NOW() - INTERVAL '5 days');

        -- Session Results (with jsonb metrics)
        INSERT INTO session_results (session_id, member_id, completion_level, note, metrics, recorded_by, recorded_at)
        VALUES
            (v_sess_badm_1, v_member_an, 4, 'Cầm vợt chuẩn, di chuyển tốt',
             '[{"name":"Phông cầu liên tục","value":"18","unit":"quả"},{"name":"Di chuyển 6 góc","value":"42","unit":"giây"}]'::jsonb,
             v_coach_minh, NOW() - INTERVAL '10 days'),
            (v_sess_badm_2, v_member_an, 5, 'Hoàn thành xuất sắc bài thi cuối khóa',
             '[{"name":"Phông cầu liên tục","value":"26","unit":"quả"},{"name":"Giao cầu đúng ô","value":"9/10","unit":"lần"}]'::jsonb,
             v_coach_minh, NOW() - INTERVAL '5 days');

        -- Anonymous Review for finished class
        INSERT INTO class_reviews (class_id, member_id, coach_id, class_rating, coach_rating, comment)
        VALUES (v_cls_badm, v_member_an, v_coach_minh, 5, 5, 'HLV chỉnh kỹ thuật cầm vợt và di chuyển rất kỹ, sân thoáng.');
    END IF;

    -- Training Plans + Versions (v1 & v2 for Swimming class + personal plan for An)
    IF v_cls_swim IS NOT NULL AND NOT EXISTS (SELECT 1 FROM training_plans WHERE class_id = v_cls_swim) THEN
        INSERT INTO training_plans (class_id, member_id, created_by)
        VALUES (v_cls_swim, NULL, v_coach_minh)
        RETURNING id INTO v_plan_class;

        INSERT INTO training_plan_versions (plan_id, version_no, title, content, effective_from, effective_to, created_by)
        VALUES
            (v_plan_class, 1, 'Giáo án Bơi Ếch Tuần 1-2',
             E'1. Khởi động trên cạn 10 phút\n2. Thở bóng dưới nước 15 phút\n3. Đập chân ếch bám thành 20 phút',
             CURRENT_DATE, CURRENT_DATE + 14, v_coach_minh),
            (v_plan_class, 2, 'Giáo án Bơi Ếch Tuần 1-2 (Cập nhật)',
             E'1. Khởi động trên cạn 10 phút\n2. Thở bóng + nổi sấp 15 phút\n3. Đập chân ếch với ván 4x25m\n4. Giãn cơ 8 phút',
             CURRENT_DATE, CURRENT_DATE + 14, v_coach_minh);

        INSERT INTO training_plans (class_id, member_id, created_by)
        VALUES (v_cls_swim, v_member_an, v_coach_minh)
        RETURNING id INTO v_plan_member;

        INSERT INTO training_plan_versions (plan_id, version_no, title, content, effective_from, effective_to, created_by)
        VALUES
            (v_plan_member, 1, 'Bài bổ trợ thở cho Nguyễn Văn An',
             'Tập nhịp thở 3 giây hít vào - 5 giây thở ra dưới nước, lặp 3 hiệp x 10 lần.',
             CURRENT_DATE, CURRENT_DATE + 14, v_coach_minh);
    END IF;

    -- Self-heal literal "\n" sequences in existing dev DB training_plan_versions rows.
    UPDATE training_plan_versions
    SET content = REPLACE(content, '\n', CHR(10))
    WHERE content LIKE '%\n%';

    -- Self-heal male PAR-Q+ Q8 (pregnancy) to null per FR-1.24.
    UPDATE member_profiles
    SET health_answers = jsonb_set(health_answers, '{7}', 'null'::jsonb)
    WHERE gender <> 'FEMALE'
      AND jsonb_typeof(health_answers) = 'array'
      AND jsonb_array_length(health_answers) > 7
      AND health_answers->7 <> 'null'::jsonb;

    -- Progress Notes
    IF v_cls_swim IS NOT NULL AND NOT EXISTS (SELECT 1 FROM progress_notes WHERE class_id = v_cls_swim) THEN
        INSERT INTO progress_notes (class_id, member_id, coach_id, content)
        VALUES
            (v_cls_swim, v_member_an, v_coach_minh, 'Học viên giữ nhịp thở ổn định, đã nổi thả lỏng được 15 giây.');
    END IF;

    -- Coach Messages + Recipients (unread by An so mark-read can be tested right away)
    IF v_cls_swim IS NOT NULL AND NOT EXISTS (SELECT 1 FROM coach_messages WHERE class_id = v_cls_swim) THEN
        INSERT INTO coach_messages (class_id, coach_id, is_class_wide, title, content, is_homework, due_date, send_email)
        VALUES (
            v_cls_swim, v_coach_minh, TRUE,
            'Bài tập bổ trợ thở & cổ chân tại nhà',
            'Trước buổi học tới, cả lớp tập giãn cổ chân 5 phút và tập nhịp thở đều mỗi tối nhé.',
            TRUE, CURRENT_DATE + 3, FALSE
        ) RETURNING id INTO v_msg_id;

        INSERT INTO coach_message_recipients (message_id, member_id, seen_at)
        VALUES (v_msg_id, v_member_an, NULL);
    END IF;

    -- Sample AI Recommendation (DONE)
    IF v_cls_swim IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ai_recommendations WHERE class_id = v_cls_swim) THEN
        INSERT INTO ai_recommendations (
            coach_id, class_id, member_id, request_note, context_snapshot, status, result, counts_toward_limit, completed_at
        ) VALUES (
            v_coach_minh, v_cls_swim, NULL,
            'Tập trung bài thở và chân ếch cho người mới',
            '{"sport":"Bơi lội","level":"BASIC","standardSessions":12,"scope":"CLASS"}'::jsonb,
            'DONE',
            '[{"name":"Khởi động khớp vai và làm quen nước (Warm-up)","setsReps":"10 phút","difficulty":"Dễ","notes":"Xoay khớp vai trên cạn và tập thở bóng ở mực nước nông.","sourceReference":"Special Olympics Swimming Coaching Guide 2020 - Water Orientation"},{"name":"Đập chân ếch với ván (Breaststroke Kick Drill)","setsReps":"4 hiệp x 25m","difficulty":"Trung bình","notes":"Gập cổ chân vuông góc, khép chân dứt khoát và lướt 2 giây.","sourceReference":"Special Olympics Swimming Coaching Guide 2020 - Breaststroke"}]'::jsonb,
            TRUE, NOW() - INTERVAL '1 hour'
        );
    END IF;

    -- Sample Audit Logs (append-only table)
    IF NOT EXISTS (SELECT 1 FROM audit_logs WHERE action = 'CLASS_OPEN') THEN
        INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, entity_code, old_values, new_values, reason)
        VALUES
            (1, 'CLASS_OPEN', 'CLASS', v_cls_swim::text, 'Bơi Ếch Cơ Bản K01',
             '{"status":"DRAFT"}'::jsonb, '{"status":"OPEN"}'::jsonb, 'Mở đăng ký lớp khóa mới'),
            (1, 'MEMBERSHIP_ADJUST_DAYS', 'MEMBERSHIP', '1', 'HV00001',
             '{"addedDays":0}'::jsonb, '{"addedDays":5}'::jsonb, 'Cộng bù ngày bảo trì hồ bơi định kỳ');
    END IF;
END $$;

COMMIT;
