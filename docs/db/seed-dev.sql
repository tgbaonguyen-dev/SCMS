-- =============================================================================
-- SCMS (Kinetra) – Realistic Development & Demo Seed Data (PostgreSQL 17)
-- Target schema: docs/db/v1.5-2026-12-09/schema.sql (42 tables, 7 modules)
--
-- Usage (clean reset + seed):
--   docker exec -i scms-postgres psql -U scms -d scms -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
--   docker exec -i scms-postgres psql -U scms -d scms < docs/db/v1.5-2026-12-09/schema.sql
--   docker exec -i scms-postgres psql -U scms -d scms < docs/db/seed-dev.sql
--
-- Safe to re-run (idempotent): checks existing natural keys before inserting.
-- All seeded accounts share the development password:
--   Kinetra@2026
-- (ASP.NET Core Identity V3 PBKDF2-SHA512 hash, must_change_password = FALSE)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Core Users (1 Manager, 4 Coaches, 2 Receptionists, 8 Members)
--    Preserves all 6 core E2E accounts (manager, coach.minh, coach.hoa,
--    reception.lan, member.an [HV00001], member.linh [HV00002]).
-- -----------------------------------------------------------------------------
UPDATE users
SET full_name            = 'Nguyễn Hoàng Nam',
    phone                = '0901000001',
    password_hash        = 'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==',
    must_change_password = FALSE,
    status               = 'ACTIVE',
    updated_at           = NOW()
WHERE LOWER(BTRIM(email)) = 'manager@kinetra.local';

INSERT INTO users (email, password_hash, full_name, phone, role_id, status, must_change_password, created_by)
SELECT v.email,
       'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==',
       v.full_name,
       v.phone,
       v.role_id,
       'ACTIVE',
       FALSE,
       1
FROM (VALUES
    -- Coaches (role_id = 2)
    ('coach.minh@kinetra.local',    'Trần Quang Minh',  '0901000002', 2),
    ('coach.hoa@kinetra.local',     'Nguyễn Thị Hoa',   '0901000003', 2),
    ('coach.nam@kinetra.local',     'Võ Thành Nam',     '0901000007', 2),
    ('coach.thao@kinetra.local',    'Đỗ Phương Thảo',   '0901000008', 2),
    -- Receptionists (role_id = 4)
    ('reception.lan@kinetra.local', 'Lê Thị Lan',       '0901000004', 4),
    ('reception.huy@kinetra.local', 'Đặng Quang Huy',   '0901000009', 4),
    -- Members (role_id = 3)
    ('member.an@kinetra.local',     'Nguyễn Văn An',    '0901000005', 3),
    ('member.linh@kinetra.local',   'Phạm Thùy Linh',   '0901000006', 3),
    ('member.khoa@kinetra.local',   'Trần Đăng Khoa',   '0901000010', 3),
    ('member.tuan@kinetra.local',   'Lê Minh Tuấn',     '0901000011', 3),
    ('member.mai@kinetra.local',    'Hoàng Ngọc Mai',   '0901000012', 3),
    ('member.hung@kinetra.local',   'Bùi Quốc Hùng',    '0901000013', 3),
    ('member.vy@kinetra.local',     'Nguyễn Khánh Vy',  '0901000014', 3),
    ('member.duc@kinetra.local',    'Phan Trung Đức',   '0901000015', 3)
) AS v(email, full_name, phone, role_id)
WHERE NOT EXISTS (
    SELECT 1 FROM users u WHERE LOWER(BTRIM(u.email)) = LOWER(BTRIM(v.email))
);

