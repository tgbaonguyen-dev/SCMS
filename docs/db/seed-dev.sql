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
-- 1. Demo Users (Coach, Receptionist, 2 Members)
-- Note: password_hash uses a placeholder string for dev header auth (X-Dev-User-Id).
-- -----------------------------------------------------------------------------
INSERT INTO users (email, password_hash, full_name, role_id, status, phone)
VALUES
    ('coach.minh@kinetra.local', 'DEV_PLACEHOLDER_HASH', 'Trần Quang Minh', 2, 'ACTIVE', '0901000002'),
    ('coach.hoa@kinetra.local',  'DEV_PLACEHOLDER_HASH', 'Nguyễn Thị Hoa',  2, 'ACTIVE', '0901000005'),
    ('reception.lan@kinetra.local', 'DEV_PLACEHOLDER_HASH', 'Lê Thị Lan',   4, 'ACTIVE', '0901000004'),
    ('member.an@kinetra.local',  'DEV_PLACEHOLDER_HASH', 'Nguyễn Văn An',   3, 'ACTIVE', '0901000003'),
    ('member.linh@kinetra.local','DEV_PLACEHOLDER_HASH', 'Phạm Thùy Linh',  3, 'ACTIVE', '0901000006')
ON CONFLICT DO NOTHING;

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
       '[false,false,false,false,false,false,false,false,false]'::jsonb, FALSE, NOW(),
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

COMMIT;