-- -----------------------------------------------------------------------------
-- 1.1 Coach Profiles
-- -----------------------------------------------------------------------------
INSERT INTO coach_profiles (user_id, bio, years_experience, specialties, certifications)
SELECT u.id, v.bio, v.years_experience, v.specialties, v.certifications
FROM (VALUES
    ('coach.minh@kinetra.local',
     'Cựu vận động viên bơi lội tuyến thành phố, hơn 7 năm trực tiếp đứng lớp bơi cơ bản và cầu lông phong trào cho người đi làm và học sinh.',
     7,
     'Bơi ếch, Bơi sải, Cầu lông kỹ thuật nền tảng',
     ARRAY['Chứng chỉ HLV Bơi lội Cấp 2 - Liên đoàn Thể thao Dưới nước VN', 'Chứng chỉ Cứu hộ Hồ bơi & Sơ cấp cứu Chữ thập đỏ', 'Chứng chỉ HLV Cầu lông BWF Level 1']),
    ('coach.hoa@kinetra.local',
     'Chuyên đào tạo Yoga căn bản, phục hồi cột sống và giãn cơ cho nhân viên văn phòng. Phương pháp chú trọng hơi thở và chỉnh biên độ an toàn.',
     6,
     'Hatha Yoga, Vinyasa, Yoga Phục hồi cột sống',
     ARRAY['Yoga Alliance RYT-500', 'Chứng chỉ Yoga Trị liệu & Phục hồi chức năng', 'Chứng chỉ Sơ cấp cứu cơ bản']),
    ('coach.nam@kinetra.local',
     'Huấn luyện viên thể lực và bóng rổ với 8 năm kinh nghiệm xây dựng nền tảng sức mạnh (Squat, Deadlift, Bench Press) và phát triển thể chất thanh thiếu niên.',
     8,
     'Sức mạnh nền tảng, Hypertrophy, Bóng rổ, Bóng chuyền',
     ARRAY['NASM Certified Personal Trainer (CPT)', 'Chứng chỉ HLV Bóng rổ Cấp Quốc gia', 'Chứng chỉ Dinh dưỡng Thể thao cơ bản']),
    ('coach.thao@kinetra.local',
     'Huấn luyện viên Tennis và Bóng bàn chuyên hướng dẫn người mới bắt đầu nắm vững kỹ thuật cầm vợt, bộ chân và phản xạ thi đấu giao hữu.',
     5,
     'Tennis cơ bản & trung cấp, Bóng bàn kỹ thuật',
     ARRAY['ITF Coaching Beginner and Intermediate Players (Level 1)', 'Chứng chỉ HLV Bóng bàn Quốc gia Cấp 2'])
) AS v(email, bio, years_experience, specialties, certifications)
JOIN users u ON LOWER(BTRIM(u.email)) = LOWER(BTRIM(v.email))
ON CONFLICT (user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 1.2 Member Profiles (covering adult, minor <16, PAR-Q+ flagged, AI consent)
--     Note: health_answers is a 9-element JSON boolean/null array (PAR-Q+ Q1..Q9;
--     Q8 index 7 MUST be null for non-FEMALE members per FR-1.24).
-- -----------------------------------------------------------------------------
INSERT INTO member_profiles (
    user_id, member_code, date_of_birth, gender, training_goal, injury_note,
    health_answers, has_health_flag, health_note, health_declared_at,
    emergency_contact_name, emergency_contact_phone, ai_consent, ai_consent_at
)
SELECT u.id, v.code, v.dob, v.gender, v.goal, v.injury,
       v.health_answers::jsonb, v.has_flag, v.health_note, NOW() - INTERVAL '25 days',
       v.em_name, v.em_phone, v.ai_consent, CASE WHEN v.ai_consent THEN NOW() - INTERVAL '25 days' ELSE NULL END
FROM (VALUES
    ('member.an@kinetra.local',   'HV00001', DATE '1998-05-14', 'MALE',
     'Giảm mỡ bụng dưới 16%, hoàn thiện kỹ thuật bơi ếch 50m liên tục và cải thiện sức bền tim mạch.',
     NULL,
     '[false,false,false,false,false,false,false,null,false]', FALSE, NULL,
     'Nguyễn Văn Bình', '0909111222', TRUE),
    ('member.linh@kinetra.local', 'HV00002', DATE '2001-09-22', 'FEMALE',
     'Cải thiện độ linh hoạt khớp vai, giảm đau mỏi cổ vai gáy do ngồi máy tính và duy trì vóc dáng.',
     NULL,
     '[false,false,false,false,false,false,false,false,false]', FALSE, NULL,
     'Phạm Minh Châu', '0909333444', TRUE),
    ('member.khoa@kinetra.local', 'HV00003', DATE '2012-03-18', 'MALE',
     'Phát triển chiều cao, rèn kỹ năng bơi lội an toàn và kỹ thuật bóng rổ cơ bản.',
     NULL,
     '[false,false,false,false,false,false,false,null,false]', FALSE, NULL,
     'Trần Văn Hùng (Phụ huynh)', '0918234567', TRUE),
    ('member.tuan@kinetra.local', 'HV00004', DATE '1992-07-11', 'MALE',
     'Tăng sức mạnh cơ đùi trước để bảo vệ khớp gối, giảm 4kg trong 3 tháng an toàn.',
     'Tiền sử giãn dây chằng chéo trước gối phải (2024), tránh bật nhảy cao và squat sâu quá 90 độ.',
     '[false,false,false,false,true,false,false,null,false]', TRUE,
     'Đã khám bác sĩ chuyên khoa chấn thương chỉnh hình; được phép tập bơi, bóng bàn và gym tải nhẹ.',
     'Lê Thị Thu Hà', '0912456789', TRUE),
    ('member.mai@kinetra.local',  'HV00005', DATE '2004-11-05', 'FEMALE',
     'Tăng thể lực nền, học đánh Tennis cơ bản và duy trì lịch tập 4 buổi/tuần.',
     NULL,
     '[false,false,false,false,false,false,false,false,false]', FALSE, NULL,
     'Hoàng Quốc Bảo', '0987654321', TRUE),
    ('member.hung@kinetra.local', 'HV00006', DATE '1996-01-27', 'MALE',
     'Nâng trình độ đánh đôi cầu lông và làm quen Tennis giao hữu cuối tuần.',
     NULL,
     '[false,false,false,false,false,false,false,null,false]', FALSE, NULL,
     'Bùi Thị Nga', '0938112233', FALSE),
    ('member.vy@kinetra.local',   'HV00007', DATE '1999-08-19', 'FEMALE',
     'Săn chắc nhóm cơ thân dưới, cải thiện tư thế lưng thẳng và thư giãn sau giờ làm.',
     NULL,
     '[false,false,false,false,false,false,false,false,false]', FALSE, NULL,
     'Nguyễn Quốc Khánh', '0977223344', TRUE),
    ('member.duc@kinetra.local',  'HV00008', DATE '1994-12-03', 'MALE',
     'Tăng cơ nạc, cải thiện sức bật bóng rổ và bơi sải không hụt hơi.',
     NULL,
     '[false,false,false,false,false,false,false,null,false]', FALSE, NULL,
     'Phan Thị Mỹ Hạnh', '0966554433', TRUE)
) AS v(email, code, dob, gender, goal, injury, health_answers, has_flag, health_note, em_name, em_phone, ai_consent)
JOIN users u ON LOWER(BTRIM(u.email)) = LOWER(BTRIM(v.email))
ON CONFLICT (user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Sports (8 core sports)
-- -----------------------------------------------------------------------------
INSERT INTO sports (name, description, status)
SELECT v.name, v.description, 'ACTIVE'
FROM (VALUES
    ('Yoga',           'Rèn luyện độ dẻo dai, hơi thở, cân bằng thân-tâm và phục hồi cơ khớp.'),
    ('Bơi lội',        'Kỹ thuật bơi ếch, bơi sải và thể lực dưới nước trong hồ bơi 25m bốn làn.'),
    ('Bóng rổ',        'Kỹ thuật cá nhân, di chuyển không bóng, ném rổ và phối hợp chiến thuật đồng đội.'),
    ('Bóng chuyền',    'Đệm bóng, chuyền hai, phát bóng, đập bóng và phối hợp đội hình 6 người.'),
    ('Bóng bàn',       'Phản xạ nhanh, kỹ thuật giật thuận tay/trái tay và chiến thuật giao bóng xoáy.'),
    ('Tennis',         'Kỹ thuật Forehand, Backhand, Volley, giao bóng và di chuyển trên sân cứng Acrylic.'),
    ('Gym & Thể hình', 'Phát triển sức mạnh nền tảng, khối lượng cơ bắp và kiểm soát tỷ lệ mỡ cơ thể.'),
    ('Cầu lông',       'Di chuyển 6 góc sân, phông cầu, bỏ nhỏ, đập cầu và phối hợp đánh đôi.')
) AS v(name, description)
WHERE NOT EXISTS (
    SELECT 1 FROM sports s WHERE LOWER(BTRIM(s.name)) = LOWER(BTRIM(v.name)) AND s.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 3. Equipment (10 realistic items)
-- -----------------------------------------------------------------------------
INSERT INTO equipment (name, group_name, unit)
SELECT v.name, v.group_name, v.unit
FROM (VALUES
    ('Thảm tập Yoga TPE 6mm',         'Dụng cụ Yoga',     'Tấm'),
    ('Gạch hỗ trợ Yoga EVA',          'Dụng cụ Yoga',     'Cặp'),
    ('Phao lưng & ván tập bơi',       'Dụng cụ Bơi lội',  'Bộ'),
    ('Bóng rổ da chuẩn số 7',         'Bóng thi đấu',     'Quả'),
    ('Bóng chuyền da tiêu chuẩn',     'Bóng thi đấu',     'Quả'),
    ('Vợt & ống cầu lông tiêu chuẩn', 'Dụng cụ Cầu lông', 'Bộ'),
    ('Bàn & lưới bóng bàn thi đấu',   'Dụng cụ Bóng bàn', 'Bộ'),
    ('Vợt Tennis & giỏ bóng tập',     'Dụng cụ Tennis',   'Bộ'),
    ('Thanh đòn Olympic & bánh tạ',   'Thiết bị Gym',     'Bộ'),
    ('Tạ đơn lục giác cao su 2-30kg', 'Thiết bị Gym',     'Cặp')
) AS v(name, group_name, unit)
WHERE NOT EXISTS (
    SELECT 1 FROM equipment e WHERE LOWER(BTRIM(e.name)) = LOWER(BTRIM(v.name)) AND e.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 4. Rooms + Room-Sports + Room-Equipment
-- -----------------------------------------------------------------------------
INSERT INTO rooms (name, room_type, capacity, area_m2, location, description, status)
SELECT v.name, v.room_type, v.capacity, v.area_m2, v.location, v.description, 'ACTIVE'
FROM (VALUES
    ('Studio Yoga A1',             'Phòng Studio',   20,  85.00, 'Tầng 2 - Khu A',    'Sàn gỗ chống trượt, ánh sáng tự nhiên, gương toàn thân và điều hòa êm.'),
    ('Hồ bơi Trong nhà B1',        'Hồ bơi 25m',     25, 312.50, 'Tầng 1 - Khu B',    'Hồ bơi 4 làn tiêu chuẩn 25m, lọc nước tuần hoàn và nhiệt độ ổn định quanh năm.'),
    ('Sân Đa năng C1',             'Sân trong nhà',  30, 420.00, 'Tầng 1 - Khu C',    'Sân sàn gỗ đạt chuẩn thi đấu bóng rổ và bóng chuyền, trần cao 9m.'),
    ('Khu Bóng bàn & Cầu lông D1', 'Sân trong nhà',  24, 280.00, 'Tầng 2 - Khu D',    'Gồm 4 sân cầu lông thảm PVC chống trơn và 4 bàn bóng bàn tiêu chuẩn.'),
    ('Sân Tennis Ngoài trời E1',   'Sân ngoài trời', 16, 650.00, 'Khu E - Sân ngoài', 'Mặt sân cứng phủ Acrylic 5 lớp, hệ thống đèn LED chống chói buổi tối.'),
    ('Phòng Gym & Sức mạnh G1',    'Phòng Gym',      25, 220.00, 'Tầng 2 - Khu G',    'Trang bị 4 khung Squat Rack, ghế đẩy ngực, máy kéo cáp và khu tạ rời.')
) AS v(name, room_type, capacity, area_m2, location, description)
WHERE NOT EXISTS (
    SELECT 1 FROM rooms r WHERE LOWER(BTRIM(r.name)) = LOWER(BTRIM(v.name))
);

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

INSERT INTO room_equipment (room_id, equipment_id, total_qty, broken_qty)
SELECT r.id, e.id, m.total_qty, m.broken_qty
FROM (VALUES
    ('Studio Yoga A1',             'Thảm tập Yoga TPE 6mm',         25, 0),
    ('Studio Yoga A1',             'Gạch hỗ trợ Yoga EVA',          20, 0),
    ('Hồ bơi Trong nhà B1',        'Phao lưng & ván tập bơi',       30, 2),
    ('Sân Đa năng C1',             'Bóng rổ da chuẩn số 7',         15, 0),
    ('Sân Đa năng C1',             'Bóng chuyền da tiêu chuẩn',     15, 0),
    ('Khu Bóng bàn & Cầu lông D1', 'Vợt & ống cầu lông tiêu chuẩn', 20, 1),
    ('Khu Bóng bàn & Cầu lông D1', 'Bàn & lưới bóng bàn thi đấu',    4, 0),
    ('Sân Tennis Ngoài trời E1',   'Vợt Tennis & giỏ bóng tập',     12, 0),
    ('Phòng Gym & Sức mạnh G1',    'Thanh đòn Olympic & bánh tạ',   12, 0),
    ('Phòng Gym & Sức mạnh G1',    'Tạ đơn lục giác cao su 2-30kg', 16, 0)
) AS m(room_name, eq_name, total_qty, broken_qty)
JOIN rooms r ON LOWER(BTRIM(r.name)) = LOWER(BTRIM(m.room_name))
JOIN equipment e ON LOWER(BTRIM(e.name)) = LOWER(BTRIM(m.eq_name)) AND e.deleted_at IS NULL
ON CONFLICT (room_id, equipment_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. Courses (10 realistic courses across all 8 sports)
-- -----------------------------------------------------------------------------
INSERT INTO courses (sport_id, name, level, standard_sessions, min_capacity, learning_outcome, syllabus, suggested_price, status)
SELECT s.id, v.course_name, v.level, v.sessions, v.min_cap, v.outcome, v.syllabus, v.price, 'ACTIVE'
FROM (VALUES
    ('Yoga', 'Yoga Căn Bản 12 Buổi', 'BASIC', 12, 5,
     'Thực hiện chuẩn chuỗi khởi động khớp, 15 tư thế đứng/ngồi cơ bản và hít thở Pranayama an toàn.',
     'Buổi 1-3: Làm nóng khớp & hơi thở bụng; Buổi 4-8: Chuỗi chào mặt trời & tư thế đứng thăng bằng; Buổi 9-12: Tư thế ngồi, giãn sâu và bài tập 45 phút hoàn chỉnh.',
     1200000),
    ('Yoga', 'Yoga Thư Giãn & Hồi Phục 8 Buổi', 'BASIC', 8, 4,
     'Giải tỏa căng cứng vùng cổ vai gáy, lưng dưới và nắm kỹ thuật thả lỏng cơ bắp sau ngày làm việc.',
     'Buổi 1-2: Giải phóng khớp vai & cổ; Buổi 3-5: Mở hông & giảm áp lực thắt lưng; Buổi 6-8: Chuỗi Restorative Yoga & thở luân phiên.',
     950000),
    ('Bơi lội', 'Bơi Ếch Cơ Bản 12 Buổi', 'BASIC', 12, 4,
     'Tự tin thở dưới nước, nổi thả lỏng và bơi ếch liên tục tối thiểu 25m đúng nhịp tay-chân-thở.',
     'Buổi 1-3: Làm quen nước, thở bong bóng, nổi sấp/ngửa; Buổi 4-7: Kỹ thuật đạp chân ếch với ván; Buổi 8-12: Quạt tay trái tim và phối hợp lướt nước liên tục.',
     1800000),
    ('Bóng rổ', 'Bóng Rổ Nền Tảng 12 Buổi', 'BASIC', 12, 6,
     'Nắm vững tư thế phòng thủ, nhồi bóng 2 tay, chuyền ngực chính xác và lên rổ cơ bản.',
     'Buổi 1-4: Bộ chân phòng thủ & kiểm soát bóng; Buổi 5-8: Chuyền bắt & ném bảng tầm gần; Buổi 9-12: Lên rổ 2 bước & đấu tập nửa sân 3v3.',
     1500000),
    ('Bóng chuyền', 'Bóng Chuyền Cơ Bản 12 Buổi', 'BASIC', 12, 6,
     'Đệm bóng ổn định, chuyền bóng cao tay, phát bóng thấp tay qua lưới và hiểu xoay vòng đội hình.',
     'Buổi 1-4: Tư thế chuẩn bị & đệm bóng bước 1; Buổi 5-8: Chuyền cao tay & phát bóng; Buổi 9-12: Phối hợp 3 chạm & thi đấu tập.',
     1400000),
    ('Bóng bàn', 'Bóng Bàn Nhập Môn 12 Buổi', 'BASIC', 12, 4,
     'Cầm vợt chuẩn, đôi công thuận tay/trái tay liên tục 15 chạm và giao bóng đúng luật.',
     'Buổi 1-3: Cầm vợt, cảm giác bóng & bộ chân; Buổi 4-8: Đôi công thuận tay & trái tay; Buổi 9-12: Giao bóng xoáy xuống & thi đấu tính điểm.',
     1300000),
    ('Tennis', 'Tennis Cơ Bản 12 Buổi', 'BASIC', 12, 4,
     'Thực hiện đúng kỹ thuật Forehand, Backhand, giao bóng cơ bản và đánh rally ổn định cuối sân.',
     'Buổi 1-4: Cách cầm vợt Eastern & Forehand; Buổi 5-8: Backhand 2 tay & bước tách (Split step); Buổi 9-12: Volley trên lưới, giao bóng và tính điểm set đấu.',
     2200000),
    ('Gym & Thể hình', 'Sức Mạnh Nền Tảng 12 Buổi', 'BASIC', 12, 4,
     'Thực hiện chuẩn form Squat, Bench Press, Deadlift, biết tự khởi động và chọn mức tạ an toàn.',
     'Buổi 1-4: Khởi động khớp, siết Core & Bodyweight Squat; Buổi 5-8: Kỹ thuật thanh đòn Squat & Bench Press; Buổi 9-12: Romanian Deadlift & tự lập lịch tập 3 buổi/tuần.',
     1600000),
    ('Cầu lông', 'Cầu Lông Cơ Bản 12 Buổi', 'BASIC', 12, 4,
     'Cầm vợt đúng kỹ thuật, giao cầu thấp/cao tay, di chuyển 6 góc sân và phông cầu sâu cuối sân.',
     'Buổi 1-4: Cầm vợt, tâng cầu & di chuyển cơ bản; Buổi 5-8: Phông cầu & giao cầu chuẩn; Buổi 9-12: Bỏ nhỏ, đập cầu cơ bản & đánh đôi.',
     1350000),
    ('Cầu lông', 'Cầu Lông Nâng Cao 12 Buổi', 'INTERMEDIATE', 12, 4,
     'Làm chủ kỹ thuật chém cầu, đập cầu nhảy nhẹ, phòng thủ phản tạt và xoay đội hình đánh đôi.',
     'Buổi 1-4: Bộ chân tốc độ & phòng thủ đập cầu; Buổi 5-8: Tấn công cuối sân & gài lưới; Buổi 9-12: Chiến thuật đánh đôi công-thủ và đấu giải nội bộ.',
     1650000)
) AS v(sport_name, course_name, level, sessions, min_cap, outcome, syllabus, price)
JOIN sports s ON LOWER(BTRIM(s.name)) = LOWER(BTRIM(v.sport_name)) AND s.deleted_at IS NULL
WHERE NOT EXISTS (
    SELECT 1 FROM courses c WHERE LOWER(BTRIM(c.name)) = LOWER(BTRIM(v.course_name)) AND c.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 6. Membership Plans (3 standard tiers)
-- -----------------------------------------------------------------------------
INSERT INTO membership_plans (name, price, duration_days, description, is_on_sale)
SELECT v.name, v.price, v.days, v.description, TRUE
FROM (VALUES
    ('Gói Hội Viên 1 Tháng', 500000,  30,  'Sử dụng khu vực tập tự do, tủ đồ cá nhân và phòng tắm trong 30 ngày.'),
    ('Gói Hội Viên 3 Tháng', 1350000, 90,  'Tiết kiệm 10%, tập tự do liên tục 90 ngày kèm đo chỉ số cơ thể định kỳ.'),
    ('Gói Hội Viên 6 Tháng', 2400000, 180, 'Tiết kiệm 20%, tối ưu cho hội viên tập luyện dài hạn trong 180 ngày.')
) AS v(name, price, days, description)
WHERE NOT EXISTS (
    SELECT 1 FROM membership_plans mp WHERE LOWER(BTRIM(mp.name)) = LOWER(BTRIM(v.name)) AND mp.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 7. Room Closures & Holiday Closures
-- -----------------------------------------------------------------------------
INSERT INTO room_closures (room_id, starts_at, ends_at, closure_type, note, status, created_by)
SELECT r.id,
       (CURRENT_DATE + 18 + TIME '13:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (CURRENT_DATE + 18 + TIME '16:30') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       'MAINTENANCE',
       'Bảo trì định kỳ hệ thống lọc tuần hoàn và kiểm tra chất lượng nước hồ bơi',
       'ACTIVE',
       1
FROM rooms r
WHERE r.name = 'Hồ bơi Trong nhà B1'
  AND NOT EXISTS (
      SELECT 1 FROM room_closures rc WHERE rc.room_id = r.id AND rc.note LIKE 'Bảo trì định kỳ hệ thống lọc%'
  );

INSERT INTO holiday_closures (name, start_date, end_date, created_by)
SELECT v.name, v.start_date, v.end_date, 1
FROM (VALUES
    ('Tết Dương lịch 2027',     DATE '2027-01-01', DATE '2027-01-02'),
    ('Nghỉ lễ 30/4 - 1/5/2027', DATE '2027-04-30', DATE '2027-05-01')
) AS v(name, start_date, end_date)
WHERE NOT EXISTS (
    SELECT 1 FROM holiday_closures hc WHERE hc.name = v.name AND hc.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 8. Operational Dataset (Classes, Sessions, Enrollments, Memberships, Orders,
--    Payments, Invoices, Attendances, Results, Training Plans, Body Metrics,
--    Reviews, Support Tickets, Notifications, Check-ins, AI Recommendations,
--    Audit Logs)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    -- Current ISO Monday (Guarantees days_of_week matches exact calendar dates!)
    v_mon DATE := date_trunc('week', CURRENT_DATE)::date;

    -- Staff IDs
    v_mgr        INT;
    v_coach_minh INT;
    v_coach_hoa  INT;
    v_coach_nam  INT;
    v_coach_thao INT;
    v_rec_lan    INT;
    v_rec_huy    INT;

    -- Member IDs
    v_m_an   INT;
    v_m_linh INT;
    v_m_khoa INT;
    v_m_tuan INT;
    v_m_mai  INT;
    v_m_hung INT;
    v_m_vy   INT;
    v_m_duc  INT;

    -- Room IDs
    v_r_yoga   INT;
    v_r_swim   INT;
    v_r_multi  INT;
    v_r_badm   INT;
    v_r_tennis INT;
    v_r_gym    INT;

    -- Equipment IDs
    v_eq_float INT;
    v_eq_badm  INT;

    -- Course IDs
    v_c_yoga_b   INT;
    v_c_yoga_r   INT;
    v_c_swim_b   INT;
    v_c_bask_b   INT;
    v_c_voll_b   INT;
    v_c_tt_b     INT;
    v_c_tennis_b INT;
    v_c_gym_b    INT;
    v_c_badm_b   INT;
    v_c_badm_i   INT;

    -- Membership Plan IDs
    v_plan_1m INT;
    v_plan_3m INT;
    v_plan_6m INT;

    -- Class IDs
    v_cls_badm_fin INT;
    v_cls_yoga_fin INT;
    v_cls_swim     INT;
    v_cls_yoga     INT;
    v_cls_gym      INT;
    v_cls_bask     INT;
    v_cls_tennis   INT;
    v_cls_badm_adv INT;
    v_cls_tt       INT;
    v_cls_voll     INT;

    -- Session IDs for attendance/results
    v_s_badm_5  INT;
    v_s_badm_6  INT;
    v_s_swim_1  INT;
    v_s_swim_2  INT;
    v_s_swim_3  INT;
    v_s_yoga_1  INT;
    v_s_yoga_2  INT;
    v_s_gym_1   INT;
    v_s_gym_2   INT;

    -- Membership / Enrollment / Order / Payment IDs
    v_mem_id  INT;
    v_enr_id  INT;
    v_ord_id  INT;
    v_pay_id  INT;
    v_plan_id INT;
    v_tkt_id  INT;
    v_msg_id  INT;
BEGIN
    -- Look up users
    SELECT id INTO v_mgr        FROM users WHERE email = 'manager@kinetra.local';
    SELECT id INTO v_coach_minh FROM users WHERE email = 'coach.minh@kinetra.local';
    SELECT id INTO v_coach_hoa  FROM users WHERE email = 'coach.hoa@kinetra.local';
    SELECT id INTO v_coach_nam  FROM users WHERE email = 'coach.nam@kinetra.local';
    SELECT id INTO v_coach_thao FROM users WHERE email = 'coach.thao@kinetra.local';
    SELECT id INTO v_rec_lan    FROM users WHERE email = 'reception.lan@kinetra.local';
    SELECT id INTO v_rec_huy    FROM users WHERE email = 'reception.huy@kinetra.local';

    SELECT id INTO v_m_an   FROM users WHERE email = 'member.an@kinetra.local';
    SELECT id INTO v_m_linh FROM users WHERE email = 'member.linh@kinetra.local';
    SELECT id INTO v_m_khoa FROM users WHERE email = 'member.khoa@kinetra.local';
    SELECT id INTO v_m_tuan FROM users WHERE email = 'member.tuan@kinetra.local';
    SELECT id INTO v_m_mai  FROM users WHERE email = 'member.mai@kinetra.local';
    SELECT id INTO v_m_hung FROM users WHERE email = 'member.hung@kinetra.local';
    SELECT id INTO v_m_vy   FROM users WHERE email = 'member.vy@kinetra.local';
    SELECT id INTO v_m_duc  FROM users WHERE email = 'member.duc@kinetra.local';

    -- Look up rooms & equipment
    SELECT id INTO v_r_yoga   FROM rooms WHERE name = 'Studio Yoga A1';
    SELECT id INTO v_r_swim   FROM rooms WHERE name = 'Hồ bơi Trong nhà B1';
    SELECT id INTO v_r_multi  FROM rooms WHERE name = 'Sân Đa năng C1';
    SELECT id INTO v_r_badm   FROM rooms WHERE name = 'Khu Bóng bàn & Cầu lông D1';
    SELECT id INTO v_r_tennis FROM rooms WHERE name = 'Sân Tennis Ngoài trời E1';
    SELECT id INTO v_r_gym    FROM rooms WHERE name = 'Phòng Gym & Sức mạnh G1';

    SELECT id INTO v_eq_float FROM equipment WHERE name = 'Phao lưng & ván tập bơi' AND deleted_at IS NULL;
    SELECT id INTO v_eq_badm  FROM equipment WHERE name = 'Vợt & ống cầu lông tiêu chuẩn' AND deleted_at IS NULL;

    -- Look up courses
    SELECT id INTO v_c_yoga_b   FROM courses WHERE name = 'Yoga Căn Bản 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_c_yoga_r   FROM courses WHERE name = 'Yoga Thư Giãn & Hồi Phục 8 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_c_swim_b   FROM courses WHERE name = 'Bơi Ếch Cơ Bản 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_c_bask_b   FROM courses WHERE name = 'Bóng Rổ Nền Tảng 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_c_voll_b   FROM courses WHERE name = 'Bóng Chuyền Cơ Bản 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_c_tt_b     FROM courses WHERE name = 'Bóng Bàn Nhập Môn 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_c_tennis_b FROM courses WHERE name = 'Tennis Cơ Bản 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_c_gym_b    FROM courses WHERE name = 'Sức Mạnh Nền Tảng 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_c_badm_b   FROM courses WHERE name = 'Cầu Lông Cơ Bản 12 Buổi' AND deleted_at IS NULL;
    SELECT id INTO v_c_badm_i   FROM courses WHERE name = 'Cầu Lông Nâng Cao 12 Buổi' AND deleted_at IS NULL;

    -- Look up membership plans
    SELECT id INTO v_plan_1m FROM membership_plans WHERE name = 'Gói Hội Viên 1 Tháng' AND deleted_at IS NULL;
    SELECT id INTO v_plan_3m FROM membership_plans WHERE name = 'Gói Hội Viên 3 Tháng' AND deleted_at IS NULL;
    SELECT id INTO v_plan_6m FROM membership_plans WHERE name = 'Gói Hội Viên 6 Tháng' AND deleted_at IS NULL;

    -- Guard: only run the operational block if core seed classes don't exist yet
    IF EXISTS (SELECT 1 FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01' AND deleted_at IS NULL) THEN
        RETURN;
    END IF;

    -- =========================================================================
    -- 8.1 CLASSES & SESSIONS (10 classes: 2 FINISHED, 5 IN_PROGRESS, 2 OPEN, 1 DRAFT)
    --     Zero overlap on (room_id, time) or (coach_id, time).
    --     Distributed across Ca Sáng, Ca Chiều, Ca Tối throughout the current week.
    -- =========================================================================

    -- [Class 1 - FINISHED] Cầu Lông Cơ Bản K00 (Coach Minh, Room D1, Mon/Wed/Fri 19:00-20:30)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, finished_at, review_invite_sent_at, created_by
    ) VALUES (
        v_c_badm_b, 'Cầu Lông Cơ Bản K00', v_coach_minh, v_r_badm, 10, 1350000,
        v_mon - 21, v_mon - 5, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '19:00', TIME '20:30', 'FINISHED',
        NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', v_mgr
    ) RETURNING id INTO v_cls_badm_fin;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_badm_fin, 1, (v_mon - 21 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 21 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'COMPLETED', (v_mon - 21 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_badm_fin, 2, (v_mon - 19 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 19 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'COMPLETED', (v_mon - 19 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_badm_fin, 3, (v_mon - 17 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 17 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'COMPLETED', (v_mon - 17 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_badm_fin, 4, (v_mon - 14 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 14 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'COMPLETED', (v_mon - 14 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_badm_fin, 5, (v_mon - 12 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 12 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'COMPLETED', (v_mon - 12 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_badm_fin, 6, (v_mon - 10 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 10 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'COMPLETED', (v_mon - 10 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh');

    SELECT id INTO v_s_badm_5 FROM sessions WHERE class_id = v_cls_badm_fin AND seq_no = 5;
    SELECT id INTO v_s_badm_6 FROM sessions WHERE class_id = v_cls_badm_fin AND seq_no = 6;

    -- [Class 2 - FINISHED] Yoga Thư Giãn & Hồi Phục K00 (Coach Hoa, Room A1, Tue/Thu/Sat 07:00-08:15)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, finished_at, review_invite_sent_at, created_by
    ) VALUES (
        v_c_yoga_r, 'Yoga Thư Giãn & Hồi Phục K00', v_coach_hoa, v_r_yoga, 14, 950000,
        v_mon - 20, v_mon - 4, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '07:00', TIME '08:15', 'FINISHED',
        NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', v_mgr
    ) RETURNING id INTO v_cls_yoga_fin;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_yoga_fin, 1, (v_mon - 20 + TIME '07:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 20 + TIME '08:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 20 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_yoga_fin, 2, (v_mon - 18 + TIME '07:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 18 + TIME '08:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 18 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_yoga_fin, 3, (v_mon - 16 + TIME '07:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 16 + TIME '08:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 16 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_yoga_fin, 4, (v_mon - 13 + TIME '07:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 13 + TIME '08:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 13 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh');

    -- [Class 3 - IN_PROGRESS] Bơi Ếch Cơ Bản K01 (Coach Minh, Room B1, Mon/Wed/Fri 07:30-09:00 - Ca Sáng)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_swim_b, 'Bơi Ếch Cơ Bản K01', v_coach_minh, v_r_swim, 12, 1800000,
        v_mon - 7, v_mon + 18, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '07:30', TIME '09:00', 'IN_PROGRESS', v_mgr
    ) RETURNING id INTO v_cls_swim;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_swim, 1, (v_mon - 7 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 7 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, 'COMPLETED', (v_mon - 7 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_swim, 2, (v_mon - 5 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 5 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, 'COMPLETED', (v_mon - 5 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_swim, 3, (v_mon - 3 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 3 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, 'COMPLETED', (v_mon - 3 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_swim, 4, (v_mon     + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon     + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, CASE WHEN v_mon     < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon     < CURRENT_DATE THEN (v_mon     + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_swim, 5, (v_mon + 2 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 2 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, CASE WHEN v_mon + 2 < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon + 2 < CURRENT_DATE THEN (v_mon + 2 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_swim, 6, (v_mon + 4 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 4 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, 'SCHEDULED', NULL),
        (v_cls_swim, 7, (v_mon + 7 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 7 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, 'SCHEDULED', NULL),
        (v_cls_swim, 8, (v_mon + 9 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 9 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, 'SCHEDULED', NULL);

    SELECT id INTO v_s_swim_1 FROM sessions WHERE class_id = v_cls_swim AND seq_no = 1;
    SELECT id INTO v_s_swim_2 FROM sessions WHERE class_id = v_cls_swim AND seq_no = 2;
    SELECT id INTO v_s_swim_3 FROM sessions WHERE class_id = v_cls_swim AND seq_no = 3;

    -- [Class 4 - IN_PROGRESS] Yoga Căn Bản K01 (Coach Hoa, Room A1, Tue/Thu/Sat 18:00-19:15 - Ca Tối)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_yoga_b, 'Yoga Căn Bản K01', v_coach_hoa, v_r_yoga, 15, 1200000,
        v_mon - 6, v_mon + 19, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '18:00', TIME '19:15', 'IN_PROGRESS', v_mgr
    ) RETURNING id INTO v_cls_yoga;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_yoga, 1, (v_mon - 6 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 6 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 6 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_yoga, 2, (v_mon - 4 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 4 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 4 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_yoga, 3, (v_mon - 2 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 2 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 2 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_yoga, 4, (v_mon + 1 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 1 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, CASE WHEN v_mon + 1 < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon + 1 < CURRENT_DATE THEN (v_mon + 1 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_yoga, 5, (v_mon + 3 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 3 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL),
        (v_cls_yoga, 6, (v_mon + 5 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 5 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL),
        (v_cls_yoga, 7, (v_mon + 8 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 8 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL);

    SELECT id INTO v_s_yoga_1 FROM sessions WHERE class_id = v_cls_yoga AND seq_no = 1;
    SELECT id INTO v_s_yoga_2 FROM sessions WHERE class_id = v_cls_yoga AND seq_no = 2;

    -- [Class 5 - IN_PROGRESS] Sức Mạnh Nền Tảng K01 (Coach Nam, Room G1, Mon/Wed/Fri 17:45-19:15 - Ca Tối)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_gym_b, 'Sức Mạnh Nền Tảng K01', v_coach_nam, v_r_gym, 10, 1600000,
        v_mon - 7, v_mon + 18, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '17:45', TIME '19:15', 'IN_PROGRESS', v_mgr
    ) RETURNING id INTO v_cls_gym;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_gym, 1, (v_mon - 7 + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 7 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'COMPLETED', (v_mon - 7 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_gym, 2, (v_mon - 5 + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 5 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'COMPLETED', (v_mon - 5 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_gym, 3, (v_mon     + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon     + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, CASE WHEN v_mon     < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon     < CURRENT_DATE THEN (v_mon     + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_gym, 4, (v_mon + 2 + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 2 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_gym, 5, (v_mon + 4 + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 4 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_gym, 6, (v_mon + 7 + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 7 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL);

    SELECT id INTO v_s_gym_1 FROM sessions WHERE class_id = v_cls_gym AND seq_no = 1;
    SELECT id INTO v_s_gym_2 FROM sessions WHERE class_id = v_cls_gym AND seq_no = 2;

    -- [Class 6 - IN_PROGRESS] Bóng Rổ Nền Tảng K01 (Coach Nam, Room C1, Tue/Thu/Sat 15:30-17:00 - Ca Chiều)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_bask_b, 'Bóng Rổ Nền Tảng K01', v_coach_nam, v_r_multi, 16, 1500000,
        v_mon - 6, v_mon + 19, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '15:30', TIME '17:00', 'IN_PROGRESS', v_mgr
    ) RETURNING id INTO v_cls_bask;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_bask, 1, (v_mon - 6 + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 6 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'COMPLETED', (v_mon - 6 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_bask, 2, (v_mon + 1 + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 1 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, CASE WHEN v_mon + 1 < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon + 1 < CURRENT_DATE THEN (v_mon + 1 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_bask, 3, (v_mon + 3 + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 3 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_bask, 4, (v_mon + 5 + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 5 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL);

    -- [Class 7 - IN_PROGRESS] Tennis Cơ Bản K01 (Coach Thảo, Room E1, Mon/Wed/Fri 16:00-17:30 - Ca Chiều)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_tennis_b, 'Tennis Cơ Bản K01', v_coach_thao, v_r_tennis, 8, 2200000,
        v_mon - 7, v_mon + 18, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '16:00', TIME '17:30', 'IN_PROGRESS', v_mgr
    ) RETURNING id INTO v_cls_tennis;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_tennis, 1, (v_mon - 7 + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 7 + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'COMPLETED', (v_mon - 7 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_tennis, 2, (v_mon     + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon     + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, CASE WHEN v_mon < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon < CURRENT_DATE THEN (v_mon + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_tennis, 3, (v_mon + 2 + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 2 + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL),
        (v_cls_tennis, 4, (v_mon + 4 + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 4 + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL);

    -- [Class 8 - OPEN] Cầu Lông Nâng Cao K02 (Coach Minh, Room D1, Tue/Thu/Sat 19:00-20:30 - Ca Tối)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_badm_i, 'Cầu Lông Nâng Cao K02', v_coach_minh, v_r_badm, 10, 1650000,
        v_mon + 8, v_mon + 33, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '19:00', TIME '20:30', 'OPEN', v_mgr
    ) RETURNING id INTO v_cls_badm_adv;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
    VALUES
        (v_cls_badm_adv, 1, (v_mon + 8  + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 8  + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'SCHEDULED'),
        (v_cls_badm_adv, 2, (v_mon + 10 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 10 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'SCHEDULED'),
        (v_cls_badm_adv, 3, (v_mon + 12 + TIME '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 12 + TIME '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'SCHEDULED');

    -- [Class 9 - OPEN] Bóng Bàn Nhập Môn K01 (Coach Thảo, Room D1, Mon/Wed/Fri 09:30-11:00 - Ca Sáng)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_tt_b, 'Bóng Bàn Nhập Môn K01', v_coach_thao, v_r_badm, 8, 1300000,
        v_mon + 7, v_mon + 32, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '09:30', TIME '11:00', 'OPEN', v_mgr
    ) RETURNING id INTO v_cls_tt;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
    VALUES
        (v_cls_tt, 1, (v_mon + 7  + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 7  + TIME '11:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_thao, 'SCHEDULED'),
        (v_cls_tt, 2, (v_mon + 9  + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 9  + TIME '11:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_thao, 'SCHEDULED'),
        (v_cls_tt, 3, (v_mon + 11 + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 11 + TIME '11:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_thao, 'SCHEDULED');

    -- [Class 10 - DRAFT] Bóng Chuyền Cơ Bản K01 (Coach Nam, Room C1, Tue/Thu/Sat 08:00-09:30)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_voll_b, 'Bóng Chuyền Cơ Bản K01', v_coach_nam, v_r_multi, 16, 1400000,
        v_mon + 15, v_mon + 40, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '08:00', TIME '09:30', 'DRAFT', v_mgr
    ) RETURNING id INTO v_cls_voll;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
    VALUES
        (v_cls_voll, 1, (v_mon + 15 + TIME '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 15 + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'DRAFT'),
        (v_cls_voll, 2, (v_mon + 17 + TIME '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 17 + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'DRAFT');

    -- =========================================================================
    -- 8.2 MEMBERSHIPS, ORDERS, PAYMENTS & INVOICES (Mathematically consistent)
    -- =========================================================================

    -- Member An (HV00001): Active 1-month plan (+5 adjustment days) — Paid by VietQR 12 days ago
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_an, v_plan_1m, 30, CURRENT_DATE - 12, CURRENT_DATE + 23, 500000, 'ACTIVE', v_m_an)
    RETURNING id INTO v_mem_id;

    INSERT INTO membership_adjustments (membership_id, days, reason, adjusted_by)
    VALUES (v_mem_id, 5, 'Cộng bù thời gian bảo trì khu vực tủ đồ tầng 1', v_mgr);

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260001', v_m_an, 'MEMBERSHIP', v_mem_id, 500000, 'PAID', NOW() - INTERVAL '12 days', NOW() - INTERVAL '12 days', v_m_an, NOW() - INTERVAL '12 days')
    RETURNING id INTO v_ord_id;

    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 500000, 'VQR-202612-0001', NOW() - INTERVAL '12 days')
    RETURNING id INTO v_pay_id;

    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0001', 'ORIGINAL', v_ord_id, v_pay_id, 'Nguyễn Văn An', 'Gói Hội Viên 1 Tháng (30 ngày)', 500000, NULL, NOW() - INTERVAL '12 days');

    -- Member Linh (HV00002): Active 3-month plan — Paid by Cash 18 days ago (collected by Lan)
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_linh, v_plan_3m, 90, CURRENT_DATE - 18, CURRENT_DATE + 72, 1350000, 'ACTIVE', v_rec_lan)
    RETURNING id INTO v_mem_id;

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260002', v_m_linh, 'MEMBERSHIP', v_mem_id, 1350000, 'PAID', NOW() - INTERVAL '18 days', NOW() - INTERVAL '18 days', v_rec_lan, NOW() - INTERVAL '18 days')
    RETURNING id INTO v_ord_id;

    INSERT INTO payments (order_id, method, amount, received_at, cash_received, collected_by, note)
    VALUES (v_ord_id, 'CASH', 1350000, NOW() - INTERVAL '18 days', 1400000, v_rec_lan, 'Thu tại quầy lễ tân ca sáng')
    RETURNING id INTO v_pay_id;

    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0002', 'ORIGINAL', v_ord_id, v_pay_id, 'Phạm Thùy Linh', 'Gói Hội Viên 3 Tháng (90 ngày)', 1350000, v_rec_lan, NOW() - INTERVAL '18 days');

    -- Member Tuấn (HV00004): Active 1-month plan EXPIRING IN 5 DAYS (test expiry reminder!)
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, expiry_reminded_at, created_by)
    VALUES (v_m_tuan, v_plan_1m, 30, CURRENT_DATE - 25, CURRENT_DATE + 5, 500000, 'ACTIVE', NOW() - INTERVAL '2 days', v_rec_lan)
    RETURNING id INTO v_mem_id;

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260003', v_m_tuan, 'MEMBERSHIP', v_mem_id, 500000, 'PAID', NOW() - INTERVAL '25 days', NOW() - INTERVAL '25 days', v_rec_lan, NOW() - INTERVAL '25 days')
    RETURNING id INTO v_ord_id;

    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 500000, 'VQR-202612-0003', NOW() - INTERVAL '25 days')
    RETURNING id INTO v_pay_id;

    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0003', 'ORIGINAL', v_ord_id, v_pay_id, 'Lê Minh Tuấn', 'Gói Hội Viên 1 Tháng (30 ngày)', 500000, NULL, NOW() - INTERVAL '25 days');

    -- Member Mai (HV00005): Active 1-month plan + PENDING_START 3-month renewal plan
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_mai, v_plan_1m, 30, CURRENT_DATE - 20, CURRENT_DATE + 10, 500000, 'ACTIVE', v_m_mai)
    RETURNING id INTO v_mem_id;

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260004', v_m_mai, 'MEMBERSHIP', v_mem_id, 500000, 'PAID', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days', v_m_mai, NOW() - INTERVAL '20 days')
    RETURNING id INTO v_ord_id;

    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 500000, 'VQR-202612-0004', NOW() - INTERVAL '20 days')
    RETURNING id INTO v_pay_id;

    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0004', 'ORIGINAL', v_ord_id, v_pay_id, 'Hoàng Ngọc Mai', 'Gói Hội Viên 1 Tháng (30 ngày)', 500000, NULL, NOW() - INTERVAL '20 days');

    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_mai, v_plan_3m, 90, CURRENT_DATE + 11, CURRENT_DATE + 100, 1350000, 'PENDING_START', v_m_mai)
    RETURNING id INTO v_mem_id;

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260005', v_m_mai, 'MEMBERSHIP', v_mem_id, 1350000, 'PAID', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days', v_m_mai, NOW() - INTERVAL '4 days')
    RETURNING id INTO v_ord_id;

    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 1350000, 'VQR-202612-0005', NOW() - INTERVAL '4 days')
    RETURNING id INTO v_pay_id;

    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0005', 'ORIGINAL', v_ord_id, v_pay_id, 'Hoàng Ngọc Mai', 'Gia hạn nối tiếp Gói Hội Viên 3 Tháng (90 ngày)', 1350000, NULL, NOW() - INTERVAL '4 days');

    -- Member Vy (HV00007): Active 3-month plan — Paid by Cash TODAY (shows in Receptionist daily cash!)
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_vy, v_plan_3m, 90, CURRENT_DATE, CURRENT_DATE + 90, 1350000, 'ACTIVE', v_rec_lan)
    RETURNING id INTO v_mem_id;

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260006', v_m_vy, 'MEMBERSHIP', v_mem_id, 1350000, 'PAID', NOW() - INTERVAL '1 hour', NOW() - INTERVAL '1 hour', v_rec_lan, NOW() - INTERVAL '1 hour')
    RETURNING id INTO v_ord_id;

    INSERT INTO payments (order_id, method, amount, received_at, cash_received, collected_by, note)
    VALUES (v_ord_id, 'CASH', 1350000, NOW() - INTERVAL '1 hour', 1500000, v_rec_lan, 'Thu tiền mặt tại quầy sáng nay, đã thối 150.000đ')
    RETURNING id INTO v_pay_id;

    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0006', 'ORIGINAL', v_ord_id, v_pay_id, 'Nguyễn Khánh Vy', 'Gói Hội Viên 3 Tháng (90 ngày)', 1350000, v_rec_lan, NOW() - INTERVAL '1 hour');

    -- Member Đức (HV00008): Active 6-month plan — Paid by VietQR 6 days ago
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_duc, v_plan_6m, 180, CURRENT_DATE - 6, CURRENT_DATE + 174, 2400000, 'ACTIVE', v_m_duc)
    RETURNING id INTO v_mem_id;

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260007', v_m_duc, 'MEMBERSHIP', v_mem_id, 2400000, 'PAID', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', v_m_duc, NOW() - INTERVAL '6 days')
    RETURNING id INTO v_ord_id;

    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 2400000, 'VQR-202612-0007', NOW() - INTERVAL '6 days')
    RETURNING id INTO v_pay_id;

    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0007', 'ORIGINAL', v_ord_id, v_pay_id, 'Phan Trung Đức', 'Gói Hội Viên 6 Tháng (180 ngày)', 2400000, NULL, NOW() - INTERVAL '6 days');

    -- Member Hùng (HV00006): Intentionally NO active membership (class-only member),
    -- plus 1 EXPIRED VietQR membership order from yesterday (realistic order history).
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_hung, v_plan_1m, 30, CURRENT_DATE - 1, CURRENT_DATE + 29, 500000, 'CANCELLED', v_m_hung)
    RETURNING id INTO v_mem_id;

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, qr_created_at, qr_issued_by, qr_cancel_pending, created_by, created_at)
    VALUES ('DH20260008', v_m_hung, 'MEMBERSHIP', v_mem_id, 500000, 'EXPIRED', NOW() - INTERVAL '23 hours', NOW() - INTERVAL '23 hours 15 minutes', v_m_hung, FALSE, v_m_hung, NOW() - INTERVAL '23 hours 15 minutes');

    -- =========================================================================
    -- 8.3 ENROLLMENTS + CLASS ORDERS/PAYMENTS/INVOICES
    -- =========================================================================

    -- Finished Class 1: Cầu Lông Cơ Bản K00 (An, Linh, Mai, Hùng, Vy)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_badm_fin, v_m_an,   'ENROLLED', NOW() - INTERVAL '24 days', v_mgr),
        (v_cls_badm_fin, v_m_linh, 'ENROLLED', NOW() - INTERVAL '24 days', v_mgr),
        (v_cls_badm_fin, v_m_mai,  'ENROLLED', NOW() - INTERVAL '23 days', v_mgr),
        (v_cls_badm_fin, v_m_hung, 'ENROLLED', NOW() - INTERVAL '23 days', v_mgr),
        (v_cls_badm_fin, v_m_vy,   'ENROLLED', NOW() - INTERVAL '22 days', v_mgr);

    -- Finished Class 2: Yoga Thư Giãn & Hồi Phục K00 (Linh, Mai, Vy, Tuấn)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_yoga_fin, v_m_linh, 'ENROLLED', NOW() - INTERVAL '22 days', v_mgr),
        (v_cls_yoga_fin, v_m_mai,  'ENROLLED', NOW() - INTERVAL '22 days', v_mgr),
        (v_cls_yoga_fin, v_m_vy,   'ENROLLED', NOW() - INTERVAL '21 days', v_mgr),
        (v_cls_yoga_fin, v_m_tuan, 'ENROLLED', NOW() - INTERVAL '21 days', v_mgr);

    -- Class 3: Bơi Ếch Cơ Bản K01 (An, Khoa, Tuấn, Đức)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_swim, v_m_an, 'ENROLLED', NOW() - INTERVAL '10 days', v_rec_lan)
    RETURNING id INTO v_enr_id;

    INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260009', v_m_an, 'CLASS', v_enr_id, 1800000, 'PAID', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days', v_rec_lan, NOW() - INTERVAL '10 days')
    RETURNING id INTO v_ord_id;
    INSERT INTO payments (order_id, method, amount, received_at, cash_received, collected_by, note)
    VALUES (v_ord_id, 'CASH', 1800000, NOW() - INTERVAL '10 days', 2000000, v_rec_lan, 'Học phí lớp Bơi Ếch Cơ Bản K01')
    RETURNING id INTO v_pay_id;
    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0009', 'ORIGINAL', v_ord_id, v_pay_id, 'Nguyễn Văn An', 'Học phí lớp Bơi Ếch Cơ Bản K01', 1800000, v_rec_lan, NOW() - INTERVAL '10 days');

    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_swim, v_m_khoa, 'ENROLLED', NOW() - INTERVAL '9 days', v_rec_lan)
    RETURNING id INTO v_enr_id;

    INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260010', v_m_khoa, 'CLASS', v_enr_id, 1800000, 'PAID', NOW() - INTERVAL '9 days', NOW() - INTERVAL '9 days', v_rec_lan, NOW() - INTERVAL '9 days')
    RETURNING id INTO v_ord_id;
    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 1800000, 'VQR-202612-0010', NOW() - INTERVAL '9 days')
    RETURNING id INTO v_pay_id;
    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0010', 'ORIGINAL', v_ord_id, v_pay_id, 'Trần Đăng Khoa', 'Học phí lớp Bơi Ếch Cơ Bản K01', 1800000, NULL, NOW() - INTERVAL '9 days');

    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_swim, v_m_tuan, 'ENROLLED', NOW() - INTERVAL '9 days', v_rec_huy),
        (v_cls_swim, v_m_duc,  'ENROLLED', NOW() - INTERVAL '8 days', v_m_duc);

    -- Class 4: Yoga Căn Bản K01 (An, Linh, Mai, Vy)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_yoga, v_m_linh, 'ENROLLED', NOW() - INTERVAL '8 days', v_m_linh)
    RETURNING id INTO v_enr_id;

    INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260011', v_m_linh, 'CLASS', v_enr_id, 1200000, 'PAID', NOW() - INTERVAL '8 days', NOW() - INTERVAL '8 days', v_m_linh, NOW() - INTERVAL '8 days')
    RETURNING id INTO v_ord_id;
    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 1200000, 'VQR-202612-0011', NOW() - INTERVAL '8 days')
    RETURNING id INTO v_pay_id;
    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0011', 'ORIGINAL', v_ord_id, v_pay_id, 'Phạm Thùy Linh', 'Học phí lớp Yoga Căn Bản K01', 1200000, NULL, NOW() - INTERVAL '8 days');

    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_yoga, v_m_an,  'ENROLLED', NOW() - INTERVAL '8 days', v_m_an),
        (v_cls_yoga, v_m_mai, 'ENROLLED', NOW() - INTERVAL '7 days', v_m_mai),
        (v_cls_yoga, v_m_vy,  'ENROLLED', NOW() - INTERVAL '7 days', v_m_vy);

    -- Class 5: Sức Mạnh Nền Tảng K01 (An, Tuấn, Đức, Vy)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_gym, v_m_tuan, 'ENROLLED', NOW() - INTERVAL '5 days', v_rec_huy)
    RETURNING id INTO v_enr_id;

    INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260012', v_m_tuan, 'CLASS', v_enr_id, 1600000, 'PAID', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', v_rec_huy, NOW() - INTERVAL '5 days')
    RETURNING id INTO v_ord_id;
    INSERT INTO payments (order_id, method, amount, received_at, cash_received, collected_by, note)
    VALUES (v_ord_id, 'CASH', 1600000, NOW() - INTERVAL '5 days', 1600000, v_rec_huy, 'Thu đủ học phí lớp Sức Mạnh Nền Tảng K01')
    RETURNING id INTO v_pay_id;
    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0012', 'ORIGINAL', v_ord_id, v_pay_id, 'Lê Minh Tuấn', 'Học phí lớp Sức Mạnh Nền Tảng K01', 1600000, v_rec_huy, NOW() - INTERVAL '5 days');

    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_gym, v_m_an,  'ENROLLED', NOW() - INTERVAL '7 days', v_m_an),
        (v_cls_gym, v_m_duc, 'ENROLLED', NOW() - INTERVAL '7 days', v_m_duc),
        (v_cls_gym, v_m_vy,  'ENROLLED', NOW() - INTERVAL '6 days', v_m_vy);

    -- Class 6: Bóng Rổ Nền Tảng K01 (Khoa, Đức, Hùng)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_bask, v_m_duc, 'ENROLLED', NOW() - INTERVAL '3 days', v_m_duc)
    RETURNING id INTO v_enr_id;

    INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260013', v_m_duc, 'CLASS', v_enr_id, 1500000, 'PAID', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', v_m_duc, NOW() - INTERVAL '3 days')
    RETURNING id INTO v_ord_id;
    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 1500000, 'VQR-202612-0013', NOW() - INTERVAL '3 days')
    RETURNING id INTO v_pay_id;
    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0013', 'ORIGINAL', v_ord_id, v_pay_id, 'Phan Trung Đức', 'Học phí lớp Bóng Rổ Nền Tảng K01', 1500000, NULL, NOW() - INTERVAL '3 days');

    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_bask, v_m_khoa, 'ENROLLED', NOW() - INTERVAL '6 days', v_rec_lan),
        (v_cls_bask, v_m_hung, 'ENROLLED', NOW() - INTERVAL '6 days', v_m_hung);

    -- Class 7: Tennis Cơ Bản K01 (Hùng, Mai, Linh) — Hùng paid via VietQR 2 days ago
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_tennis, v_m_hung, 'ENROLLED', NOW() - INTERVAL '2 days', v_m_hung)
    RETURNING id INTO v_enr_id;

    INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260014', v_m_hung, 'CLASS', v_enr_id, 2200000, 'PAID', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days', v_m_hung, NOW() - INTERVAL '2 days')
    RETURNING id INTO v_ord_id;
    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 2200000, 'VQR-202612-0014', NOW() - INTERVAL '2 days')
    RETURNING id INTO v_pay_id;
    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0014', 'ORIGINAL', v_ord_id, v_pay_id, 'Bùi Quốc Hùng', 'Học phí lớp Tennis Cơ Bản K01', 2200000, NULL, NOW() - INTERVAL '2 days');

    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_tennis, v_m_mai,  'ENROLLED', NOW() - INTERVAL '7 days', v_m_mai),
        (v_cls_tennis, v_m_linh, 'ENROLLED', NOW() - INTERVAL '7 days', v_m_linh);

    -- Class 8 (OPEN): Cầu Lông Nâng Cao K02 — Hùng paid by Cash TODAY (2nd cash receipt today!)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_badm_adv, v_m_hung, 'ENROLLED', NOW() - INTERVAL '30 minutes', v_rec_lan)
    RETURNING id INTO v_enr_id;

    INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260015', v_m_hung, 'CLASS', v_enr_id, 1650000, 'PAID', NOW() - INTERVAL '30 minutes', NOW() - INTERVAL '30 minutes', v_rec_lan, NOW() - INTERVAL '30 minutes')
    RETURNING id INTO v_ord_id;
    INSERT INTO payments (order_id, method, amount, received_at, cash_received, collected_by, note)
    VALUES (v_ord_id, 'CASH', 1650000, NOW() - INTERVAL '30 minutes', 1700000, v_rec_lan, 'Đăng ký sớm lớp Cầu Lông Nâng Cao K02')
    RETURNING id INTO v_pay_id;
    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0015', 'ORIGINAL', v_ord_id, v_pay_id, 'Bùi Quốc Hùng', 'Học phí lớp Cầu Lông Nâng Cao K02', 1650000, v_rec_lan, NOW() - INTERVAL '30 minutes');

    -- Class 9 (OPEN): Bóng Bàn Nhập Môn K01 (Tuấn)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_tt, v_m_tuan, 'ENROLLED', NOW() - INTERVAL '1 day', v_m_tuan);

    -- =========================================================================
    -- 8.4 ATTENDANCES & SESSION RESULTS (including v1.5 automatic absence!)
    -- =========================================================================
    INSERT INTO attendances (session_id, member_id, status, recorded_by, recorded_at) VALUES
        -- Finished Badminton K00 session #5 & #6 (note: member.hung has recorded_by = NULL -> v1.5 auto-absence)
        (v_s_badm_5, v_m_an,   'PRESENT', v_coach_minh, NOW() - INTERVAL '12 days'),
        (v_s_badm_5, v_m_linh, 'PRESENT', v_coach_minh, NOW() - INTERVAL '12 days'),
        (v_s_badm_5, v_m_mai,  'LATE',    v_coach_minh, NOW() - INTERVAL '12 days'),
        (v_s_badm_5, v_m_hung, 'PRESENT', v_coach_minh, NOW() - INTERVAL '12 days'),
        (v_s_badm_5, v_m_vy,   'PRESENT', v_coach_minh, NOW() - INTERVAL '12 days'),
        (v_s_badm_6, v_m_an,   'PRESENT', v_coach_minh, NOW() - INTERVAL '10 days'),
        (v_s_badm_6, v_m_linh, 'PRESENT', v_coach_minh, NOW() - INTERVAL '10 days'),
        (v_s_badm_6, v_m_mai,  'PRESENT', v_coach_minh, NOW() - INTERVAL '10 days'),
        (v_s_badm_6, v_m_vy,   'PRESENT', v_coach_minh, NOW() - INTERVAL '10 days'),
        (v_s_badm_6, v_m_hung, 'ABSENT',  NULL,         NOW() - INTERVAL '10 days'),

        -- Swimming K01 sessions #1, #2, #3
        (v_s_swim_1, v_m_an,   'PRESENT', v_coach_minh, NOW() - INTERVAL '7 days'),
        (v_s_swim_1, v_m_khoa, 'PRESENT', v_coach_minh, NOW() - INTERVAL '7 days'),
        (v_s_swim_1, v_m_tuan, 'PRESENT', v_coach_minh, NOW() - INTERVAL '7 days'),
        (v_s_swim_1, v_m_duc,  'LATE',    v_coach_minh, NOW() - INTERVAL '7 days'),
        (v_s_swim_2, v_m_an,   'PRESENT', v_coach_minh, NOW() - INTERVAL '5 days'),
        (v_s_swim_2, v_m_khoa, 'PRESENT', v_coach_minh, NOW() - INTERVAL '5 days'),
        (v_s_swim_2, v_m_tuan, 'PRESENT', v_coach_minh, NOW() - INTERVAL '5 days'),
        (v_s_swim_2, v_m_duc,  'PRESENT', v_coach_minh, NOW() - INTERVAL '5 days'),
        (v_s_swim_3, v_m_an,   'PRESENT', v_coach_minh, NOW() - INTERVAL '3 days'),
        (v_s_swim_3, v_m_khoa, 'PRESENT', v_coach_minh, NOW() - INTERVAL '3 days'),
        (v_s_swim_3, v_m_tuan, 'ABSENT',  NULL,         NOW() - INTERVAL '3 days'),
        (v_s_swim_3, v_m_duc,  'PRESENT', v_coach_minh, NOW() - INTERVAL '3 days'),

        -- Yoga K01 sessions #1, #2
        (v_s_yoga_1, v_m_an,   'PRESENT', v_coach_hoa, NOW() - INTERVAL '6 days'),
        (v_s_yoga_1, v_m_linh, 'PRESENT', v_coach_hoa, NOW() - INTERVAL '6 days'),
        (v_s_yoga_1, v_m_mai,  'PRESENT', v_coach_hoa, NOW() - INTERVAL '6 days'),
        (v_s_yoga_1, v_m_vy,   'PRESENT', v_coach_hoa, NOW() - INTERVAL '6 days'),
        (v_s_yoga_2, v_m_an,   'PRESENT', v_coach_hoa, NOW() - INTERVAL '4 days'),
        (v_s_yoga_2, v_m_linh, 'PRESENT', v_coach_hoa, NOW() - INTERVAL '4 days'),
        (v_s_yoga_2, v_m_mai,  'LATE',    v_coach_hoa, NOW() - INTERVAL '4 days'),
        (v_s_yoga_2, v_m_vy,   'PRESENT', v_coach_hoa, NOW() - INTERVAL '4 days'),

        -- Gym K01 sessions #1, #2
        (v_s_gym_1, v_m_an,   'PRESENT', v_coach_nam, NOW() - INTERVAL '7 days'),
        (v_s_gym_1, v_m_tuan, 'PRESENT', v_coach_nam, NOW() - INTERVAL '7 days'),
        (v_s_gym_1, v_m_duc,  'PRESENT', v_coach_nam, NOW() - INTERVAL '7 days'),
        (v_s_gym_1, v_m_vy,   'PRESENT', v_coach_nam, NOW() - INTERVAL '7 days'),
        (v_s_gym_2, v_m_an,   'PRESENT', v_coach_nam, NOW() - INTERVAL '5 days'),
        (v_s_gym_2, v_m_tuan, 'PRESENT', v_coach_nam, NOW() - INTERVAL '5 days'),
        (v_s_gym_2, v_m_duc,  'PRESENT', v_coach_nam, NOW() - INTERVAL '5 days'),
        (v_s_gym_2, v_m_vy,   'PRESENT', v_coach_nam, NOW() - INTERVAL '5 days');

    INSERT INTO session_results (session_id, member_id, completion_level, note, metrics, recorded_by, recorded_at) VALUES
        (v_s_badm_6, v_m_an,   5, 'Phông cầu sâu cuối sân tốt, di chuyển 6 góc đều nhịp.',
         '{"phat_cau_chuan_pct": 90, "phong_cau_cuoi_san": "Tốt", "the_luc": "Đạt"}', v_coach_minh, NOW() - INTERVAL '10 days'),
        (v_s_badm_6, v_m_linh, 4, 'Cổ tay linh hoạt, cần tăng thêm lực khi cầu về góc trái.',
         '{"phat_cau_chuan_pct": 85, "phong_cau_cuoi_san": "Khá", "the_luc": "Đạt"}', v_coach_minh, NOW() - INTERVAL '10 days'),
        (v_s_swim_2, v_m_an,   4, 'Thở dưới nước đều, đạp chân ếch với ván ổn định 25m.',
         '{"quang_duong_m": 25, "thoi_gian_giay": 36, "nhip_tho": "Ổn định"}', v_coach_minh, NOW() - INTERVAL '5 days'),
        (v_s_swim_2, v_m_khoa, 5, 'Tiếp thu rất nhanh, tư thế lướt nước thẳng người.',
         '{"quang_duong_m": 25, "thoi_gian_giay": 32, "nhip_tho": "Tốt"}', v_coach_minh, NOW() - INTERVAL '5 days'),
        (v_s_swim_3, v_m_an,   5, 'Phối hợp tay-chân-thở mượt hơn rõ rệt so với buổi trước.',
         '{"quang_duong_m": 50, "thoi_gian_giay": 74, "nhip_tho": "Tốt"}', v_coach_minh, NOW() - INTERVAL '3 days'),
        (v_s_yoga_2, v_m_linh, 5, 'Tư thế Chó Úp Mặt và Chiến Binh II chuẩn trục lưng.',
         '{"bien_do_vai": "Tốt", "kiem_soat_hoi_tho": "Đều"}', v_coach_hoa, NOW() - INTERVAL '4 days'),
        (v_s_gym_2,  v_m_tuan, 4, 'Thực hiện Box Squat 90 độ không đau gối, siết core tốt.',
         '{"bai_tap_chinh": "Box Squat 40kg", "so_hiep": "4x8", "cam_giac_goi": "An toàn"}', v_coach_nam, NOW() - INTERVAL '5 days'),
        (v_s_gym_2,  v_m_duc,  5, 'Form Barbell Squat 70kg vững, kiểm soát tốt pha hạ tạ.',
         '{"bai_tap_chinh": "Back Squat 70kg", "so_hiep": "4x8", "rpe": 7.5}', v_coach_nam, NOW() - INTERVAL '5 days');

    -- =========================================================================
    -- 8.5 TRAINING PLANS & VERSIONS (Structured numbered steps)
    -- =========================================================================

    -- Plan 1: Swimming K01 (Class-wide, v1 + v2)
    INSERT INTO training_plans (class_id, member_id, created_by, created_at)
    VALUES (v_cls_swim, NULL, v_coach_minh, NOW() - INTERVAL '8 days')
    RETURNING id INTO v_plan_id;

    INSERT INTO training_plan_versions (plan_id, version_no, title, content, effective_from, effective_to, created_by, created_at) VALUES
        (v_plan_id, 1, 'Giáo án Bơi Ếch Tuần 1-2 (Giai đoạn nền)',
         E'1. Khởi động trên cạn (10 phút) – Xoay kỹ khớp vai, cổ tay, hông, gối và cổ chân; ép dẻo gân kheo.\n2. Làm quen nước & thở bong bóng (3 hiệp x 12 nhịp) – Hít bằng miệng trên mặt nước, ngụp xuống thở ra hết bằng mũi tạo dòng bọt đều.\n3. Nổi sấp lướt nước (4 hiệp x 15m) – Đạp thành hồ, duỗi thẳng tay kẹp sát mang tai, giữ thân người nổi ngang.\n4. Đạp chân ếch với ván bơi (4 hiệp x 25m) – Co gót về mông, bẻ bàn chân chữ V, đạp vòng cung và khép thẳng lướt 2 giây.',
         v_mon - 7, v_mon + 6, v_coach_minh, NOW() - INTERVAL '8 days'),
        (v_plan_id, 2, 'Giáo án Bơi Ếch Tuần 1-2 (Cập nhật phối hợp tay-chân)',
         E'1. Khởi động trên cạn & giãn cơ vai (10 phút) – Xoay khớp toàn thân, kích hoạt nhóm cơ bả vai và hông.\n2. Thở nhịp 1-1 tại thành hồ (3 hiệp x 15 nhịp) – Giữ nhịp hít nhanh, thở chậm dưới nước không nín thở.\n3. Đạp chân ếch có ván (4 hiệp x 25m) – Tập trung lực đẩy bằng lòng bàn chân, nghỉ 20 giây mỗi hiệp.\n4. Quạt tay trái tim kết hợp lấy hơi (4 hiệp x 25m) – Kéo tay ngang vai, nhô cằm lấy hơi rồi đâm tay về trước.\n5. Bơi ếch phối hợp toàn diện (3 hiệp x 25m) – Theo nhịp: Quạt tay hít vào -> Co chân -> Đạp chân lướt nước 2 giây.\n6. Thả lỏng & giãn cơ cuối buổi (5 phút) – Đi bộ nhẹ dưới nước và giãn cơ đùi trước, bắp chân.',
         v_mon - 7, v_mon + 18, v_coach_minh, NOW() - INTERVAL '2 days');

    -- AI Recommendation linked to Swimming plan (v1.3+ applied_plan_id)
    INSERT INTO ai_recommendations (
        coach_id, class_id, member_id, request_note, context_snapshot,
        status, result, counts_toward_limit, created_at, completed_at, applied_plan_id, applied_at
    ) VALUES (
        v_coach_minh, v_cls_swim, NULL,
        'Đề xuất bài tập tăng hiệu quả nhịp phối hợp tay-chân-thở cho lớp Bơi Ếch cơ bản tuần 2, lưu ý có 1 học viên có tiền sử đau gối nhẹ.',
        '{"sport": "Bơi lội", "level": "BASIC", "enrolled_count": 4, "skippedUnconsentedCount": 0, "has_health_flagged_members": true}'::jsonb,
        'SUCCEEDED',
        '[{"name": "Thở nhịp 1-1 tại thành hồ (Breath Control)", "setsReps": "3 hiệp x 15 nhịp", "difficulty": "Cơ bản", "notes": "Hít vào nhanh bằng miệng trên mặt nước, ngụp xuống thở đều bằng mũi tạo dòng bọt liên tục, không nín thở.", "sourceReference": "Special Olympics Swimming Coaching Guide - Breath Control"}, {"name": "Đạp chân ếch biên độ vừa với ván (Breaststroke Kick)", "setsReps": "4 hiệp x 25m (nghỉ 20s)", "difficulty": "Trung bình", "notes": "Co gót vừa phải, bẻ bàn chân nhẹ tránh xoay khớp gối quá mức cho học viên có tiền sử đau gối.", "sourceReference": "Special Olympics Swimming Coaching Guide - Breaststroke Progressions"}, {"name": "Phối hợp 1 quạt tay - 1 đạp chân lướt nước", "setsReps": "3 hiệp x 25m", "difficulty": "Trung bình", "notes": "Giữ thân người thẳng và lướt 2 giây sau mỗi nhịp đạp chân để tối ưu hiệu quả đẩy nước.", "sourceReference": "Special Olympics Swimming Coaching Guide - Full Stroke Drills"}]'::jsonb,
        TRUE, NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days', v_plan_id, NOW() - INTERVAL '2 days'
    );

    -- Plan 2: Yoga K01 (Class-wide, v1)
    INSERT INTO training_plans (class_id, member_id, created_by, created_at)
    VALUES (v_cls_yoga, NULL, v_coach_hoa, NOW() - INTERVAL '6 days')
    RETURNING id INTO v_plan_id;

    INSERT INTO training_plan_versions (plan_id, version_no, title, content, effective_from, effective_to, created_by, created_at)
    VALUES (
        v_plan_id, 1, 'Giáo án Yoga Căn Bản – Giải phóng vai gáy & thăng bằng',
        E'1. Thiền tĩnh & thở bụng 4-4-6 (8 phút) – Ngồi xếp bằng thẳng cột sống, thả lỏng vai, hít vào 4 giây và thở ra chậm 6 giây.\n2. Khởi động cột sống Mèo – Bò (3 hiệp x 10 nhịp) – Đồng bộ hơi thở với chuyển động võng và gù lưng.\n3. Chuỗi Chào Mặt Trời A biến thể cơ bản (4 vòng) – Giữ vững cơ bụng khi chuyển sang Chó Úp Mặt.\n4. Tư thế đứng Chiến Binh I & II (3 hiệp x 30 giây mỗi bên) – Chỉnh trục gối thẳng mũi chân, mở rộng lồng ngực.\n5. Thư giãn Savasana (7 phút) – Nằm ngửa thả lỏng hoàn toàn cơ mặt, vai và lưng dưới.',
        v_mon - 6, v_mon + 19, v_coach_hoa, NOW() - INTERVAL '6 days'
    );

    -- Plan 3: Individual Gym plan for Lê Minh Tuấn (Knee-safe protocol!)
    INSERT INTO training_plans (class_id, member_id, created_by, created_at)
    VALUES (v_cls_gym, v_m_tuan, v_coach_nam, NOW() - INTERVAL '5 days')
    RETURNING id INTO v_plan_id;

    INSERT INTO training_plan_versions (plan_id, version_no, title, content, effective_from, effective_to, created_by, created_at)
    VALUES (
        v_plan_id, 1, 'Giáo án cá nhân hóa bảo vệ khớp gối – Lê Minh Tuấn',
        E'1. Khởi động khớp hông & kích hoạt cơ mông (10 phút) – Glute Bridge 3x15, Clamshell dây kháng lực 3x12 mỗi bên.\n2. Box Squat góc gối tối đa 90 độ (4 hiệp x 8 lần, nghỉ 90s) – Giữ ống chân gần vuông góc sàn, dừng kiểm soát trên ghế.\n3. Romanian Deadlift với tạ đơn (4 hiệp x 10 lần) – Tập trung đẩy hông ra sau, tăng sức mạnh gân kheo giảm tải cho dây chằng chéo trước.\n4. Dumbbell Bench Press (4 hiệp x 10 lần) – Kiểm soát hạ tạ 2 giây, không khóa cứng khớp khuỷu.\n5. Plank nghiêng & Dead Bug (3 hiệp x 40 giây) – Ổn định cột sống thắt lưng, tuyệt đối không thực hiện bài bật nhảy.',
        v_mon - 7, v_mon + 18, v_coach_nam, NOW() - INTERVAL '5 days'
    );

    -- =========================================================================
    -- 8.6 PROGRESS NOTES & COACH MESSAGES / HOMEWORK
    -- =========================================================================
    INSERT INTO progress_notes (class_id, member_id, coach_id, content, created_at) VALUES
        (v_cls_swim, v_m_an,   v_coach_minh, 'Tuần 2: An đã giữ được hơi thở ổn định suốt 25m bơi ếch, cần chú ý khép chân dứt khoát hơn để tăng độ lướt.', NOW() - INTERVAL '3 days'),
        (v_cls_swim, v_m_khoa, v_coach_minh, 'Khoa tiếp thu kỹ thuật rất nhanh, phản xạ nước tốt. Phù hợp luyện thêm bơi sải sau khi hoàn thành khóa này.', NOW() - INTERVAL '3 days'),
        (v_cls_gym,  v_m_tuan, v_coach_nam,  'Gối phải của Tuấn đáp ứng tốt với Box Squat 40kg, không có dấu hiệu đau hay căng khớp sau buổi tập.', NOW() - INTERVAL '4 days'),
        (v_cls_yoga, v_m_linh, v_coach_hoa,  'Linh kiểm soát hơi thở rất đều, độ mở vai cải thiện rõ rệt sau 3 buổi tập liên tiếp.', NOW() - INTERVAL '2 days');

    INSERT INTO coach_messages (class_id, coach_id, is_class_wide, title, content, is_homework, due_date, send_email, sent_at)
    VALUES (
        v_cls_swim, v_coach_minh, TRUE,
        'Bài tập thở & giãn khớp vai trước buổi tập thứ Sáu',
        'Cả lớp nhớ tập bài thở nhịp 1-1 trên cạn 5 phút mỗi tối và xoay khớp vai nhẹ trước khi xuống hồ sáng thứ Sáu nhé. Mang theo kính bơi vừa mắt.',
        TRUE, v_mon + 4, FALSE, NOW() - INTERVAL '1 day'
    ) RETURNING id INTO v_msg_id;

    INSERT INTO coach_message_recipients (message_id, member_id, seen_at) VALUES
        (v_msg_id, v_m_an,   NOW() - INTERVAL '12 hours'),
        (v_msg_id, v_m_khoa, NULL),
        (v_msg_id, v_m_tuan, NULL),
        (v_msg_id, v_m_duc,  NOW() - INTERVAL '6 hours');

    INSERT INTO coach_messages (class_id, coach_id, is_class_wide, title, content, is_homework, due_date, send_email, sent_at)
    VALUES (
        v_cls_yoga, v_coach_hoa, TRUE,
        'Lưu ý chuẩn bị cho buổi tập mở vai tối thứ Năm',
        'Các bạn ăn nhẹ trước buổi tập ít nhất 90 phút và mang theo khăn nhỏ thấm mồ hôi nhé.',
        FALSE, NULL, FALSE, NOW() - INTERVAL '10 hours'
    ) RETURNING id INTO v_msg_id;

    INSERT INTO coach_message_recipients (message_id, member_id, seen_at) VALUES
        (v_msg_id, v_m_an,   NULL),
        (v_msg_id, v_m_linh, NOW() - INTERVAL '5 hours'),
        (v_msg_id, v_m_mai,  NULL),
        (v_msg_id, v_m_vy,   NULL);

    -- =========================================================================
    -- 8.7 BODY MEASUREMENTS (Chronological history for trend charts!)
    -- =========================================================================
    INSERT INTO body_measurements (
        member_id, measured_on, method, weight_kg, height_cm, bmi,
        body_fat_pct, skeletal_muscle_kg, visceral_fat_level, bmr_kcal,
        waist_cm, hip_cm, waist_hip_ratio, resting_hr, bp_systolic, bp_diastolic,
        note, recorded_by
    ) VALUES
        -- Member An: 4 measurements over 60 days (clean fat-loss & muscle-gain progression)
        (v_m_an, CURRENT_DATE - 55, 'BODY_COMPOSITION', 73.2, 175.0, 23.9, 21.4, 31.8, 7, 1680, 84.5, 96.5, 0.88, 74, 124, 80, 'Đo ban đầu khi mới gia nhập trung tâm', v_coach_minh),
        (v_m_an, CURRENT_DATE - 36, 'BODY_COMPOSITION', 72.1, 175.0, 23.5, 20.1, 32.3, 7, 1695, 83.0, 96.0, 0.86, 71, 122, 78, 'Sau 3 tuần tập đều 4 buổi/tuần', v_coach_minh),
        (v_m_an, CURRENT_DATE - 18, 'BODY_COMPOSITION', 71.0, 175.0, 23.2, 19.0, 32.9, 6, 1715, 81.2, 95.5, 0.85, 68, 118, 76, 'Giảm mỡ bụng rõ rệt, sức bền tim mạch cải thiện', v_coach_nam),
        (v_m_an, CURRENT_DATE - 2,  'BODY_COMPOSITION', 70.2, 175.0, 22.9, 18.1, 33.4, 6, 1730, 79.8, 95.0, 0.84, 66, 116, 74, 'Tỷ lệ cơ tăng tốt, tiếp tục duy trì chế độ ăn hiện tại', v_coach_nam),

        -- Member Linh: 2 measurements
        (v_m_linh, CURRENT_DATE - 28, 'BODY_COMPOSITION', 53.5, 162.0, 20.4, 24.8, 21.5, 4, 1260, 68.5, 91.0, 0.75, 72, 112, 72, 'Đo đầu khóa Yoga', v_coach_hoa),
        (v_m_linh, CURRENT_DATE - 3,  'BODY_COMPOSITION', 52.8, 162.0, 20.1, 23.6, 22.0, 4, 1275, 67.0, 90.8, 0.74, 68, 110, 70, 'Tỷ lệ cơ cải thiện nhẹ, nhịp tim nghỉ ổn định', v_coach_hoa),

        -- Member Tuấn: 2 measurements
        (v_m_tuan, CURRENT_DATE - 24, 'BODY_COMPOSITION', 81.5, 173.0, 27.2, 26.2, 33.6, 10, 1740, 92.0, 100.0, 0.92, 78, 132, 84, 'Cần giảm mỡ nội tạng và theo dõi huyết áp', v_coach_nam),
        (v_m_tuan, CURRENT_DATE - 4,  'BODY_COMPOSITION', 79.8, 173.0, 26.7, 24.9, 33.9, 9,  1750, 90.0, 99.2,  0.91, 74, 126, 80, 'Giảm 1.7kg an toàn, huyết áp hạ về ngưỡng tốt', v_coach_nam),

        -- Member Khoa (minor 14y): 1 youth measurement
        (v_m_khoa, CURRENT_DATE - 7, 'TAPE_AND_SCALE', 52.0, 164.5, 19.2, NULL, NULL, NULL, NULL, 69.0, 84.0, 0.82, 76, 110, 70, 'Thể trạng phát triển cân đối theo lứa tuổi', v_coach_minh);

    -- =========================================================================
    -- 8.8 ANONYMOUS CLASS REVIEWS (>= 3 per finished class to pass min_reviews=3)
    -- =========================================================================
    INSERT INTO class_reviews (class_id, member_id, coach_id, class_rating, coach_rating, comment, created_at) VALUES
        -- Cầu Lông Cơ Bản K00 (Coach Minh: 4 reviews -> avg 4.75★)
        (v_cls_badm_fin, v_m_an,   v_coach_minh, 5, 5, 'HLV Minh sửa động tác cầm vợt và di chuyển rất kỹ, sân rộng và ánh sáng tốt.', NOW() - INTERVAL '2 days'),
        (v_cls_badm_fin, v_m_linh, v_coach_minh, 5, 5, 'Lớp học vui, không khí tích cực, sau 1 khóa đánh cầu chắc tay hơn hẳn.', NOW() - INTERVAL '2 days'),
        (v_cls_badm_fin, v_m_mai,  v_coach_minh, 4, 5, 'Giáo án rõ ràng, buổi cuối đấu tập đôi rất hào hứng.', NOW() - INTERVAL '1 day'),
        (v_cls_badm_fin, v_m_vy,   v_coach_minh, 5, 4, 'Cơ sở vật chất sạch sẽ, mong trung tâm mở thêm khung giờ tối thứ 3-5-7.', NOW() - INTERVAL '1 day'),

        -- Yoga Thư Giãn & Hồi Phục K00 (Coach Hoa: 3 reviews -> avg 5.0★)
        (v_cls_yoga_fin, v_m_linh, v_coach_hoa, 5, 5, 'Cô Hoa hướng dẫn hít thở nhẹ nhàng, giảm đau cổ vai gáy rõ sau tuần thứ 2.', NOW() - INTERVAL '1 day'),
        (v_cls_yoga_fin, v_m_mai,  v_coach_hoa, 5, 5, 'Phòng Studio yên tĩnh, mùi tinh dầu dễ chịu, rất đáng trải nghiệm.', NOW() - INTERVAL '1 day'),
        (v_cls_yoga_fin, v_m_vy,   v_coach_hoa, 5, 5, 'Tập sáng xong tinh thần tỉnh táo cả ngày, sẽ đăng ký tiếp lớp Yoga Căn Bản.', NOW() - INTERVAL '18 hours');

    -- =========================================================================
    -- 8.9 SUPPORT TICKETS (NEW, IN_PROGRESS, DONE across FACILITY/CLASS/PAYMENT)
    -- =========================================================================
    -- Ticket 1 (NEW - FACILITY): Coach Minh reports 2 broken floats in Swimming Pool B1
    INSERT INTO support_tickets (owner_id, created_by, category, title, content, room_id, equipment_id, status, created_at, updated_at)
    VALUES (
        v_coach_minh, v_coach_minh, 'FACILITY',
        'Báo hỏng 2 phao lưng tập bơi tại Hồ bơi B1',
        'Trong ca tập sáng nay phát hiện 2 phao lưng bị đứt dây khóa nhựa, đã tách riêng khỏi rổ dụng cụ. Đề nghị kiểm tra và thay mới trước tuần tới.',
        v_r_swim, v_eq_float, 'NEW', NOW() - INTERVAL '3 hours', NOW() - INTERVAL '3 hours'
    );

    -- Ticket 2 (NEW - CLASS): Member Tuấn asks about schedule note
    INSERT INTO support_tickets (owner_id, created_by, category, title, content, status, created_at, updated_at)
    VALUES (
        v_m_tuan, v_m_tuan, 'CLASS',
        'Hỏi về bảo lưu buổi học khi đi công tác tuần tới',
        'Chào trung tâm, thứ Tư tuần tới mình có lịch công tác đột xuất không thể tham gia lớp Bơi Ếch K01. Cho mình hỏi có được ghép tập bù vào ca khác không ạ?',
        'NEW', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '2 hours'
    );

    -- Ticket 3 (IN_PROGRESS - FACILITY): Coach Thảo reports badminton racket string at D1
    INSERT INTO support_tickets (owner_id, created_by, category, title, content, room_id, equipment_id, status, created_at, updated_at)
    VALUES (
        v_coach_thao, v_coach_thao, 'FACILITY',
        '1 vợt cầu lông cho mượn bị đứt cước tại Khu D1',
        'Vợt tập số 04 bị đứt cước ở giữa mặt vợt sau buổi tập tối qua, đã ghi chú và bàn giao về quầy thiết bị.',
        v_r_badm, v_eq_badm, 'IN_PROGRESS', NOW() - INTERVAL '1 day', NOW() - INTERVAL '18 hours'
    ) RETURNING id INTO v_tkt_id;

    INSERT INTO support_ticket_replies (ticket_id, author_id, content, status_after, created_at)
    VALUES (v_tkt_id, v_rec_lan, 'Lễ tân đã tiếp nhận vợt số 04 và chuyển bộ phận kỹ thuật đan lại cước, dự kiến hoàn tất trong chiều nay.', 'IN_PROGRESS', NOW() - INTERVAL '18 hours');

    -- Ticket 4 (DONE - PAYMENT): Member An requested e-receipt copy
    INSERT INTO support_tickets (owner_id, created_by, category, title, content, status, created_at, updated_at)
    VALUES (
        v_m_an, v_m_an, 'PAYMENT',
        'Xin hướng dẫn tải lại biên nhận gói Hội viên 1 Tháng',
        'Mình cần file PDF biên nhận BN202612-0001 để nộp hỗ trợ phúc lợi thể thao tại công ty.',
        'DONE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '4 days'
    ) RETURNING id INTO v_tkt_id;

    INSERT INTO support_ticket_replies (ticket_id, author_id, content, status_after, created_at)
    VALUES (v_tkt_id, v_rec_lan, 'Chào anh An, anh có thể vào mục Thanh toán & Biên nhận trong cổng Học viên và nhấn In/Xuất PDF ở biên nhận BN202612-0001. Quầy cũng đã gửi bản sao qua email cho anh.', 'DONE', NOW() - INTERVAL '4 days');

    -- =========================================================================
    -- 8.10 CHECK-INS (Last 7 days + 3 check-ins TODAY for live counters!)
    -- =========================================================================
    INSERT INTO check_ins (member_id, checked_in_at, recorded_by) VALUES
        (v_m_an,   NOW() - INTERVAL '6 days',  v_rec_lan),
        (v_m_linh, NOW() - INTERVAL '5 days',  v_rec_lan),
        (v_m_duc,  NOW() - INTERVAL '4 days',  v_rec_huy),
        (v_m_an,   NOW() - INTERVAL '3 days',  v_rec_lan),
        (v_m_tuan, NOW() - INTERVAL '2 days',  v_rec_huy),
        (v_m_mai,  NOW() - INTERVAL '1 day',   v_rec_lan),
        (v_m_an,   NOW() - INTERVAL '3 hours', v_rec_lan),
        (v_m_vy,   NOW() - INTERVAL '2 hours', v_rec_lan),
        (v_m_duc,  NOW() - INTERVAL '45 minutes', v_rec_lan);

    -- =========================================================================
    -- 8.11 NOTIFICATIONS (All 4 roles, unread + read, valid SPA links)
    -- =========================================================================
    INSERT INTO notifications (user_id, event_type, title, content, link, read_at, created_at) VALUES
        -- Manager
        (v_mgr, 'TICKET_CREATED', 'Phiếu báo hỏng thiết bị mới',
         'HLV Trần Quang Minh báo hỏng 2 phao lưng tập bơi tại Hồ bơi Trong nhà B1.',
         '/manager/tickets', NULL, NOW() - INTERVAL '3 hours'),
        (v_mgr, 'PAYMENT_CONFIRMED', 'Thu tiền mặt tại quầy',
         'Lễ tân Lê Thị Lan vừa thu 1.650.000đ cho đơn DH20260015 (Cầu Lông Nâng Cao K02).',
         '/manager/payments', NOW() - INTERVAL '20 minutes', NOW() - INTERVAL '30 minutes'),

        -- Receptionists
        (v_rec_lan, 'TICKET_CREATED', 'Phiếu hỗ trợ mới từ học viên',
         'Lê Minh Tuấn gửi câu hỏi về bảo lưu buổi học lớp Bơi Ếch Cơ Bản K01.',
         '/reception/tickets', NULL, NOW() - INTERVAL '2 hours'),
        (v_rec_lan, 'TICKET_CREATED', 'Phiếu báo hỏng thiết bị mới',
         'HLV Trần Quang Minh báo hỏng 2 phao lưng tập bơi tại Hồ bơi Trong nhà B1.',
         '/reception/tickets', NULL, NOW() - INTERVAL '3 hours'),

        -- Coaches
        (v_coach_minh, 'CLASS_REVIEW_MILESTONE', 'Lớp Cầu Lông Cơ Bản K00 đã có điểm đánh giá',
         'Lớp đã đạt đủ 4 lượt đánh giá ẩn danh từ học viên.',
         '/coach/sessions', NULL, NOW() - INTERVAL '1 day'),
        (v_coach_hoa, 'CLASS_REVIEW_MILESTONE', 'Lớp Yoga Thư Giãn & Hồi Phục K00 đã có điểm đánh giá',
         'Lớp đã đạt đủ 3 lượt đánh giá ẩn danh từ học viên.',
         '/coach/sessions', NULL, NOW() - INTERVAL '18 hours'),

        -- Members
        (v_m_an, 'COACH_MESSAGE', 'Bài tập mới từ HLV Trần Quang Minh',
         'Bài tập thở & giãn khớp vai trước buổi tập thứ Sáu (Lớp Bơi Ếch Cơ Bản K01).',
         '/member/my-classes', NULL, NOW() - INTERVAL '1 day'),
        (v_m_an, 'MEMBERSHIP_ADJUSTED', 'Cộng bù 5 ngày gói hội viên',
         'Gói Hội Viên 1 Tháng của bạn đã được cộng thêm 5 ngày do bảo trì khu vực tủ đồ.',
         '/member/memberships', NOW() - INTERVAL '3 days', NOW() - INTERVAL '4 days'),
        (v_m_tuan, 'MEMBERSHIP_EXPIRING', 'Gói hội viên sắp hết hạn sau 5 ngày',
         'Gói Hội Viên 1 Tháng của bạn sẽ hết hạn sau 5 ngày. Gia hạn nối tiếp để không gián đoạn lịch tập.',
         '/member/memberships', NULL, NOW() - INTERVAL '2 days'),
        (v_m_linh, 'COACH_MESSAGE', 'Thông báo từ HLV Nguyễn Thị Hoa',
         'Lưu ý chuẩn bị cho buổi tập mở vai tối thứ Năm (Lớp Yoga Căn Bản K01).',
         '/member/my-classes', NULL, NOW() - INTERVAL '10 hours');

    -- =========================================================================
    -- 8.12 AUDIT LOGS (Append-only operational trail for Manager G16)
    -- =========================================================================
    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, entity_code, old_values, new_values, reason, created_at) VALUES
        (v_mgr, 'CLASS_OPEN', 'CLASS', v_cls_swim::text, 'CL-' || v_cls_swim,
         '{"status":"DRAFT"}'::jsonb, '{"status":"IN_PROGRESS","capacity":12}'::jsonb,
         'Mở lớp Bơi Ếch Cơ Bản K01 đúng kế hoạch khai giảng', NOW() - INTERVAL '10 days'),
        (v_mgr, 'MEMBERSHIP_ADJUST', 'MEMBERSHIP', v_m_an::text, 'HV00001',
         '{"days_added":0}'::jsonb, '{"days_added":5}'::jsonb,
         'Cộng bù thời gian bảo trì khu vực tủ đồ tầng 1', NOW() - INTERVAL '4 days'),
        (v_rec_lan, 'PAYMENT_CASH_COLLECT', 'ORDER', 'DH20260006', 'DH20260006',
         '{"status":"PENDING"}'::jsonb, '{"status":"PAID","method":"CASH","amount":1350000}'::jsonb,
         'Thu tiền mặt Gói Hội Viên 3 Tháng tại quầy lễ tân', NOW() - INTERVAL '1 hour'),
        (v_rec_lan, 'PAYMENT_CASH_COLLECT', 'ORDER', 'DH20260015', 'DH20260015',
         '{"status":"PENDING"}'::jsonb, '{"status":"PAID","method":"CASH","amount":1650000}'::jsonb,
         'Thu tiền mặt học phí Cầu Lông Nâng Cao K02 tại quầy lễ tân', NOW() - INTERVAL '30 minutes');

END $$;

COMMIT;
