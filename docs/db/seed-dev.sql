-- =============================================================================
-- SCMS (Kinetra) – Detailed & Realistic Development Seed Data (PostgreSQL 17)
-- Target schema: docs/db/v1.6-2026-12-15/schema.sql (43 tables, 7 modules)
--
-- Design principles:
--   - Course names & syllabi are structured by training stages (Giai đoạn 1-3),
--     never hardcoding session numbers so standard_sessions remains freely editable.
--   - All enum strings match SCMS.Domain/Enums 100% (ONGOING, DONE, SCALE, etc.).
--   - Covers all 5 Flows end-to-end: normal + edge cases (minor <16, PAR-Q+ flag,
--     LOCKED & PENDING_ACTIVATION accounts, substitute & cancelled sessions,
--     almost-full OPEN class, CANCELLED class + AWAITING_CHOICE, NEEDS_REVIEW order,
--     refund record, ADJUSTMENT invoice, v1.5 automatic absences, 15 body metrics,
--     multi-version training plans, AI recommendations, multi-turn tickets, audits).
--   - Safe to re-run (idempotent). All demo accounts share password:
--       Kinetra@2026
-- =============================================================================

BEGIN;
SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';

-- -----------------------------------------------------------------------------
-- 0. Additional AI governance settings (idempotent, compatible with v1.5 schema)
-- -----------------------------------------------------------------------------
INSERT INTO system_settings (key, group_name, value, default_value, value_type, unit, description) VALUES
    ('ai.enabled',                      'AI',     'true', 'true', 'bool', NULL,        'Bật hoặc tắt chức năng gợi ý bài tập bằng AI toàn trung tâm'),
    ('ai.daily_limit_global',           'AI',     '100',  '100',  'int',  'lượt/ngày', 'Tổng số lượt gợi ý AI tối đa mỗi ngày của toàn trung tâm'),
    ('policy.member_cancel_refund_hours','Giờ quy định','24', '24', 'int', 'giờ',       'Số giờ tối thiểu trước buổi đầu tiên để hủy lớp đã thanh toán được hoàn 100%')
ON CONFLICT (key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 1. Core Users (1 Manager, 4 Coaches, 2 Receptionists, 10 Members)
--    Preserves all 6 core E2E accounts (manager, coach.minh, coach.hoa,
--    reception.lan, member.an [HV00001], member.linh [HV00002]).
-- -----------------------------------------------------------------------------
UPDATE users
SET full_name            = 'Nguyễn Hoàng Nam',
    phone                = '0901000001',
    password_hash        = 'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==',
    must_change_password = FALSE,
    status               = 'ACTIVE',
    last_login_at        = NOW() - INTERVAL '2 hours',
    updated_at           = NOW()
WHERE LOWER(BTRIM(email)) = 'manager@kinetra.local';

INSERT INTO users (email, password_hash, full_name, phone, role_id, status, must_change_password, lock_reason, last_login_at, created_by)
SELECT v.email,
       CASE WHEN v.status = 'PENDING_ACTIVATION' THEN NULL ELSE 'AQAAAAIAAzRQAAAAEFNDTVNEZXZTZWVkU2FsdCF4RbrwlbKIfEaOsVfJ0vyAQ7dwkfSfQPeGbje3gmhUoQ==' END,
       v.full_name,
       v.phone,
       v.role_id,
       v.status,
       FALSE,
       v.lock_reason,
       v.last_login_at,
       1
FROM (VALUES
    -- Coaches (role_id = 2)
    ('coach.minh@kinetra.local',    'Trần Quang Minh',  '0901000002', 2, 'ACTIVE', NULL, NOW() - INTERVAL '3 hours'),
    ('coach.hoa@kinetra.local',     'Nguyễn Thị Hoa',   '0901000003', 2, 'ACTIVE', NULL, NOW() - INTERVAL '5 hours'),
    ('coach.nam@kinetra.local',     'Võ Thành Nam',     '0901000007', 2, 'ACTIVE', NULL, NOW() - INTERVAL '4 hours'),
    ('coach.thao@kinetra.local',    'Đỗ Phương Thảo',   '0901000008', 2, 'ACTIVE', NULL, NOW() - INTERVAL '1 day'),
    -- Receptionists (role_id = 4)
    ('reception.lan@kinetra.local', 'Lê Thị Lan',       '0901000004', 4, 'ACTIVE', NULL, NOW() - INTERVAL '1 hour'),
    ('reception.huy@kinetra.local', 'Đặng Quang Huy',   '0901000009', 4, 'ACTIVE', NULL, NOW() - INTERVAL '14 hours'),
    -- Members (role_id = 3)
    ('member.an@kinetra.local',     'Nguyễn Văn An',    '0901000005', 3, 'ACTIVE', NULL, NOW() - INTERVAL '2 hours'),
    ('member.linh@kinetra.local',   'Phạm Thùy Linh',   '0901000006', 3, 'ACTIVE', NULL, NOW() - INTERVAL '6 hours'),
    ('member.khoa@kinetra.local',   'Trần Đăng Khoa',   '0901000010', 3, 'ACTIVE', NULL, NOW() - INTERVAL '1 day'),
    ('member.tuan@kinetra.local',   'Lê Minh Tuấn',     '0901000011', 3, 'ACTIVE', NULL, NOW() - INTERVAL '3 hours'),
    ('member.mai@kinetra.local',    'Hoàng Ngọc Mai',   '0901000012', 3, 'ACTIVE', NULL, NOW() - INTERVAL '8 hours'),
    ('member.hung@kinetra.local',   'Bùi Quốc Hùng',    '0901000013', 3, 'ACTIVE', NULL, NOW() - INTERVAL '1 hour'),
    ('member.vy@kinetra.local',     'Nguyễn Khánh Vy',  '0901000014', 3, 'ACTIVE', NULL, NOW() - INTERVAL '2 hours'),
    ('member.duc@kinetra.local',    'Phan Trung Đức',   '0901000015', 3, 'ACTIVE', NULL, NOW() - INTERVAL '45 minutes'),
    ('member.phuc@kinetra.local',   'Ngô Gia Phúc',     '0901000016', 3, 'LOCKED', 'Tạm khóa tài khoản theo đề nghị của học viên trong thời gian đi công tác nước ngoài 2 tháng.', NOW() - INTERVAL '15 days'),
    ('member.chi@kinetra.local',    'Vũ Ngọc Chi',      '0901000017', 3, 'PENDING_ACTIVATION', NULL, NULL)
) AS v(email, full_name, phone, role_id, status, lock_reason, last_login_at)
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
     'Cựu vận động viên bơi lội tuyến thành phố, hơn 7 năm trực tiếp đứng lớp bơi kỹ thuật và cầu lông phong trào cho người đi làm, học sinh và người mới sợ nước. Chú trọng cảm giác nước, nhịp thở tự nhiên và phòng tránh chấn thương vai.',
     7,
     'Bơi ếch, Bơi sải, Cầu lông kỹ thuật nền tảng & đánh đôi',
     ARRAY['Chứng chỉ HLV Bơi lội Cấp 2 – Liên đoàn Thể thao Dưới nước Việt Nam', 'Chứng chỉ Cứu hộ Hồ bơi & Sơ cấp cứu Hội Chữ thập đỏ', 'Chứng chỉ HLV Cầu lông BWF Level 1']),
    ('coach.hoa@kinetra.local',
     'Chuyên đào tạo Hatha Yoga, Vinyasa cơ bản và Yoga phục hồi cột sống cho nhân viên văn phòng. Phương pháp giảng dạy tập trung điều chỉnh định tuyến khớp, kiểm soát hơi thở sâu và giải phóng căng cứng vai gáy – thắt lưng.',
     6,
     'Hatha Yoga, Vinyasa nền tảng, Yoga Phục hồi cột sống & giãn cơ',
     ARRAY['Yoga Alliance RYT-500', 'Chứng chỉ Yoga Trị liệu & Phục hồi chức năng cột sống', 'Chứng chỉ Sơ cấp cứu Thể thao cơ bản']),
    ('coach.nam@kinetra.local',
     'Huấn luyện viên sức mạnh và bóng rổ với 8 năm kinh nghiệm xây dựng nền tảng kỹ thuật tạ tự do (Squat, Hinge, Press, Pull) và phát triển thể chất cho thanh thiếu niên. Có kinh nghiệm điều chỉnh giáo án an toàn cho học viên từng chấn thương gối.',
     8,
     'Sức mạnh nền tảng, Tăng cơ giảm mỡ, Bóng rổ, Bóng chuyền',
     ARRAY['NASM Certified Personal Trainer (CPT)', 'Chứng chỉ HLV Bóng rổ Cấp Quốc gia', 'Chứng chỉ Dinh dưỡng Thể thao Ứng dụng']),
    ('coach.thao@kinetra.local',
     'Huấn luyện viên Tennis và Bóng bàn với 5 năm dẫn dắt các lớp nhập môn và trung cấp. Tập trung rèn cảm giác bóng, cách cầm vợt đúng chuẩn sinh cơ học, bộ chân di chuyển nhanh và tư duy xử lý tình huống trong set đấu giao hữu.',
     5,
     'Tennis cơ bản & trung cấp, Bóng bàn kỹ thuật & giao bóng xoáy',
     ARRAY['ITF Coaching Beginner & Intermediate Players (Level 1)', 'Chứng chỉ HLV Bóng bàn Quốc gia Cấp 2'])
) AS v(email, bio, years_experience, specialties, certifications)
JOIN users u ON LOWER(BTRIM(u.email)) = LOWER(BTRIM(v.email))
ON CONFLICT (user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 1.2 Member Profiles (9-element PAR-Q+ per FR-1.24; Q8 index 7 = null for non-FEMALE)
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
     'Giảm tỷ lệ mỡ cơ thể xuống dưới 16%, hoàn thiện kỹ thuật bơi ếch 50m liên tục và duy trì sức bền tim mạch ổn định.',
     NULL,
     '[false,false,false,false,false,false,false,null,false]', FALSE, NULL,
     'Nguyễn Văn Bình', '0909111222', TRUE),
    ('member.linh@kinetra.local', 'HV00002', DATE '2001-09-22', 'FEMALE',
     'Cải thiện biên độ mở khớp vai, giảm đau mỏi cổ vai gáy do ngồi máy tính kéo dài và giữ vóc dáng săn chắc.',
     NULL,
     '[false,false,false,false,false,false,false,false,false]', FALSE, NULL,
     'Phạm Minh Châu', '0909333444', TRUE),
    ('member.khoa@kinetra.local', 'HV00003', DATE '2012-03-18', 'MALE',
     'Phát triển thể chất và chiều cao tự nhiên, nắm vững kỹ năng bơi an toàn và kỹ thuật bóng rổ cơ bản.',
     NULL,
     '[false,false,false,false,false,false,false,null,false]', FALSE, NULL,
     'Trần Văn Hùng (Phụ huynh)', '0918234567', TRUE),
    ('member.tuan@kinetra.local', 'HV00004', DATE '1992-07-11', 'MALE',
     'Tăng sức mạnh nhóm cơ đùi trước – gân kheo để bảo vệ khớp gối phải, giảm 4kg mỡ nội tạng an toàn.',
     'Tiền sử giãn dây chằng chéo trước gối phải (2024): tránh bật nhảy cường độ cao, tránh xoay gối đột ngột và không squat sâu quá 90 độ.',
     '[false,false,false,false,true,false,false,null,false]', TRUE,
     'Đã tái khám bác sĩ chuyên khoa chấn thương chỉnh hình; được phép tập bơi, bóng bàn và tập tạ tải nhẹ có kiểm soát biên độ gối.',
     'Lê Thị Thu Hà', '0912456789', TRUE),
    ('member.mai@kinetra.local',  'HV00005', DATE '2004-11-05', 'FEMALE',
     'Xây dựng thể lực nền, làm chủ kỹ thuật Forehand/Backhand Tennis và duy trì đều đặn 4 buổi vận động mỗi tuần.',
     NULL,
     '[false,false,false,false,false,false,false,false,false]', FALSE, NULL,
     'Hoàng Quốc Bảo', '0987654321', TRUE),
    ('member.hung@kinetra.local', 'HV00006', DATE '1996-01-27', 'MALE',
     'Nâng cao kỹ thuật đánh đôi cầu lông và làm quen Tennis để thi đấu giao hữu cuối tuần.',
     NULL,
     '[false,false,false,false,false,false,false,null,false]', FALSE, NULL,
     'Bùi Thị Nga', '0938112233', FALSE),
    ('member.vy@kinetra.local',   'HV00007', DATE '1999-08-19', 'FEMALE',
     'Săn chắc cơ thân dưới, cải thiện tư thế cột sống thẳng và thư giãn tinh thần sau giờ làm việc.',
     NULL,
     '[false,false,false,false,false,false,false,false,false]', FALSE, NULL,
     'Nguyễn Quốc Khánh', '0977223344', TRUE),
    ('member.duc@kinetra.local',  'HV00008', DATE '1994-12-03', 'MALE',
     'Tăng khối lượng cơ nạc, cải thiện sức bật khi lên rổ và bơi đường dài không hụt hơi.',
     NULL,
     '[false,false,false,false,false,false,false,null,false]', FALSE, NULL,
     'Phan Thị Mỹ Hạnh', '0966554433', TRUE),
    ('member.phuc@kinetra.local', 'HV00009', DATE '1995-04-20', 'MALE',
     'Duy trì thể lực tổng quát và giảm căng thẳng công việc.',
     NULL,
     '[false,false,false,false,false,false,false,null,false]', FALSE, NULL,
     'Ngô Thị Lan Anh', '0908776655', FALSE),
    ('member.chi@kinetra.local',  'HV00010', DATE '2000-06-12', 'FEMALE',
     'Làm quen bộ môn Yoga và tăng độ dẻo dai cơ thể.',
     NULL,
     '[false,false,false,false,false,false,false,false,false]', FALSE, NULL,
     'Vũ Minh Quang', '0919887766', TRUE)
) AS v(email, code, dob, gender, goal, injury, health_answers, has_flag, health_note, em_name, em_phone, ai_consent)
JOIN users u ON LOWER(BTRIM(u.email)) = LOWER(BTRIM(v.email))
ON CONFLICT (user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Sports (8 core sports)
-- -----------------------------------------------------------------------------
INSERT INTO sports (name, description, status)
SELECT v.name, v.description, 'ACTIVE'
FROM (VALUES
    ('Yoga',           'Hệ thống bài tập kết hợp tư thế (Asana), hơi thở (Pranayama) và thư giãn giúp tăng độ dẻo dai khớp, ổn định cột sống và cân bằng tinh thần.'),
    ('Bơi lội',        'Đào tạo kỹ thuật bơi ếch, bơi sải, kiểm soát hơi thở dưới nước và sức bền tim mạch trong hồ bơi trong nhà 25m bốn làn tiêu chuẩn.'),
    ('Bóng rổ',        'Phát triển kỹ năng dẫn bóng, chuyền bắt, ném rổ, bộ chân phòng thủ và phối hợp chiến thuật đồng đội trên sân sàn gỗ trong nhà.'),
    ('Bóng chuyền',    'Rèn luyện kỹ thuật đệm bóng bước 1, chuyền hai, phát bóng qua lưới, bật nhảy đập bóng và di chuyển xoay vòng đội hình.'),
    ('Bóng bàn',       'Phát triển phản xạ tay – mắt, cảm giác xoáy bóng, kỹ thuật đôi công thuận tay/trái tay và chiến thuật giao bóng thi đấu.'),
    ('Tennis',         'Huấn luyện bài bản Forehand, Backhand, Volley, giao bóng và bộ chân tách bước trên mặt sân cứng Acrylic ngoài trời có đèn LED.'),
    ('Gym & Thể hình', 'Xây dựng nền tảng sức mạnh cơ bắp, chỉnh chuẩn kỹ thuật tạ tự do – máy kháng lực và kiểm soát tỷ lệ mỡ cơ thể an toàn.'),
    ('Cầu lông',       'Kỹ thuật cầm vợt, bộ chân di chuyển 6 góc sân, phông cầu, bỏ nhỏ, đập cầu và phối hợp công – thủ trong đánh đơn lẫn đánh đôi.')
) AS v(name, description)
WHERE NOT EXISTS (
    SELECT 1 FROM sports s WHERE LOWER(BTRIM(s.name)) = LOWER(BTRIM(v.name)) AND s.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 3. Equipment (10 realistic items)
-- -----------------------------------------------------------------------------
INSERT INTO equipment (name, group_name, unit)
SELECT v.name, v.group_name, u.name
FROM (VALUES
    ('Thảm tập Yoga TPE 6mm chống trượt', 'TRAINING_ACCESSORY',     'Tấm'),
    ('Gạch hỗ trợ định tuyến Yoga EVA',   'TRAINING_ACCESSORY',     'Cặp'),
    ('Phao lưng & ván tập bơi EVA',       'AQUATIC_EQUIPMENT',  'Bộ'),
    ('Bóng rổ da tổng hợp chuẩn số 7',    'SPORT_EQUIPMENT',     'Quả'),
    ('Bóng chuyền da mềm tiêu chuẩn',     'SPORT_EQUIPMENT',     'Quả'),
    ('Vợt tập & ống cầu lông tiêu chuẩn', 'SPORT_EQUIPMENT', 'Bộ'),
    ('Bàn & bộ lưới bóng bàn thi đấu',    'SPORT_EQUIPMENT', 'Bộ'),
    ('Vợt Tennis tập & giỏ bóng áp suất', 'SPORT_EQUIPMENT',   'Bộ'),
    ('Dây kháng lực tập bổ trợ (Mini Band)', 'TRAINING_ACCESSORY', 'Sợi'),
    ('Thanh đòn Olympic 20kg & bánh tạ',  'WEIGHT',     'Bộ'),
    ('Tạ đơn lục giác bọc cao su 2–30kg', 'WEIGHT',     'Cặp')
) AS v(name, group_name, unit)
JOIN equipment_units u ON lower(u.name) = lower(v.unit)
WHERE NOT EXISTS (
    SELECT 1 FROM equipment e WHERE LOWER(BTRIM(e.name)) = LOWER(BTRIM(v.name)) AND e.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 4. Rooms + Room-Sports + Room-Equipment
-- -----------------------------------------------------------------------------
INSERT INTO rooms (name, room_type, capacity, area_m2, location, description, status)
SELECT v.name, v.room_type, v.capacity, v.area_m2, v.location, v.description, 'ACTIVE'
FROM (VALUES
    ('Studio Yoga A1',             'Phòng Studio',   20,  85.00, 'Tầng 2 - Khu A',    'Sàn gỗ chống trượt cách âm, ánh sáng tự nhiên dịu nhẹ, hệ thống gương toàn thân và điều hòa chạy êm.'),
    ('Hồ bơi Trong nhà B1',        'Hồ bơi 25m',     25, 312.50, 'Tầng 1 - Khu B',    'Hồ bơi 4 làn tiêu chuẩn 25m, độ sâu phân vùng 1.2m–1.8m, hệ thống lọc nước tuần hoàn tự động kiểm soát Clo.'),
    ('Sân Đa năng C1',             'Sân trong nhà',  30, 420.00, 'Tầng 1 - Khu C',    'Sân sàn gỗ giảm chấn đạt chuẩn thi đấu bóng rổ và bóng chuyền, trần cao 9m, hệ thống bảng rổ và trụ lưới di động.'),
    ('Khu Bóng bàn & Cầu lông D1', 'Sân trong nhà',  24, 280.00, 'Tầng 2 - Khu D',    'Gồm 4 sân cầu lông trải thảm PVC chuyên dụng chống trơn trượt và 4 bàn bóng bàn có vách ngăn tiêu chuẩn.'),
    ('Sân Tennis Ngoài trời E1',   'Sân ngoài trời', 16, 650.00, 'Khu E - Sân ngoài', 'Mặt sân cứng phủ Acrylic 5 lớp độ nảy ổn định, lưới chắn gió quanh sân và dàn đèn LED chống chói phục vụ ca tối.'),
    ('Phòng Gym & Sức mạnh G1',    'Phòng Gym',      25, 220.00, 'Tầng 2 - Khu G',    'Trang bị 4 khung Power Rack, sàn cao su chống rung cho Deadlift, ghế đẩy ngực đa góc, giàn kéo cáp và khu tạ rời đầy đủ.')
) AS v(name, room_type, capacity, area_m2, location, description)
WHERE NOT EXISTS (
    SELECT 1 FROM rooms r WHERE LOWER(BTRIM(r.name)) = LOWER(BTRIM(v.name))
);

INSERT INTO coach_sports (coach_id, sport_id)
SELECT u.id, s.id
FROM (VALUES
    ('coach.minh@kinetra.local', 'Bơi lội'),
    ('coach.minh@kinetra.local', 'Cầu lông'),
    ('coach.minh@kinetra.local', 'Bóng chuyền'),
    ('coach.hoa@kinetra.local', 'Yoga'),
    ('coach.nam@kinetra.local', 'Gym & Thể hình'),
    ('coach.nam@kinetra.local', 'Bóng rổ'),
    ('coach.nam@kinetra.local', 'Bơi lội'),
    ('coach.nam@kinetra.local', 'Bóng chuyền'),
    ('coach.thao@kinetra.local', 'Tennis'),
    ('coach.thao@kinetra.local', 'Bóng bàn')
) AS m(email, sport_name)
JOIN users u ON u.email = m.email
JOIN sports s ON s.name = m.sport_name AND s.deleted_at IS NULL
ON CONFLICT DO NOTHING;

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
    ('Studio Yoga A1',             'Thảm tập Yoga TPE 6mm chống trượt', 25, 0),
    ('Studio Yoga A1',             'Gạch hỗ trợ định tuyến Yoga EVA',   20, 0),
    ('Hồ bơi Trong nhà B1',        'Phao lưng & ván tập bơi EVA',       30, 2),
    ('Sân Đa năng C1',             'Bóng rổ da tổng hợp chuẩn số 7',    15, 0),
    ('Sân Đa năng C1',             'Bóng chuyền da mềm tiêu chuẩn',     15, 0),
    ('Khu Bóng bàn & Cầu lông D1', 'Vợt tập & ống cầu lông tiêu chuẩn', 20, 1),
    ('Khu Bóng bàn & Cầu lông D1', 'Bàn & bộ lưới bóng bàn thi đấu',     4, 0),
    ('Sân Tennis Ngoài trời E1',   'Vợt Tennis tập & giỏ bóng áp suất', 12, 0),
    ('Phòng Gym & Sức mạnh G1',    'Thanh đòn Olympic 20kg & bánh tạ',  12, 0),
    ('Phòng Gym & Sức mạnh G1',    'Tạ đơn lục giác bọc cao su 2–30kg', 16, 0)
) AS m(room_name, eq_name, total_qty, broken_qty)
JOIN rooms r ON LOWER(BTRIM(r.name)) = LOWER(BTRIM(m.room_name))
JOIN equipment e ON LOWER(BTRIM(e.name)) = LOWER(BTRIM(m.eq_name)) AND e.deleted_at IS NULL
ON CONFLICT (room_id, equipment_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. Courses (10 detailed courses — structured by Giai đoạn 1-3, NO hardcoded
--    session numbers in names or syllabi so standard_sessions can be edited freely!)
-- -----------------------------------------------------------------------------
INSERT INTO courses (sport_id, name, level, standard_sessions, min_capacity, learning_outcome, syllabus, status)
SELECT s.id, v.course_name, v.level, v.sessions, v.min_cap, v.outcome, v.syllabus, 'ACTIVE'
FROM (VALUES
    ('Yoga', 'Yoga Căn Bản', 'BASIC', 12, 5,
     'Thực hiện đúng định tuyến nhóm tư thế đứng, ngồi, thăng bằng cơ bản; làm chủ kỹ thuật hít thở bụng sâu (Pranayama) và tự tập chuỗi khởi động – giãn cơ an toàn.',
     E'Giai đoạn 1 – Nền tảng hơi thở & mở khớp: Làm quen hơi thở bụng 3 phần, giải phóng khớp cổ – vai – cột sống – hông và nắm nguyên tắc bảo vệ khớp gối, cổ tay.\nGiai đoạn 2 – Chuỗi tư thế đứng & thăng bằng: Thực hành chuỗi Chào Mặt Trời biến thể, nhóm tư thế Chiến Binh, Tam Giác, Cái Cây giúp tăng sức mạnh thân dưới và sự tập trung.\nGiai đoạn 3 – Tư thế ngồi, giãn sâu & hoàn thiện chuỗi: Kết hợp vặn xoắn nhẹ, gập người an toàn, thư giãn sâu Savasana và ghép thành chuỗi thực hành liền mạch.'),
    ('Yoga', 'Yoga Thư Giãn & Phục Hồi Cột Sống', 'BASIC', 8, 4,
     'Giải tỏa tình trạng co cứng cổ vai gáy, giảm áp lực vùng thắt lưng do ngồi lâu và nắm vững kỹ thuật thả lỏng hệ thần kinh kết hợp dụng cụ hỗ trợ (gạch, dây).',
     E'Giai đoạn 1 – Giải phóng vùng cổ vai gáy: Tập trung các động tác mở lồng ngực, xoay khớp vai chậm kết hợp hơi thở kéo dài thì thở ra.\nGiai đoạn 2 – Ổn định lõi & giải áp thắt lưng: Kích hoạt nhóm cơ bụng sâu, mở cơ gập hông và kéo giãn chuỗi cơ mặt sau đùi với gạch Yoga.\nGiai đoạn 3 – Phục hồi sâu (Restorative): Thực hành các tư thế giữ lâu có điểm tựa giúp điều hòa nhịp tim, cải thiện giấc ngủ và phục hồi cơ bắp.'),
    ('Bơi lội', 'Bơi Ếch Cơ Bản', 'BASIC', 12, 4,
     'Hết sợ nước, kiểm soát nhịp thở dưới nước tự nhiên, nổi thả lỏng cân bằng và bơi ếch liên tục tối thiểu 25m đúng kỹ thuật phối hợp tay – chân – thở.',
     E'Giai đoạn 1 – Làm quen nước & kiểm soát hơi thở: Tập thở bong bóng bằng mũi dưới nước, nổi sấp/ngửa thả lỏng, đứng dậy an toàn và kỹ thuật đạp thành hồ lướt nước thẳng thân.\nGiai đoạn 2 – Kỹ thuật chân ếch & quạt tay độc lập: Rèn động tác co gót – bẻ bàn chân – đạp vòng cung với ván bơi; tập động tác quạt tay trái tim kết hợp nhô đầu lấy hơi.\nGiai đoạn 3 – Phối hợp toàn diện & lướt nước: Ghép chuẩn nhịp Quạt tay hít vào → Co chân → Đạp chân lướt nước 2 giây, nâng dần quãng đường bơi liên tục và kỹ năng xoay đầu hồ.'),
    ('Bóng rổ', 'Bóng Rổ Nền Tảng', 'BASIC', 12, 6,
     'Nắm vững tư thế phòng thủ ba đe dọa (Triple Threat), dẫn bóng kiểm soát bằng cả hai tay, chuyền ngực – chuyền đập đất chuẩn xác và lên rổ 2 bước đúng luật.',
     E'Giai đoạn 1 – Bộ chân & cảm giác bóng: Rèn tư thế đứng chuẩn, bước trượt phòng thủ, dẫn bóng tại chỗ và di chuyển đổi hướng không nhìn bóng.\nGiai đoạn 2 – Chuyền bắt & kỹ thuật ném rổ cơ bản: Thực hành chuyền ngực, chuyền đập đất, kỹ thuật đặt tay ném bảng tầm gần và lên rổ 2 bước thuận tay.\nGiai đoạn 3 – Phối hợp nhóm & đấu tập thực chiến: Áp dụng chạy chỗ không bóng, yểm trợ đơn giản (Screen) và thi đấu nửa sân 3v3 có chỉnh sửa chiến thuật.'),
    ('Bóng chuyền', 'Bóng Chuyền Cơ Bản', 'BASIC', 12, 6,
     'Thực hiện ổn định kỹ thuật đệm bóng bước 1, chuyền bóng cao tay đúng điểm tiếp xúc, phát bóng thấp tay qua lưới và hiểu rõ vị trí xoay vòng đội hình.',
     E'Giai đoạn 1 – Tư thế chuẩn bị & đệm bóng: Luyện bộ chân di chuyển ngắn, khóa khớp khuỷu và đệm bóng ổn định về đúng mục tiêu chuyền hai.\nGiai đoạn 2 – Chuyền cao tay & phát bóng: Rèn hình bàn tay chuyền bóng mềm mại, phát bóng thấp tay qua lưới đều đặn và xử lý bóng sát lưới.\nGiai đoạn 3 – Phối hợp bước 1–2–3 & thi đấu tập: Ghép chuỗi đỡ bước 1 – chuyền hai – đưa bóng qua sân, nắm luật xoay vòng 6 vị trí và đấu tập nội bộ.'),
    ('Bóng bàn', 'Bóng Bàn Nhập Môn', 'BASIC', 12, 4,
     'Cầm vợt đúng chuẩn sinh cơ học, thực hiện đôi công thuận tay – trái tay liên tục ổn định, giao bóng đúng luật và di chuyển bước ngang linh hoạt quanh bàn.',
     E'Giai đoạn 1 – Cầm vợt & cảm giác bóng: Làm quen cách cầm vợt ngang (Shakehand), tư thế đứng hạ trọng tâm, tâng bóng kiểm soát mặt vợt và góc tiếp xúc.\nGiai đoạn 2 – Đôi công thuận tay & trái tay: Xây dựng quỹ đạo vung tay ổn định, rèn đánh đều thuận tay (Forehand Drive), đẩy trái tay (Backhand Push/Drive) và bước di chuyển ngang.\nGiai đoạn 3 – Giao bóng cơ bản & thi đấu tính điểm: Tập giao bóng xoáy xuống/xoáy ngang hợp lệ, đỡ giao bóng cơ bản và đánh set 11 điểm theo luật chuẩn.'),
    ('Tennis', 'Tennis Cơ Bản', 'BASIC', 12, 4,
     'Thực hiện đúng kỹ thuật đánh thuận tay (Forehand), trái tay (Backhand), bắt lưới (Volley), giao bóng cơ bản vào ô và duy trì loạt đánh qua lại (Rally) cuối sân.',
     E'Giai đoạn 1 – Cầm vợt, cảm giác bóng & Forehand: Nắm cách cầm vợt Eastern/Semi-Western, tư thế sẵn sàng tách bước (Split Step) và hoàn thiện động tác vung vợt Forehand.\nGiai đoạn 2 – Backhand & di chuyển cuối sân: Rèn cú đánh trái tay hai tay chắc chắn, điều chỉnh khoảng cách đón bóng và đánh luân phiên hai biên.\nGiai đoạn 3 – Volley, giao bóng & áp dụng trận đấu: Học động tác bắt lưới gọn gàng, giao bóng cơ bản ổn định tỷ lệ vào sân và hiểu cách tính điểm game/set.'),
    ('Gym & Thể hình', 'Sức Mạnh Nền Tảng', 'BASIC', 12, 4,
     'Thực hiện chuẩn kỹ thuật các bài tập đa khớp cốt lõi (Squat, Hinge/Deadlift, Push, Pull), biết khởi động chuyên biệt, hít thở gồng lõi (Bracing) và tự kiểm soát mức tạ an toàn.',
     E'Giai đoạn 1 – Khởi động khớp, gồng lõi & chuyển động cơ bản: Kiểm tra biên độ vận động, học kỹ thuật hít thở siết Core, Bodyweight Squat, Hip Hinge và kiểm soát xương bả vai.\nGiai đoạn 2 – Kỹ thuật tạ tự do với thanh đòn & tạ đơn: Hướng dẫn chi tiết Goblet/Back Squat, Dumbbell/Barbell Bench Press, Romanian Deadlift và bài kéo lưng cân bằng.\nGiai đoạn 3 – Tăng tiến tải trọng & tự lập lịch tập: Áp dụng nguyên tắc tăng tải an toàn (Progressive Overload), cách đánh giá mức gắng sức RPE và tự xây dựng lịch tập tuần cá nhân.'),
    ('Cầu lông', 'Cầu Lông Cơ Bản', 'BASIC', 12, 4,
     'Cầm vợt chuẩn thuận tay – trái tay, giao cầu thấp/cao tay đúng luật, di chuyển 6 góc sân nhẹ nhàng và đánh phông cầu sâu cuối sân không mỏi cổ tay.',
     E'Giai đoạn 1 – Cầm vợt, cảm giác cầu & bộ chân cơ bản: Tập chuyển đổi nhanh cách cầm vợt Forehand/Backhand, tâng cầu kiểm soát lực và bước di chuyển ngang – tiến – lùi.\nGiai đoạn 2 – Phông cầu, giao cầu & bỏ nhỏ: Hoàn thiện kỹ thuật xoay vai phông cầu cao sâu, giao cầu thuận/trái tay chính xác và cảm giác bỏ nhỏ sát lưới.\nGiai đoạn 3 – Đập cầu cơ bản & đánh đôi nhập môn: Học tư thế bật nhảy nhẹ đập cầu, phòng thủ đẩy cầu dài và hiểu cách đứng công – thủ cơ bản trong đánh đôi.'),
    ('Cầu lông', 'Cầu Lông Nâng Cao', 'INTERMEDIATE', 12, 4,
     'Làm chủ kỹ thuật chém cầu, đập cầu có điểm rơi, phòng thủ phản tạt nhanh và vận hành nhịp nhàng chiến thuật xoay vòng công – thủ trong thi đấu đánh đôi.',
     E'Giai đoạn 1 – Tốc độ bộ chân & phòng thủ phản tạt: Nâng tốc độ xuất phát bước tách, cải thiện phản xạ đỡ đập cầu chéo sân và điều cầu thoát thế bị động.\nGiai đoạn 2 – Tấn công đa dạng & kiểm soát lưới: Kết hợp phông – chém – đập tạo đột biến, kỹ thuật gài lưới xoáy và bắt cầu trên lưới dứt điểm.\nGiai đoạn 3 – Chiến thuật đánh đôi & đấu giải nội bộ: Thực hành xoay vòng chuyển trạng thái công – thủ, đọc hướng đánh của đối thủ và thi đấu tính điểm 21.')
) AS v(sport_name, course_name, level, sessions, min_cap, outcome, syllabus)
JOIN sports s ON LOWER(BTRIM(s.name)) = LOWER(BTRIM(v.sport_name)) AND s.deleted_at IS NULL
WHERE NOT EXISTS (
    SELECT 1 FROM courses c WHERE LOWER(BTRIM(c.name)) = LOWER(BTRIM(v.course_name)) AND c.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 6. Membership Plans (3 standard tiers — benefits-focused, editable duration/price)
-- -----------------------------------------------------------------------------
INSERT INTO membership_plans (name, price, duration_days, description, is_on_sale)
SELECT v.name, v.price, v.days, v.description, TRUE
FROM (VALUES
    ('Gói thành viên 1 Tháng', 500000,  30,  'Quyền sử dụng toàn bộ khu vực tập tự do (Gym, Cardio, giãn cơ), tủ đồ cá nhân khóa từ và khu phòng tắm nóng lạnh trong suốt thời hạn gói.'),
    ('Gói thành viên 3 Tháng', 1350000, 90,  'Phù hợp cho hội viên duy trì thói quen vận động định kỳ. Bao gồm toàn bộ khu vực tập tự do, tủ đồ cá nhân và đo chỉ số cơ thể định kỳ tại trung tâm.'),
    ('Gói thành viên 6 Tháng', 2400000, 180, 'Lựa chọn tối ưu chi phí cho hội viên gắn bó dài hạn. Bao gồm toàn bộ tiện ích tập tự do, ưu tiên đặt lịch đo thành phần cơ thể chuyên sâu và tư vấn thể trạng ban đầu.')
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
       'Bảo trì định kỳ hệ thống lọc tuần hoàn, vệ sinh thành hồ và kiểm định chất lượng nước',
       'ACTIVE',
       1
FROM rooms r
WHERE r.name = 'Hồ bơi Trong nhà B1'
  AND NOT EXISTS (
      SELECT 1 FROM room_closures rc WHERE rc.room_id = r.id AND rc.note LIKE 'Bảo trì định kỳ hệ thống lọc%'
  );

INSERT INTO room_closures (room_id, starts_at, ends_at, closure_type, note, status, created_by)
SELECT r.id,
       (CURRENT_DATE + 25 + TIME '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (CURRENT_DATE + 25 + TIME '12:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       'EVENT',
       'Tổ chức giải giao hữu Bóng rổ nội bộ Kinetra Cup quý IV',
       'ACTIVE',
       1
FROM rooms r
WHERE r.name = 'Sân Đa năng C1'
  AND NOT EXISTS (
      SELECT 1 FROM room_closures rc WHERE rc.room_id = r.id AND rc.note LIKE 'Tổ chức giải giao hữu%'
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
-- 8. Full Operational Dataset across Flows 1-5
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
    v_m_phuc INT;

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
    v_cls_vb_am    INT;
    v_cls_cancel   INT;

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
    v_s_bask_1  INT;
    v_s_ten_1   INT;

    -- Working variables
    v_mem_id  INT;
    v_enr_id  INT;
    v_ord_id  INT;
    v_pay_id  INT;
    v_inv_id  INT;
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
    SELECT id INTO v_m_phuc FROM users WHERE email = 'member.phuc@kinetra.local';

    -- Look up rooms & equipment
    SELECT id INTO v_r_yoga   FROM rooms WHERE name = 'Studio Yoga A1';
    SELECT id INTO v_r_swim   FROM rooms WHERE name = 'Hồ bơi Trong nhà B1';
    SELECT id INTO v_r_multi  FROM rooms WHERE name = 'Sân Đa năng C1';
    SELECT id INTO v_r_badm   FROM rooms WHERE name = 'Khu Bóng bàn & Cầu lông D1';
    SELECT id INTO v_r_tennis FROM rooms WHERE name = 'Sân Tennis Ngoài trời E1';
    SELECT id INTO v_r_gym    FROM rooms WHERE name = 'Phòng Gym & Sức mạnh G1';

    SELECT id INTO v_eq_float FROM equipment WHERE name = 'Phao lưng & ván tập bơi EVA' AND deleted_at IS NULL;
    SELECT id INTO v_eq_badm  FROM equipment WHERE name = 'Vợt tập & ống cầu lông tiêu chuẩn' AND deleted_at IS NULL;

    -- Look up courses
    SELECT id INTO v_c_yoga_b   FROM courses WHERE name = 'Yoga Căn Bản' AND deleted_at IS NULL;
    SELECT id INTO v_c_yoga_r   FROM courses WHERE name = 'Yoga Thư Giãn & Phục Hồi Cột Sống' AND deleted_at IS NULL;
    SELECT id INTO v_c_swim_b   FROM courses WHERE name = 'Bơi Ếch Cơ Bản' AND deleted_at IS NULL;
    SELECT id INTO v_c_bask_b   FROM courses WHERE name = 'Bóng Rổ Nền Tảng' AND deleted_at IS NULL;
    SELECT id INTO v_c_voll_b   FROM courses WHERE name = 'Bóng Chuyền Cơ Bản' AND deleted_at IS NULL;
    SELECT id INTO v_c_tt_b     FROM courses WHERE name = 'Bóng Bàn Nhập Môn' AND deleted_at IS NULL;
    SELECT id INTO v_c_tennis_b FROM courses WHERE name = 'Tennis Cơ Bản' AND deleted_at IS NULL;
    SELECT id INTO v_c_gym_b    FROM courses WHERE name = 'Sức Mạnh Nền Tảng' AND deleted_at IS NULL;
    SELECT id INTO v_c_badm_b   FROM courses WHERE name = 'Cầu Lông Cơ Bản' AND deleted_at IS NULL;
    SELECT id INTO v_c_badm_i   FROM courses WHERE name = 'Cầu Lông Nâng Cao' AND deleted_at IS NULL;

    -- Look up membership plans
    SELECT id INTO v_plan_1m FROM membership_plans WHERE name = 'Gói thành viên 1 Tháng' AND deleted_at IS NULL;
    SELECT id INTO v_plan_3m FROM membership_plans WHERE name = 'Gói thành viên 3 Tháng' AND deleted_at IS NULL;
    SELECT id INTO v_plan_6m FROM membership_plans WHERE name = 'Gói thành viên 6 Tháng' AND deleted_at IS NULL;

    -- Idempotency guard
    IF EXISTS (SELECT 1 FROM classes WHERE name = 'Bơi Ếch Cơ Bản K01' AND deleted_at IS NULL) THEN
        RETURN;
    END IF;

    -- =========================================================================
    -- 8.1 CLASSES & SESSIONS (11 classes: 2 FINISHED, 5 ONGOING, 2 OPEN
    --     [1 almost-full], 1 DRAFT, 1 CANCELLED)
    --     Uses exact C# ClassStatuses: DRAFT, OPEN, ONGOING, FINISHED, CANCELLED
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

    -- [Class 2 - FINISHED] Yoga Thư Giãn & Phục Hồi K00 (Coach Hoa, Room A1, Tue/Thu/Sat 07:00-08:15)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, finished_at, review_invite_sent_at, created_by
    ) VALUES (
        v_c_yoga_r, 'Yoga Thư Giãn & Phục Hồi K00', v_coach_hoa, v_r_yoga, 14, 950000,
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

    -- [Class 3 - ONGOING] Bơi Ếch Cơ Bản K01 (Coach Minh, Room B1, Mon/Wed/Fri 07:30-09:00, full 12 sessions)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_swim_b, 'Bơi Ếch Cơ Bản K01', v_coach_minh, v_r_swim, 12, 1800000,
        v_mon - 7, v_mon + 18, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '07:30', TIME '09:00', 'ONGOING', v_mgr
    ) RETURNING id INTO v_cls_swim;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, is_substitute, status, attendance_locked_at)
    VALUES
        (v_cls_swim, 1,  (v_mon - 7  + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 7  + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, 'COMPLETED', (v_mon - 7 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_swim, 2,  (v_mon - 5  + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 5  + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, 'COMPLETED', (v_mon - 5 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_swim, 3,  (v_mon - 3  + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 3  + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, 'COMPLETED', (v_mon - 3 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_swim, 4,  (v_mon      + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon      + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, CASE WHEN v_mon     < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon     < CURRENT_DATE THEN (v_mon     + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_swim, 5,  (v_mon + 2  + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 2  + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, CASE WHEN v_mon + 2 < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon + 2 < CURRENT_DATE THEN (v_mon + 2 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_swim, 6,  (v_mon + 4  + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 4  + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, 'SCHEDULED', NULL),
        (v_cls_swim, 7,  (v_mon + 7  + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 7  + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_nam,  TRUE,  'SCHEDULED', NULL), -- Buổi dạy thay
        (v_cls_swim, 8,  (v_mon + 9  + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 9  + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, 'SCHEDULED', NULL),
        (v_cls_swim, 9,  (v_mon + 11 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 11 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, 'SCHEDULED', NULL),
        (v_cls_swim, 10, (v_mon + 14 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 14 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, 'SCHEDULED', NULL),
        (v_cls_swim, 11, (v_mon + 16 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 16 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, 'SCHEDULED', NULL),
        (v_cls_swim, 12, (v_mon + 18 + TIME '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 18 + TIME '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_swim, v_coach_minh, FALSE, 'SCHEDULED', NULL);

    SELECT id INTO v_s_swim_1 FROM sessions WHERE class_id = v_cls_swim AND seq_no = 1;
    SELECT id INTO v_s_swim_2 FROM sessions WHERE class_id = v_cls_swim AND seq_no = 2;
    SELECT id INTO v_s_swim_3 FROM sessions WHERE class_id = v_cls_swim AND seq_no = 3;

    -- [Class 4 - ONGOING] Yoga Căn Bản K01 (Coach Hoa, Room A1, Tue/Thu/Sat 18:00-19:15, full 12 sessions)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_yoga_b, 'Yoga Căn Bản K01', v_coach_hoa, v_r_yoga, 15, 1200000,
        v_mon - 6, v_mon + 19, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '18:00', TIME '19:15', 'ONGOING', v_mgr
    ) RETURNING id INTO v_cls_yoga;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_yoga, 1,  (v_mon - 6  + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 6  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 6 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_yoga, 2,  (v_mon - 4  + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 4  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 4 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_yoga, 3,  (v_mon - 2  + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 2  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'COMPLETED', (v_mon - 2 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_yoga, 4,  (v_mon + 1  + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 1  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, CASE WHEN v_mon + 1 < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon + 1 < CURRENT_DATE THEN (v_mon + 1 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_yoga, 5,  (v_mon + 3  + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 3  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL),
        (v_cls_yoga, 6,  (v_mon + 5  + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 5  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL),
        (v_cls_yoga, 7,  (v_mon + 8  + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 8  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL),
        (v_cls_yoga, 8,  (v_mon + 10 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 10 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL),
        (v_cls_yoga, 9,  (v_mon + 12 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 12 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL),
        (v_cls_yoga, 10, (v_mon + 15 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 15 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL),
        (v_cls_yoga, 11, (v_mon + 17 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 17 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL),
        (v_cls_yoga, 12, (v_mon + 19 + TIME '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 19 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_yoga, v_coach_hoa, 'SCHEDULED', NULL);

    SELECT id INTO v_s_yoga_1 FROM sessions WHERE class_id = v_cls_yoga AND seq_no = 1;
    SELECT id INTO v_s_yoga_2 FROM sessions WHERE class_id = v_cls_yoga AND seq_no = 2;

    -- [Class 5 - ONGOING] Sức Mạnh Nền Tảng K01 (Coach Nam, Room G1, Mon/Wed/Fri 17:45-19:15)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_gym_b, 'Sức Mạnh Nền Tảng K01', v_coach_nam, v_r_gym, 10, 1600000,
        v_mon - 7, v_mon + 18, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '17:45', TIME '19:15', 'ONGOING', v_mgr
    ) RETURNING id INTO v_cls_gym;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_gym, 1,  (v_mon - 7  + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 7  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'COMPLETED', (v_mon - 7 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_gym, 2,  (v_mon - 5  + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 5  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'COMPLETED', (v_mon - 5 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_gym, 3,  (v_mon - 3  + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 3  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'COMPLETED', (v_mon - 3 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_gym, 4,  (v_mon      + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon      + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, CASE WHEN v_mon < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon < CURRENT_DATE THEN (v_mon + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_gym, 5,  (v_mon + 2  + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 2  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_gym, 6,  (v_mon + 4  + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 4  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_gym, 7,  (v_mon + 7  + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 7  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_gym, 8,  (v_mon + 9  + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 9  + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_gym, 9,  (v_mon + 11 + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 11 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_gym, 10, (v_mon + 14 + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 14 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_gym, 11, (v_mon + 16 + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 16 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_gym, 12, (v_mon + 18 + TIME '17:45') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 18 + TIME '19:15') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_gym, v_coach_nam, 'SCHEDULED', NULL);

    SELECT id INTO v_s_gym_1 FROM sessions WHERE class_id = v_cls_gym AND seq_no = 1;
    SELECT id INTO v_s_gym_2 FROM sessions WHERE class_id = v_cls_gym AND seq_no = 2;

    -- [Class 6 - ONGOING] Bóng Rổ Nền Tảng K01 (Coach Nam, Room C1, Tue/Thu/Sat 15:30-17:00, full 12 sessions)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_bask_b, 'Bóng Rổ Nền Tảng K01', v_coach_nam, v_r_multi, 16, 1500000,
        v_mon - 6, v_mon + 19, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '15:30', TIME '17:00', 'ONGOING', v_mgr
    ) RETURNING id INTO v_cls_bask;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
    VALUES
        (v_cls_bask, 1,  (v_mon - 6  + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 6  + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'COMPLETED', (v_mon - 6 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_bask, 2,  (v_mon - 4  + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 4  + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'COMPLETED', (v_mon - 4 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_bask, 3,  (v_mon - 2  + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 2  + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'COMPLETED', (v_mon - 2 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_bask, 4,  (v_mon + 1  + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 1  + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, CASE WHEN v_mon + 1 < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, CASE WHEN v_mon + 1 < CURRENT_DATE THEN (v_mon + 1 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_bask, 5,  (v_mon + 3  + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 3  + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_bask, 6,  (v_mon + 5  + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 5  + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_bask, 7,  (v_mon + 8  + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 8  + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_bask, 8,  (v_mon + 10 + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 10 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_bask, 9,  (v_mon + 12 + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 12 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_bask, 10, (v_mon + 15 + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 15 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_bask, 11, (v_mon + 17 + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 17 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL),
        (v_cls_bask, 12, (v_mon + 19 + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 19 + TIME '17:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'SCHEDULED', NULL);

    SELECT id INTO v_s_bask_1 FROM sessions WHERE class_id = v_cls_bask AND seq_no = 1;

    -- [Class 7 - ONGOING] Tennis Cơ Bản K01 (Coach Thảo, Room E1, Mon/Wed/Fri 16:00-17:30, full 12 sessions)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_tennis_b, 'Tennis Cơ Bản K01', v_coach_thao, v_r_tennis, 8, 2200000,
        v_mon - 7, v_mon + 18, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '16:00', TIME '17:30', 'ONGOING', v_mgr
    ) RETURNING id INTO v_cls_tennis;

    INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, cancel_reason, attendance_locked_at)
    VALUES
        (v_cls_tennis, 1,  (v_mon - 7  + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 7  + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'COMPLETED', NULL, (v_mon - 7 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_tennis, 2,  (v_mon - 5  + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 5  + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'CANCELLED', 'Mưa lớn kéo dài làm trơn mặt sân ngoài trời E1, dời lịch bổ sung cuối khóa.', NULL),
        (v_cls_tennis, 3,  (v_mon - 3  + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon - 3  + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'COMPLETED', NULL, (v_mon - 3 + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (v_cls_tennis, 4,  (v_mon      + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon      + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, CASE WHEN v_mon < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END, NULL, CASE WHEN v_mon < CURRENT_DATE THEN (v_mon + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END),
        (v_cls_tennis, 5,  (v_mon + 2  + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 2  + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL, NULL),
        (v_cls_tennis, 6,  (v_mon + 4  + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 4  + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL, NULL),
        (v_cls_tennis, 7,  (v_mon + 7  + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 7  + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL, NULL),
        (v_cls_tennis, 8,  (v_mon + 9  + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 9  + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL, NULL),
        (v_cls_tennis, 9,  (v_mon + 11 + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 11 + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL, NULL),
        (v_cls_tennis, 10, (v_mon + 14 + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 14 + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL, NULL),
        (v_cls_tennis, 11, (v_mon + 16 + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 16 + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL, NULL),
        (v_cls_tennis, 12, (v_mon + 18 + TIME '16:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_mon + 18 + TIME '17:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_tennis, v_coach_thao, 'SCHEDULED', NULL, NULL);

    SELECT id INTO v_s_ten_1 FROM sessions WHERE class_id = v_cls_tennis AND seq_no = 1;

    -- [Class 8 - OPEN (ALMOST FULL: 5/6 seats -> <=20% remaining!)] Cầu Lông Nâng Cao K02 (19:30-21:00, skips holiday 01-02/01/2027)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_badm_i, 'Cầu Lông Nâng Cao K02', v_coach_minh, v_r_badm, 6, 1650000,
        v_mon + 8, v_mon + 36, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '19:30', TIME '21:00', 'OPEN', v_mgr
    ) RETURNING id INTO v_cls_badm_adv;

    DECLARE
        v_d DATE := v_mon + 8;
        v_seq INT := 1;
    BEGIN
        WHILE v_seq <= 12 LOOP
            IF EXTRACT(ISODOW FROM v_d)::smallint = ANY(ARRAY[2::smallint, 4::smallint, 6::smallint])
               AND NOT EXISTS (SELECT 1 FROM holiday_closures hc WHERE hc.deleted_at IS NULL AND v_d BETWEEN hc.start_date AND hc.end_date) THEN
                INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
                VALUES (v_cls_badm_adv, v_seq, (v_d + TIME '19:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_d + TIME '21:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_minh, 'SCHEDULED');
                v_seq := v_seq + 1;
            END IF;
            v_d := v_d + 1;
        END LOOP;
    END;

    -- [Class 9 - OPEN] Bóng Bàn Nhập Môn K01 (Coach Thảo, Room D1, Mon/Wed/Fri 09:30-11:00, skips holiday 01-02/01/2027)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_tt_b, 'Bóng Bàn Nhập Môn K01', v_coach_thao, v_r_badm, 8, 1300000,
        v_mon + 7, v_mon + 35, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '09:30', TIME '11:00', 'OPEN', v_mgr
    ) RETURNING id INTO v_cls_tt;

    DECLARE
        v_d DATE := v_mon + 7;
        v_seq INT := 1;
    BEGIN
        WHILE v_seq <= 12 LOOP
            IF EXTRACT(ISODOW FROM v_d)::smallint = ANY(ARRAY[1::smallint, 3::smallint, 5::smallint])
               AND NOT EXISTS (SELECT 1 FROM holiday_closures hc WHERE hc.deleted_at IS NULL AND v_d BETWEEN hc.start_date AND hc.end_date) THEN
                INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
                VALUES (v_cls_tt, v_seq, (v_d + TIME '09:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', (v_d + TIME '11:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_badm, v_coach_thao, 'SCHEDULED');
                v_seq := v_seq + 1;
            END IF;
            v_d := v_d + 1;
        END LOOP;
    END;

    -- [Class 10 - DRAFT] Bóng Chuyền Cơ Bản K01 (Coach Nam, Room C1, Mon/Wed/Fri 14:00-15:30 — no conflict with Class 11b)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_voll_b, 'Bóng Chuyền Cơ Bản K01', v_coach_nam, v_r_multi, 16, 1400000,
        v_mon + 14, v_mon + 39, ARRAY[1::smallint, 3::smallint, 5::smallint],
        TIME '14:00', TIME '15:30', 'DRAFT', v_mgr
    ) RETURNING id INTO v_cls_voll;

    DECLARE
        v_d DATE := v_mon + 14;
        v_seq INT := 1;
    BEGIN
        WHILE v_seq <= 12 LOOP
            IF EXTRACT(ISODOW FROM v_d) IN (1, 3, 5)
               AND NOT EXISTS (SELECT 1 FROM holiday_closures hc WHERE hc.deleted_at IS NULL AND v_d BETWEEN hc.start_date AND hc.end_date) THEN
                INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status)
                VALUES (v_cls_voll, v_seq, (v_d + TIME '14:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
                    (v_d + TIME '15:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', v_r_multi, v_coach_nam, 'DRAFT');
                v_seq := v_seq + 1;
            END IF;
            v_d := v_d + 1;
        END LOOP;
        UPDATE classes SET end_date = v_d - 1 WHERE id = v_cls_voll;
    END;

    -- [Class 11b - ONGOING] Bóng Chuyền Sáng K01 (Coach Minh, Room C1, Tue/Thu/Sat 07:00-10:00, live attendance demo today!)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, created_by
    ) VALUES (
        v_c_voll_b, 'Bóng Chuyền Sáng K01', v_coach_minh, v_r_multi, 14, 1400000,
        v_mon + 1, v_mon + 28, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '07:00', TIME '10:00', 'ONGOING', v_mgr
    ) RETURNING id INTO v_cls_vb_am;

    DECLARE
        v_d DATE := v_mon + 1;
        v_seq INT := 1;
    BEGIN
        WHILE v_seq <= 12 LOOP
            IF EXTRACT(ISODOW FROM v_d)::smallint = ANY(ARRAY[2::smallint, 4::smallint, 6::smallint])
               AND NOT EXISTS (SELECT 1 FROM holiday_closures hc WHERE hc.deleted_at IS NULL AND v_d BETWEEN hc.start_date AND hc.end_date) THEN
                INSERT INTO sessions (class_id, seq_no, starts_at, ends_at, room_id, coach_id, status, attendance_locked_at)
                VALUES (
                    v_cls_vb_am, v_seq,
                    (v_d + TIME '07:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
                    (v_d + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
                    v_r_multi, v_coach_minh,
                    CASE WHEN v_d < CURRENT_DATE THEN 'COMPLETED' ELSE 'SCHEDULED' END,
                    CASE WHEN v_d < CURRENT_DATE THEN (v_d + TIME '23:59') AT TIME ZONE 'Asia/Ho_Chi_Minh' ELSE NULL END
                );
                v_seq := v_seq + 1;
            END IF;
            v_d := v_d + 1;
        END LOOP;
    END;

    -- [Class 11 - CANCELLED] Bóng Chuyền Sáng K00 (hủy do chưa đủ sĩ số tối thiểu -> mở luồng M10 + Refund!)
    INSERT INTO classes (
        course_id, name, coach_id, room_id, capacity, price,
        start_date, end_date, days_of_week, start_time, end_time,
        status, cancel_reason, cancelled_at, created_by
    ) VALUES (
        v_c_voll_b, 'Bóng Chuyền Cơ Bản Sáng K00', v_coach_nam, v_r_multi, 16, 1400000,
        v_mon + 3, v_mon + 28, ARRAY[2::smallint, 4::smallint, 6::smallint],
        TIME '09:45', TIME '11:15', 'CANCELLED',
        'Số lượng học viên đăng ký trước ngày khai giảng chưa đạt sĩ số tối thiểu (2/6 học viên).',
        NOW() - INTERVAL '2 days', v_mgr
    ) RETURNING id INTO v_cls_cancel;

    -- Sync every class's start_date / end_date to match its actual first & last session
    UPDATE classes c
    SET start_date = s_bounds.min_d,
        end_date   = s_bounds.max_d
    FROM (
        SELECT class_id,
               MIN((starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS min_d,
               MAX((starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS max_d
        FROM sessions
        GROUP BY class_id
    ) s_bounds
    WHERE c.id = s_bounds.class_id;

    -- =========================================================================
    -- 8.2 MEMBERSHIPS, ORDERS, PAYMENTS, INVOICES & REFUNDS
    -- =========================================================================

    -- Member An (HV00001): Active 1-month plan (+5 adjustment days) — Paid by VietQR 12 days ago
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_an, v_plan_1m, 30, CURRENT_DATE - 12, CURRENT_DATE + 23, 500000, 'ACTIVE', v_m_an)
    RETURNING id INTO v_mem_id;

    INSERT INTO membership_adjustments (membership_id, days, reason, adjusted_by)
    VALUES (v_mem_id, 5, 'Cộng bù thời gian bảo trì khu vực tủ đồ và phòng thay đồ tầng 1', v_mgr);

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260001', v_m_an, 'MEMBERSHIP', v_mem_id, 500000, 'PAID', NOW() - INTERVAL '12 days', NOW() - INTERVAL '12 days', v_m_an, NOW() - INTERVAL '12 days')
    RETURNING id INTO v_ord_id;

    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 500000, 'VQR-202612-0001', NOW() - INTERVAL '12 days')
    RETURNING id INTO v_pay_id;

    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0001', 'ORIGINAL', v_ord_id, v_pay_id, 'Nguyễn Văn An', 'Gói thành viên 1 Tháng', 500000, NULL, NOW() - INTERVAL '12 days');

    -- Member Linh (HV00002): Active 3-month plan — Paid by Cash 18 days ago (includes ADJUSTMENT receipt!)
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
    VALUES ('BN202612-0002', 'ORIGINAL', v_ord_id, v_pay_id, 'Phạm Thùy Linh', 'Gói thành viên 3 Tháng', 1350000, v_rec_lan, NOW() - INTERVAL '18 days')
    RETURNING id INTO v_inv_id;

    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, original_id, payer_name, content, amount, reason, issued_by, issued_at)
    VALUES ('BN202612-0002-DC', 'ADJUSTMENT', v_ord_id, v_pay_id, v_inv_id, 'Phạm Thùy Linh (HV00002)', 'Điều chỉnh bổ sung mã học viên trên biên nhận Gói thành viên 3 Tháng', 1350000, 'Học viên đề nghị bổ sung mã học viên vào nội dung biên nhận.', v_mgr, NOW() - INTERVAL '16 days');

    -- Member Tuấn (HV00004): Active 1-month plan EXPIRING IN 5 DAYS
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
    VALUES ('BN202612-0003', 'ORIGINAL', v_ord_id, v_pay_id, 'Lê Minh Tuấn', 'Gói thành viên 1 Tháng', 500000, NULL, NOW() - INTERVAL '25 days');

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
    VALUES ('BN202612-0004', 'ORIGINAL', v_ord_id, v_pay_id, 'Hoàng Ngọc Mai', 'Gói thành viên 1 Tháng', 500000, NULL, NOW() - INTERVAL '20 days');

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
    VALUES ('BN202612-0005', 'ORIGINAL', v_ord_id, v_pay_id, 'Hoàng Ngọc Mai', 'Gia hạn nối tiếp Gói thành viên 3 Tháng', 1350000, NULL, NOW() - INTERVAL '4 days');

    -- Member Vy (HV00007): Active 3-month plan — Paid by Cash TODAY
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
    VALUES ('BN202612-0006', 'ORIGINAL', v_ord_id, v_pay_id, 'Nguyễn Khánh Vy', 'Gói thành viên 3 Tháng', 1350000, v_rec_lan, NOW() - INTERVAL '1 hour');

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
    VALUES ('BN202612-0007', 'ORIGINAL', v_ord_id, v_pay_id, 'Phan Trung Đức', 'Gói thành viên 6 Tháng', 2400000, NULL, NOW() - INTERVAL '6 days');

    -- Member Hùng (HV00006): Class-only member + 1 EXPIRED VietQR membership order from yesterday
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_hung, v_plan_1m, 30, CURRENT_DATE - 1, CURRENT_DATE + 29, 500000, 'CANCELLED', v_m_hung)
    RETURNING id INTO v_mem_id;

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, expires_at, qr_created_at, qr_issued_by, qr_cancel_pending, created_by, created_at)
    VALUES ('DH20260008', v_m_hung, 'MEMBERSHIP', v_mem_id, 500000, 'EXPIRED', NOW() - INTERVAL '23 hours', NOW() - INTERVAL '23 hours 15 minutes', v_m_hung, FALSE, v_m_hung, NOW() - INTERVAL '23 hours 15 minutes');

    -- Member Khoa (HV00003): 1 NEEDS_REVIEW order (amount mismatch from VietQR -> shows in R08!)
    INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
    VALUES (v_m_khoa, v_plan_1m, 30, CURRENT_DATE, CURRENT_DATE + 30, 500000, 'PENDING_PAYMENT', v_m_khoa)
    RETURNING id INTO v_mem_id;

    INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, review_reason, expires_at, qr_created_at, qr_issued_by, created_by, created_at)
    VALUES ('DH20260016', v_m_khoa, 'MEMBERSHIP', v_mem_id, 500000, 'NEEDS_REVIEW', 'AMOUNT_MISMATCH', NOW() - INTERVAL '4 hours', NOW() - INTERVAL '4 hours 15 minutes', v_m_khoa, v_m_khoa, NOW() - INTERVAL '4 hours 15 minutes')
    RETURNING id INTO v_ord_id;

    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at, note)
    VALUES (v_ord_id, 'VIETQR', 450000, 'VQR-202612-0016', NOW() - INTERVAL '4 hours', 'Khách chuyển thiếu 50.000đ so với giá trị đơn hàng, hệ thống tự động chuyển trạng thái Cần xử lý.');

    -- Member Chi (HV00010): 1 PENDING VietQR order with qr_content ready for immediate VietQR demo
    DECLARE
        v_m_chi_id INT;
    BEGIN
        SELECT id INTO v_m_chi_id FROM users WHERE LOWER(BTRIM(email)) = 'member.chi@kinetra.local';
        IF v_m_chi_id IS NOT NULL THEN
            INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status, created_by)
            VALUES (v_m_chi_id, v_plan_1m, 30, CURRENT_DATE, CURRENT_DATE + 29, 500000, 'PENDING_PAYMENT', v_m_chi_id)
            RETURNING id INTO v_mem_id;

            INSERT INTO orders (order_code, member_id, order_type, membership_id, amount, status, qr_content, expires_at, qr_created_at, qr_issued_by, created_by, created_at)
            VALUES (
                'DH20260099', v_m_chi_id, 'MEMBERSHIP', v_mem_id, 500000, 'PENDING',
                '00020101021238570010A00000072701270006970422011301234567890120208QRIBFTTA530370454065000005802VN62140810DH202600996304ABCD',
                NOW() + INTERVAL '15 minutes', NOW(), v_m_chi_id, v_m_chi_id, NOW()
            );
        END IF;
    END;

    -- =========================================================================
    -- 8.3 ENROLLMENTS + CLASS ORDERS/PAYMENTS/INVOICES + REFUND RECORD
    -- =========================================================================

    -- Finished Class 1: Cầu Lông Cơ Bản K00 (An, Linh, Mai, Hùng, Vy)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_badm_fin, v_m_an,   'ENROLLED', NOW() - INTERVAL '24 days', v_mgr),
        (v_cls_badm_fin, v_m_linh, 'ENROLLED', NOW() - INTERVAL '24 days', v_mgr),
        (v_cls_badm_fin, v_m_mai,  'ENROLLED', NOW() - INTERVAL '23 days', v_mgr),
        (v_cls_badm_fin, v_m_hung, 'ENROLLED', NOW() - INTERVAL '23 days', v_mgr),
        (v_cls_badm_fin, v_m_vy,   'ENROLLED', NOW() - INTERVAL '22 days', v_mgr);

    -- Finished Class 2: Yoga Thư Giãn & Phục Hồi K00 (Linh, Mai, Vy, Tuấn)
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

    -- Class 7: Tennis Cơ Bản K01 (Hùng, Mai, Linh)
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

    -- Class 8 (OPEN - ALMOST FULL 5/6): Cầu Lông Nâng Cao K02 (Hùng paid Cash TODAY + An, Linh, Mai, Vy)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_badm_adv, v_m_hung, 'ENROLLED', NOW() - INTERVAL '30 minutes', v_rec_lan)
    RETURNING id INTO v_enr_id;

    INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260015', v_m_hung, 'CLASS', v_enr_id, 1650000, 'PAID', NOW() - INTERVAL '30 minutes', NOW() - INTERVAL '30 minutes', v_rec_lan, NOW() - INTERVAL '30 minutes')
    RETURNING id INTO v_ord_id;
    INSERT INTO payments (order_id, method, amount, received_at, cash_received, collected_by, note)
    VALUES (v_ord_id, 'CASH', 1650000, NOW() - INTERVAL '30 minutes', 1700000, v_rec_lan, 'Đăng ký lớp Cầu Lông Nâng Cao K02 tại quầy')
    RETURNING id INTO v_pay_id;
    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0015', 'ORIGINAL', v_ord_id, v_pay_id, 'Bùi Quốc Hùng', 'Học phí lớp Cầu Lông Nâng Cao K02', 1650000, v_rec_lan, NOW() - INTERVAL '30 minutes');

    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_badm_adv, v_m_an,   'ENROLLED', NOW() - INTERVAL '2 days', v_m_an),
        (v_cls_badm_adv, v_m_linh, 'ENROLLED', NOW() - INTERVAL '2 days', v_m_linh),
        (v_cls_badm_adv, v_m_mai,  'ENROLLED', NOW() - INTERVAL '1 day',  v_m_mai),
        (v_cls_badm_adv, v_m_vy,   'ENROLLED', NOW() - INTERVAL '1 day',  v_m_vy);

    -- Class 9 (OPEN): Bóng Bàn Nhập Môn K01 (Tuấn)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by)
    VALUES (v_cls_tt, v_m_tuan, 'ENROLLED', NOW() - INTERVAL '1 day', v_m_tuan);

    -- Class 11b (ONGOING - 07:00-10:00 demo attendance): Bóng Chuyền Sáng K01 (An, Linh, Mai, Vy)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, created_by) VALUES
        (v_cls_vb_am, v_m_an,   'ENROLLED', NOW() - INTERVAL '3 days', v_m_an),
        (v_cls_vb_am, v_m_linh, 'ENROLLED', NOW() - INTERVAL '3 days', v_m_linh),
        (v_cls_vb_am, v_m_mai,  'ENROLLED', NOW() - INTERVAL '3 days', v_m_mai),
        (v_cls_vb_am, v_m_vy,   'ENROLLED', NOW() - INTERVAL '3 days', v_m_vy);

    -- Class 11 (CANCELLED):
    --   Member An: AWAITING_CHOICE (hạn 5 ngày nữa -> test thẳng màn M10 chọn chuyển lớp/hoàn tiền!)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, choice_deadline, created_by)
    VALUES (v_cls_cancel, v_m_an, 'AWAITING_CHOICE', NOW() - INTERVAL '10 days', NOW() + INTERVAL '5 days', v_m_an)
    RETURNING id INTO v_enr_id;

    INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
    VALUES ('DH20260017', v_m_an, 'CLASS', v_enr_id, 1400000, 'PAID', NOW() - INTERVAL '10 days', NOW() - INTERVAL '10 days', v_m_an, NOW() - INTERVAL '10 days')
    RETURNING id INTO v_ord_id;
    INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
    VALUES (v_ord_id, 'VIETQR', 1400000, 'VQR-202612-0017', NOW() - INTERVAL '10 days')
    RETURNING id INTO v_pay_id;
    INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
    VALUES ('BN202612-0017', 'ORIGINAL', v_ord_id, v_pay_id, 'Nguyễn Văn An', 'Học phí lớp Bóng Chuyền Cơ Bản Sáng K00', 1400000, NULL, NOW() - INTERVAL '10 days');

    --   Member Đức: REFUNDED + refund_records (đã hoàn tiền chuyển khoản ngân hàng)
    INSERT INTO enrollments (class_id, member_id, status, enrolled_at, cancelled_at, created_by)
    VALUES (v_cls_cancel, v_m_duc, 'REFUNDED', NOW() - INTERVAL '11 days', NOW() - INTERVAL '2 days', v_m_duc)
    RETURNING id INTO v_enr_id;

    INSERT INTO refund_records (enrollment_id, amount, transfer_date, reference_code, note, recorded_by, created_at)
    VALUES (v_enr_id, 1400000, CURRENT_DATE - 1, 'FT26120988412', 'Hoàn đủ 100% học phí lớp Bóng Chuyền Cơ Bản Sáng K00 bị hủy do chưa đủ sĩ số tối thiểu.', v_mgr, NOW() - INTERVAL '1 day');

    -- Ensure 100% of ENROLLED / AWAITING_CHOICE / REFUNDED enrollments have a real PAID order,
    -- payment, and ORIGINAL invoice so cancelling ANY class or viewing ANY member's receipts
    -- always shows exact paid money (never 0đ!).
    DECLARE
        r_enr RECORD;
        v_seq INT := 18;
        v_code VARCHAR(10);
        v_rcpt VARCHAR(20);
        v_txn  VARCHAR(100);
    BEGIN
        FOR r_enr IN
            SELECT e.id AS enr_id, e.member_id, e.enrolled_at, c.name AS class_name, c.price, u.full_name
            FROM enrollments e
            JOIN classes c ON c.id = e.class_id
            JOIN users u ON u.id = e.member_id
            WHERE e.status IN ('ENROLLED', 'AWAITING_CHOICE', 'AWAITING_REFUND', 'REFUNDED')
              AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.enrollment_id = e.id AND o.status = 'PAID')
            ORDER BY e.id
        LOOP
            v_code := 'DH2026' || LPAD(v_seq::text, 4, '0');
            v_rcpt := 'BN202612-' || LPAD(v_seq::text, 4, '0');
            v_txn  := 'VQR-202612-' || LPAD(v_seq::text, 4, '0');

            INSERT INTO orders (order_code, member_id, order_type, enrollment_id, amount, status, expires_at, paid_at, created_by, created_at)
            VALUES (v_code, r_enr.member_id, 'CLASS', r_enr.enr_id, r_enr.price, 'PAID', r_enr.enrolled_at, r_enr.enrolled_at, r_enr.member_id, r_enr.enrolled_at)
            RETURNING id INTO v_ord_id;

            IF v_seq % 3 = 0 THEN
                INSERT INTO payments (order_id, method, amount, received_at, cash_received, collected_by, note)
                VALUES (v_ord_id, 'CASH', r_enr.price, r_enr.enrolled_at, r_enr.price, v_rec_huy, 'Thu học phí tại quầy lễ tân')
                RETURNING id INTO v_pay_id;

                INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
                VALUES (v_rcpt, 'ORIGINAL', v_ord_id, v_pay_id, r_enr.full_name, 'Học phí lớp ' || r_enr.class_name, r_enr.price, v_rec_huy, r_enr.enrolled_at);
            ELSE
                INSERT INTO payments (order_id, method, amount, provider_txn_id, received_at)
                VALUES (v_ord_id, 'VIETQR', r_enr.price, v_txn, r_enr.enrolled_at)
                RETURNING id INTO v_pay_id;

                INSERT INTO invoices (receipt_no, kind, order_id, payment_id, payer_name, content, amount, issued_by, issued_at)
                VALUES (v_rcpt, 'ORIGINAL', v_ord_id, v_pay_id, r_enr.full_name, 'Học phí lớp ' || r_enr.class_name, r_enr.price, NULL, r_enr.enrolled_at);
            END IF;

            v_seq := v_seq + 1;
        END LOOP;
    END;

    -- =========================================================================
    -- 8.4 ATTENDANCES & DETAILED SESSION RESULTS (including v1.5 auto-absence)
    -- =========================================================================
    INSERT INTO attendances (session_id, member_id, status, recorded_by, recorded_at) VALUES
        -- Finished Badminton K00 session #5 & #6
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
        (v_s_gym_2, v_m_vy,   'PRESENT', v_coach_nam, NOW() - INTERVAL '5 days'),

        -- Basketball K01 & Tennis K01 session #1
        (v_s_bask_1, v_m_khoa, 'PRESENT', v_coach_nam,  NOW() - INTERVAL '6 days'),
        (v_s_bask_1, v_m_duc,  'PRESENT', v_coach_nam,  NOW() - INTERVAL '6 days'),
        (v_s_bask_1, v_m_hung, 'PRESENT', v_coach_nam,  NOW() - INTERVAL '6 days'),
        (v_s_ten_1,  v_m_hung, 'PRESENT', v_coach_thao, NOW() - INTERVAL '7 days'),
        (v_s_ten_1,  v_m_mai,  'PRESENT', v_coach_thao, NOW() - INTERVAL '7 days'),
        (v_s_ten_1,  v_m_linh, 'PRESENT', v_coach_thao, NOW() - INTERVAL '7 days');

    -- Match the automatic absence recorded when a session is locked.
    INSERT INTO attendances (session_id, member_id, status, recorded_by, recorded_at)
    SELECT s.id, e.member_id, 'ABSENT', NULL, s.attendance_locked_at
    FROM sessions s JOIN enrollments e ON e.class_id = s.class_id AND e.status = 'ENROLLED'
    WHERE s.class_id IN (v_cls_badm_fin, v_cls_yoga_fin, v_cls_swim, v_cls_yoga,
                         v_cls_gym, v_cls_bask, v_cls_tennis, v_cls_vb_am)
      AND s.status = 'COMPLETED' AND s.attendance_locked_at IS NOT NULL
    ON CONFLICT (session_id, member_id) DO NOTHING;

    INSERT INTO session_results (session_id, member_id, completion_level, note, metrics, recorded_by, recorded_at) VALUES
        (v_s_badm_6, v_m_an,   5, 'Phông cầu sâu cuối sân ổn định, di chuyển 6 góc gọn và không bị chùng gối. Phông cầu cuối sân – Tốt. Thể lực – Đạt.',
         '[{"name":"Phát cầu chuẩn","value":"90","unit":"%"}]', v_coach_minh, NOW() - INTERVAL '10 days'),
        (v_s_badm_6, v_m_linh, 4, 'Cổ tay linh hoạt, bỏ nhỏ sát lưới tốt; cần bổ sung thêm lực vung vai khi cầu về góc trái. Phông cầu cuối sân – Khá. Thể lực – Đạt.',
         '[{"name":"Phát cầu chuẩn","value":"85","unit":"%"}]', v_coach_minh, NOW() - INTERVAL '10 days'),
        (v_s_swim_2, v_m_an,   4, 'Thở dưới nước đều, đạp chân ếch với ván ổn định trọn 25m. Nhịp thở – Ổn định.',
         '[{"name":"Quãng đường","value":"25","unit":"m"},{"name":"Thời gian","value":"36","unit":"giây"}]', v_coach_minh, NOW() - INTERVAL '5 days'),
        (v_s_swim_2, v_m_khoa, 5, 'Tiếp thu nhanh, tư thế lướt nước thẳng người và giữ nhịp đạp rất tốt. Nhịp thở – Tốt.',
         '[{"name":"Quãng đường","value":"25","unit":"m"},{"name":"Thời gian","value":"32","unit":"giây"}]', v_coach_minh, NOW() - INTERVAL '5 days'),
        (v_s_swim_3, v_m_an,   5, 'Phối hợp tay – chân – thở mượt hơn rõ rệt, hoàn thành 50m liên tục không chạm đáy. Nhịp thở – Tốt.',
         '[{"name":"Quãng đường","value":"50","unit":"m"},{"name":"Thời gian","value":"74","unit":"giây"}]', v_coach_minh, NOW() - INTERVAL '3 days'),
        (v_s_swim_3, v_m_duc,  4, 'Lực đạp chân mạnh, cần kéo dài nhịp lướt thêm 1 giây sau mỗi chu kỳ. Nhịp thở – Ổn định.',
         '[{"name":"Quãng đường","value":"50","unit":"m"},{"name":"Thời gian","value":"68","unit":"giây"}]', v_coach_minh, NOW() - INTERVAL '3 days'),
        (v_s_yoga_2, v_m_linh, 5, 'Tư thế Chó Úp Mặt và Chiến Binh II chuẩn trục lưng, giữ hơi thở rất đều. Biên độ khớp vai – Tốt. Kiểm soát hơi thở – Đều.',
         '[]', v_coach_hoa, NOW() - INTERVAL '4 days'),
        (v_s_yoga_2, v_m_an,   4, 'Gân kheo còn hơi căng ở tư thế gập người, dùng gạch hỗ trợ giúp lưng thẳng hơn. Biên độ khớp vai – Khá. Kiểm soát hơi thở – Ổn định.',
         '[]', v_coach_hoa, NOW() - INTERVAL '4 days'),
        (v_s_gym_2,  v_m_tuan, 4, 'Thực hiện Box Squat góc 90 độ hoàn toàn không đau gối phải, siết lõi tốt. Số hiệp x lần – 4x8. Cảm giác khớp gối – An toàn.',
         '[{"name":"Box Squat","value":"40","unit":"kg"}]', v_coach_nam, NOW() - INTERVAL '5 days'),
        (v_s_gym_2,  v_m_duc,  5, 'Form Barbell Squat 70kg vững, kiểm soát tốt tốc độ hạ tạ 2 giây. Số hiệp x lần – 4x8.',
         '[{"name":"Back Squat","value":"70","unit":"kg"},{"name":"Mức gắng sức (RPE)","value":"7.5","unit":"/10"}]', v_coach_nam, NOW() - INTERVAL '5 days'),
        (v_s_bask_1, v_m_khoa, 5, 'Nhồi bóng tay không thuận tiến bộ nhanh, ném bảng cự ly gần đạt 8/10. Ném bảng tầm gần – 8/10. Dẫn bóng 2 tay – Tốt.',
         '[]', v_coach_nam, NOW() - INTERVAL '6 days'),
        (v_s_ten_1,  v_m_mai,  4, 'Đánh Forehand điểm tiếp xúc bóng ổn định trước thân người, rally được 10 chạm liên tiếp. Kỹ thuật Forehand – Khá tốt.',
         '[{"name":"Rally liên tục","value":"10","unit":"chạm"}]', v_coach_thao, NOW() - INTERVAL '7 days');

    -- =========================================================================
    -- 8.5 TRAINING PLANS & MULTI-VERSION HISTORY (Stage-based, structured steps)
    -- =========================================================================

    -- Plan 1: Swimming K01 (Class-wide, v1 -> v2)
    INSERT INTO training_plans (class_id, member_id, created_by, created_at)
    VALUES (v_cls_swim, NULL, v_coach_minh, NOW() - INTERVAL '8 days')
    RETURNING id INTO v_plan_id;

    INSERT INTO training_plan_versions (plan_id, version_no, title, content, effective_from, effective_to, created_by, created_at) VALUES
        (v_plan_id, 1, 'Giáo án Bơi Ếch – Giai đoạn làm quen nước & chân ếch',
         E'1. Khởi động trên cạn (10 phút) – Xoay kỹ khớp vai, cổ tay, hông, gối và cổ chân; ép dẻo gân kheo nhẹ nhàng.\n2. Làm quen nước & thở bong bóng (3 hiệp x 12 nhịp) – Hít bằng miệng trên mặt nước, ngụp xuống thở ra hết bằng mũi tạo dòng bọt đều.\n3. Nổi sấp lướt nước (4 hiệp x 15m) – Đạp thành hồ, duỗi thẳng tay kẹp sát mang tai, giữ thân người nổi ngang.\n4. Đạp chân ếch với ván bơi (4 hiệp x 25m) – Co gót về mông, bẻ bàn chân chữ V, đạp vòng cung và khép thẳng lướt 2 giây.',
         v_mon - 7, v_mon + 6, v_coach_minh, NOW() - INTERVAL '8 days'),
        (v_plan_id, 2, 'Giáo án Bơi Ếch – Giai đoạn phối hợp tay, chân & thở',
         E'1. Khởi động trên cạn & giãn cơ vai (10 phút) – Xoay khớp toàn thân, kích hoạt nhóm cơ bả vai và hông.\n2. Thở nhịp 1-1 tại thành hồ (3 hiệp x 15 nhịp) – Giữ nhịp hít nhanh, thở chậm dưới nước không nín thở.\n3. Đạp chân ếch có ván (4 hiệp x 25m) – Tập trung lực đẩy bằng lòng bàn chân, nghỉ 20 giây mỗi hiệp.\n4. Quạt tay trái tim kết hợp lấy hơi (4 hiệp x 25m) – Kéo tay ngang vai, nhô cằm lấy hơi rồi đâm tay về trước.\n5. Bơi ếch phối hợp toàn diện (3 hiệp x 25m) – Theo nhịp: Quạt tay hít vào → Co chân → Đạp chân lướt nước 2 giây.\n6. Thả lỏng & giãn cơ cuối buổi (5 phút) – Đi bộ nhẹ dưới nước và giãn cơ đùi trước, bắp chân.',
         v_mon - 7, v_mon + 18, v_coach_minh, NOW() - INTERVAL '2 days');

    -- AI Recommendation #1 (Coach Minh - DONE & APPLIED to Swimming plan)
    INSERT INTO ai_recommendations (
        coach_id, class_id, member_id, request_note, context_snapshot,
        status, result, counts_toward_limit, created_at, completed_at, applied_plan_id, applied_at
    ) VALUES (
        v_coach_minh, v_cls_swim, NULL,
        'Đề xuất bài tập tăng hiệu quả nhịp phối hợp tay-chân-thở cho lớp Bơi Ếch Cơ Bản giai đoạn phối hợp, lưu ý có học viên có tiền sử đau gối nhẹ.',
        '{"sport": "Bơi lội", "level": "BASIC", "enrolled_count": 4, "skippedUnconsentedCount": 0, "has_health_flagged_members": true}'::jsonb,
        'DONE',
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

    -- AI Recommendation #2 (Coach Hoa - DONE, NOT yet applied so reviewer can test "Áp dụng vào kế hoạch"!)
    INSERT INTO ai_recommendations (
        coach_id, class_id, member_id, request_note, context_snapshot,
        status, result, counts_toward_limit, created_at, completed_at
    ) VALUES (
        v_coach_hoa, v_cls_yoga, NULL,
        'Gợi ý bổ sung chuỗi mở khớp hông và giãn cơ gân kheo an toàn cho học viên văn phòng ở giai đoạn giữa khóa.',
        '{"sport": "Yoga", "level": "BASIC", "enrolled_count": 4, "skippedUnconsentedCount": 0}'::jsonb,
        'DONE',
        '[{"name": "Tư thế Trăng Lưỡi Liềm thấp (Low Lunge)", "setsReps": "3 hiệp x 30 giây/bên", "difficulty": "Cơ bản", "notes": "Đặt đệm mỏng dưới gối sau, kéo nhẹ xương mu lên để giải phóng cơ gập hông mà không võng thắt lưng.", "sourceReference": "Yoga Alliance Foundational Alignment Guide"}, {"name": "Gập người nửa thân với gạch Yoga (Ardha Uttanasana)", "setsReps": "4 hiệp x 20 giây", "difficulty": "Cơ bản", "notes": "Đặt hai tay lên gạch dựng đứng, chùng nhẹ gối nếu gân kheo căng để giữ thẳng cột sống.", "sourceReference": "Yoga Alliance Foundational Alignment Guide"}, {"name": "Tư thế Xỏ Kim nằm ngửa (Reclined Figure-4)", "setsReps": "2 hiệp x 45 giây/bên", "difficulty": "Cơ bản", "notes": "Giãn sâu cơ hình lê và vùng mông ngoài, hỗ trợ giảm áp lực lên khớp gối và lưng dưới.", "sourceReference": "HHS Physical Activity Guidelines - Flexibility"}]'::jsonb,
        TRUE, NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day'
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

    -- Plan 4: Tennis K01 (Class-wide, v1)
    INSERT INTO training_plans (class_id, member_id, created_by, created_at)
    VALUES (v_cls_tennis, NULL, v_coach_thao, NOW() - INTERVAL '6 days')
    RETURNING id INTO v_plan_id;

    INSERT INTO training_plan_versions (plan_id, version_no, title, content, effective_from, effective_to, created_by, created_at)
    VALUES (
        v_plan_id, 1, 'Giáo án Tennis Cơ Bản – Giai đoạn Forehand & bộ chân tách bước',
        E'1. Khởi động chạy nhẹ quanh sân & xoay khớp vai/cổ tay (10 phút) – Kích hoạt bước di chuyển ngang và bước chéo.\n2. Bài tập cảm giác bóng tại ô giao bóng (15 phút) – Đánh Mini-Tennis kiểm soát điểm rơi và góc mặt vợt Eastern.\n3. Rèn cú thuận tay Forehand từ bóng thả (4 hiệp x 20 bóng) – Xoay hông dẫn vai, tiếp xúc bóng phía trước thân người.\n4. Tách bước (Split Step) kết hợp di chuyển đánh Forehand hai biên (3 hiệp x 12 bóng) – Giữ thăng bằng trước khi vung vợt.\n5. Giãn cơ cẳng tay, vai và bắp chân (5 phút) – Thả lỏng hạn chế căng gân khuỷu tay.',
        v_mon - 7, v_mon + 18, v_coach_thao, NOW() - INTERVAL '6 days'
    );

    -- =========================================================================
    -- 8.6 PROGRESS NOTES & COACH MESSAGES / HOMEWORK
    -- =========================================================================
    INSERT INTO progress_notes (class_id, member_id, coach_id, content, created_at) VALUES
        (v_cls_swim,   v_m_an,   v_coach_minh, 'Giai đoạn làm quen nước: An đã hết nín thở dưới nước, nổi sấp cân bằng tốt và giữ được nhịp thở ổn định.', NOW() - INTERVAL '6 days'),
        (v_cls_swim,   v_m_an,   v_coach_minh, 'Giai đoạn phối hợp: An đã bơi liên tục 50m bơi ếch đúng nhịp, cần khép chân dứt khoát hơn để tối ưu độ lướt.', NOW() - INTERVAL '2 days'),
        (v_cls_swim,   v_m_khoa, v_coach_minh, 'Khoa tiếp thu kỹ thuật rất nhanh, phản xạ nước tự tin. Sau khi hoàn thành khóa Bơi Ếch có thể học tiếp Bơi Sải.', NOW() - INTERVAL '3 days'),
        (v_cls_gym,    v_m_tuan, v_coach_nam,  'Gối phải của Tuấn đáp ứng rất tốt với Box Squat 40kg và Romanian Deadlift, không có dấu hiệu đau hay sưng sau buổi tập.', NOW() - INTERVAL '4 days'),
        (v_cls_yoga,   v_m_linh, v_coach_hoa,  'Linh kiểm soát hơi thở đều, độ mở vai cải thiện rõ rệt và tình trạng căng mỏi cổ gáy giảm đáng kể.', NOW() - INTERVAL '2 days'),
        (v_cls_tennis, v_m_mai,  v_coach_thao, 'Mai có lực cổ tay ổn định, đã rally được 10 chạm liên tiếp cuối sân bằng cú Forehand.', NOW() - INTERVAL '3 days');

    INSERT INTO coach_messages (class_id, coach_id, is_class_wide, title, content, is_homework, due_date, send_email, sent_at)
    VALUES (
        v_cls_swim, v_coach_minh, TRUE,
        'Bài tập thở & giãn khớp vai trước buổi tập sắp tới',
        'Cả lớp nhớ tập bài thở nhịp 1-1 trên cạn 5 phút mỗi tối và xoay khớp vai nhẹ trước khi xuống hồ nhé. Lưu ý mang theo kính bơi vừa mắt và mũ bơi.',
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
        'Các bạn ăn nhẹ trước buổi tập ít nhất 90 phút và mang theo khăn nhỏ thấm mồ hôi. Buổi tới lớp sẽ sử dụng gạch hỗ trợ cho chuỗi mở hông.',
        FALSE, NULL, FALSE, NOW() - INTERVAL '10 hours'
    ) RETURNING id INTO v_msg_id;

    INSERT INTO coach_message_recipients (message_id, member_id, seen_at) VALUES
        (v_msg_id, v_m_an,   NULL),
        (v_msg_id, v_m_linh, NOW() - INTERVAL '5 hours'),
        (v_msg_id, v_m_mai,  NULL),
        (v_msg_id, v_m_vy,   NULL);

    INSERT INTO coach_messages (class_id, coach_id, is_class_wide, title, content, is_homework, due_date, send_email, sent_at)
    VALUES (
        v_cls_gym, v_coach_nam, FALSE,
        'Bài tập kích hoạt cơ mông tại nhà cho Tuấn',
        'Tuấn nhớ tập thêm Glute Bridge 3 hiệp x 15 lần vào các ngày nghỉ để tăng độ ổn định cho gối phải trước buổi tập tạ nhé.',
        TRUE, v_mon + 5, FALSE, NOW() - INTERVAL '14 hours'
    ) RETURNING id INTO v_msg_id;

    INSERT INTO coach_message_recipients (message_id, member_id, seen_at) VALUES
        (v_msg_id, v_m_tuan, NULL);

    -- =========================================================================
    -- 8.7 BODY MEASUREMENTS (Full 15 metrics + exact MeasurementMethods enum!)
    -- =========================================================================
    INSERT INTO body_measurements (
        member_id, measured_on, method, weight_kg, height_cm, bmi,
        body_fat_pct, skeletal_muscle_kg, visceral_fat_level, bmr_kcal,
        waist_cm, hip_cm, waist_hip_ratio, chest_cm, arm_cm, thigh_cm,
        resting_hr, bp_systolic, bp_diastolic, note, recorded_by
    ) VALUES
        -- Member An: 4 full chronological snapshots over 60 days
        (v_m_an, CURRENT_DATE - 55, 'BODY_COMPOSITION', 73.2, 175.0, 23.9, 21.4, 31.8, 7, 1680, 84.5, 96.5, 0.88, 95.0, 31.5, 55.2, 74, 124, 80, 'Đo ban đầu khi mới gia nhập trung tâm', v_coach_minh),
        (v_m_an, CURRENT_DATE - 36, 'BODY_COMPOSITION', 72.1, 175.0, 23.5, 20.1, 32.3, 7, 1695, 83.0, 96.0, 0.86, 95.6, 32.0, 55.5, 71, 122, 78, 'Giảm đều vòng eo sau giai đoạn thích nghi thể lực', v_coach_minh),
        (v_m_an, CURRENT_DATE - 18, 'BODY_COMPOSITION', 71.0, 175.0, 23.2, 19.0, 32.9, 6, 1715, 81.2, 95.5, 0.85, 96.2, 32.4, 56.0, 68, 118, 76, 'Mỡ nội tạng giảm từ mức 7 xuống 6, nhịp tim nghỉ cải thiện', v_coach_nam),
        (v_m_an, CURRENT_DATE - 2,  'BODY_COMPOSITION', 70.2, 175.0, 22.9, 18.1, 33.4, 6, 1730, 79.8, 95.0, 0.84, 96.8, 32.8, 56.4, 66, 116, 74, 'Tỷ lệ cơ tăng tốt, tiếp tục duy trì chế độ dinh dưỡng giàu đạm', v_coach_nam),

        -- Member Linh: 2 snapshots
        (v_m_linh, CURRENT_DATE - 28, 'BODY_COMPOSITION', 53.5, 162.0, 20.4, 24.8, 21.5, 4, 1260, 68.5, 91.0, 0.75, 84.0, 24.5, 50.2, 72, 112, 72, 'Đo đầu khóa Yoga Căn Bản', v_coach_hoa),
        (v_m_linh, CURRENT_DATE - 3,  'BODY_COMPOSITION', 52.8, 162.0, 20.1, 23.6, 22.0, 4, 1275, 67.0, 90.8, 0.74, 84.2, 24.8, 50.5, 68, 110, 70, 'Tỷ lệ cơ cải thiện nhẹ, nhịp tim nghỉ ổn định', v_coach_hoa),

        -- Member Tuấn: 2 snapshots (monitoring visceral fat & BP)
        (v_m_tuan, CURRENT_DATE - 24, 'BODY_COMPOSITION', 81.5, 173.0, 27.2, 26.2, 33.6, 10, 1740, 92.0, 100.0, 0.92, 99.5, 33.5, 57.5, 78, 132, 84, 'Cần kiểm soát mỡ nội tạng và theo dõi huyết áp định kỳ', v_coach_nam),
        (v_m_tuan, CURRENT_DATE - 4,  'BODY_COMPOSITION', 79.8, 173.0, 26.7, 24.9, 33.9, 9,  1750, 90.0, 99.2,  0.91, 99.0, 33.8, 57.8, 74, 126, 80, 'Giảm 1.7kg an toàn, huyết áp hạ về ngưỡng bình thường', v_coach_nam),

        -- Member Khoa (minor 14y): 1 snapshot using exact MeasurementMethods.Scale
        (v_m_khoa, CURRENT_DATE - 7, 'SCALE', 52.0, 164.5, 19.2, NULL, NULL, NULL, NULL, 69.0, 84.0, 0.82, 81.0, 25.0, 48.0, 76, 110, 70, 'Thể trạng phát triển cân đối theo lứa tuổi', v_coach_minh);

    -- =========================================================================
    -- 8.8 ANONYMOUS CLASS REVIEWS (>= 3 per finished class to pass min_reviews=3)
    -- =========================================================================
    INSERT INTO class_reviews (class_id, member_id, coach_id, class_rating, coach_rating, comment, created_at) VALUES
        (v_cls_badm_fin, v_m_an,   v_coach_minh, 5, 5, 'HLV Minh chỉnh cách cầm vợt và bước di chuyển 6 góc rất chi tiết, sân rộng và ánh sáng tốt.', NOW() - INTERVAL '2 days'),
        (v_cls_badm_fin, v_m_linh, v_coach_minh, 5, 5, 'Lớp học vui, không khí tích cực, kết thúc khóa đánh cầu chắc tay và đỡ mỏi cổ tay hơn hẳn.', NOW() - INTERVAL '2 days'),
        (v_cls_badm_fin, v_m_mai,  v_coach_minh, 4, 5, 'Lộ trình chia giai đoạn rõ ràng, phần đấu tập đôi cuối khóa rất hào hứng.', NOW() - INTERVAL '1 day'),
        (v_cls_badm_fin, v_m_vy,   v_coach_minh, 5, 4, 'Cơ sở vật chất sạch sẽ, mong trung tâm mở thêm khung giờ tối thứ 3-5-7.', NOW() - INTERVAL '1 day'),

        (v_cls_yoga_fin, v_m_linh, v_coach_hoa, 5, 5, 'Cô Hoa hướng dẫn hít thở nhẹ nhàng, giảm đau cổ vai gáy rõ rệt sau nửa khóa.', NOW() - INTERVAL '1 day'),
        (v_cls_yoga_fin, v_m_mai,  v_coach_hoa, 5, 5, 'Phòng Studio yên tĩnh, sàn gỗ sạch, rất đáng trải nghiệm sau giờ làm.', NOW() - INTERVAL '1 day'),
        (v_cls_yoga_fin, v_m_vy,   v_coach_hoa, 5, 5, 'Tập sáng xong tinh thần tỉnh táo cả ngày, sẽ đăng ký tiếp lớp Yoga Căn Bản.', NOW() - INTERVAL '18 hours');

    -- =========================================================================
    -- 8.9 SUPPORT TICKETS (6 realistic tickets across FACILITY/CLASS/PAYMENT/OTHER)
    -- =========================================================================
    INSERT INTO support_tickets (owner_id, created_by, category, title, content, room_id, equipment_id, status, created_at, updated_at)
    VALUES (
        v_coach_minh, v_coach_minh, 'FACILITY',
        'Báo hỏng 2 phao lưng tập bơi tại Hồ bơi B1',
        'Trong ca tập sáng nay phát hiện 2 phao lưng bị đứt dây khóa nhựa, đã tách riêng khỏi rổ dụng cụ. Đề nghị bộ phận kỹ thuật kiểm tra và thay mới.',
        v_r_swim, v_eq_float, 'NEW', NOW() - INTERVAL '3 hours', NOW() - INTERVAL '3 hours'
    );

    INSERT INTO support_tickets (owner_id, created_by, category, title, content, status, created_at, updated_at)
    VALUES (
        v_m_tuan, v_m_tuan, 'CLASS',
        'Hỏi về quy định nghỉ buổi khi đi công tác đột xuất',
        'Chào trung tâm, tuần tới mình có lịch công tác đột xuất 1 ngày không tham gia được lớp Bơi Ếch K01. Nhờ trung tâm tư vấn giúp mình có ảnh hưởng đến tiến độ học không ạ?',
        'NEW', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '2 hours'
    );

    INSERT INTO support_tickets (owner_id, created_by, category, title, content, room_id, equipment_id, status, created_at, updated_at)
    VALUES (
        v_coach_thao, v_coach_thao, 'FACILITY',
        '1 vợt cầu lông cho mượn bị đứt cước tại Khu D1',
        'Vợt tập số 04 bị đứt cước ở giữa mặt vợt sau buổi tập tối qua, đã dán nhãn lưu ý và bàn giao về quầy thiết bị.',
        v_r_badm, v_eq_badm, 'IN_PROGRESS', NOW() - INTERVAL '1 day', NOW() - INTERVAL '18 hours'
    ) RETURNING id INTO v_tkt_id;

    INSERT INTO support_ticket_replies (ticket_id, author_id, content, status_after, created_at)
    VALUES (v_tkt_id, v_rec_lan, 'Lễ tân đã tiếp nhận vợt số 04 và chuyển bộ phận kỹ thuật đan lại cước, dự kiến hoàn tất trong chiều nay.', 'IN_PROGRESS', NOW() - INTERVAL '18 hours');

    INSERT INTO support_tickets (owner_id, created_by, category, title, content, status, created_at, updated_at)
    VALUES (
        v_m_khoa, v_m_khoa, 'PAYMENT',
        'Xác nhận giúp đơn DH20260016 chuyển nhầm thiếu 50.000đ',
        'Em chuyển khoản gói 1 tháng nhưng gõ nhầm 450.000đ thay vì 500.000đ. Chiều nay phụ huynh ghé quầy đóng bổ sung 50.000đ tiền mặt để kích hoạt gói giúp em được không ạ?',
        'IN_PROGRESS', NOW() - INTERVAL '3 hours 30 minutes', NOW() - INTERVAL '2 hours 30 minutes'
    ) RETURNING id INTO v_tkt_id;

    INSERT INTO support_ticket_replies (ticket_id, author_id, content, status_after, created_at)
    VALUES (v_tkt_id, v_rec_lan, 'Chào Khoa, quầy đã ghi nhận đơn DH20260016 ở mục Cần xử lý. Chiều nay phụ huynh ghé quầy lễ tân mang theo mã đơn để nhân viên hỗ trợ xử lý nhé.', 'IN_PROGRESS', NOW() - INTERVAL '2 hours 30 minutes');

    INSERT INTO support_tickets (owner_id, created_by, category, title, content, status, created_at, updated_at)
    VALUES (
        v_m_an, v_m_an, 'PAYMENT',
        'Xin hướng dẫn tải lại biên nhận gói Hội viên 1 Tháng',
        'Mình cần file PDF biên nhận BN202612-0001 để nộp hỗ trợ phúc lợi thể thao tại công ty.',
        'DONE', NOW() - INTERVAL '5 days', NOW() - INTERVAL '4 days'
    ) RETURNING id INTO v_tkt_id;

    INSERT INTO support_ticket_replies (ticket_id, author_id, content, status_after, created_at)
    VALUES (v_tkt_id, v_rec_lan, 'Chào anh An, anh có thể vào mục Thanh toán & Biên nhận trong cổng Học viên và nhấn In/Xuất PDF ở biên nhận BN202612-0001. Quầy cũng đã gửi bản sao qua email cho anh.', 'DONE', NOW() - INTERVAL '4 days');

    INSERT INTO support_tickets (owner_id, created_by, category, title, content, status, created_at, updated_at)
    VALUES (
        v_m_linh, v_m_linh, 'OTHER',
        'Đề xuất bổ sung thêm máy sấy tóc khu phòng thay đồ nữ',
        'Khung giờ tối 19h15 sau lớp Yoga khá đông học viên dùng phòng tắm, mong trung tâm bổ sung thêm 1–2 máy sấy tóc.',
        'DONE', NOW() - INTERVAL '7 days', NOW() - INTERVAL '5 days'
    ) RETURNING id INTO v_tkt_id;

    INSERT INTO support_ticket_replies (ticket_id, author_id, content, status_after, created_at)
    VALUES (v_tkt_id, v_mgr, 'Cảm ơn góp ý của bạn Linh. Trung tâm đã lắp bổ sung thêm 2 máy sấy tóc mới tại khu phòng thay đồ nữ tầng 2.', 'DONE', NOW() - INTERVAL '5 days');

    -- =========================================================================
    -- 8.10 CHECK-INS (Last 7 days + 3 check-ins TODAY)
    -- =========================================================================
    INSERT INTO check_ins (member_id, checked_in_at, recorded_by) VALUES
        (v_m_an,   (((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 6 + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),     v_rec_lan),
        (v_m_linh, (((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 5 + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),     v_rec_lan),
        (v_m_duc,  (((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 4 + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),     v_rec_huy),
        (v_m_an,   (((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 3 + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),     v_rec_lan),
        (v_m_tuan, (((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 2 + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),     v_rec_huy),
        (v_m_mai,  (((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1 + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),      v_rec_lan),
        (v_m_an,   (((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1 + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),    v_rec_lan),
        (v_m_vy,   (((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1 + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'),    v_rec_lan),
        (v_m_duc,  (((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1 + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'), v_rec_lan);

    -- =========================================================================
    -- 8.11 NOTIFICATIONS (All 4 roles, unread + read, exact event_type & routes)
    -- =========================================================================
    INSERT INTO notifications (user_id, event_type, title, content, link, read_at, created_at) VALUES
        -- Manager
        (v_mgr, 'TICKET_CREATED', 'Phiếu báo hỏng thiết bị mới',
         'HLV Trần Quang Minh báo hỏng 2 phao lưng tập bơi tại Hồ bơi Trong nhà B1.',
         '/manager/support', NULL, NOW() - INTERVAL '3 hours'),
        (v_mgr, 'ORDER_NEEDS_REVIEW', 'Đơn hàng cần xử lý lệch tiền',
         'Đơn DH20260016 (Trần Đăng Khoa) chuyển khoản 450.000đ/500.000đ, đang chờ xử lý.',
         '/manager/needs-action', NULL, NOW() - INTERVAL '4 hours'),
        (v_mgr, 'PAYMENT_SUCCESS', 'Thu tiền mặt tại quầy',
         'Lễ tân Lê Thị Lan vừa thu 1.650.000đ cho đơn DH20260015 (Cầu Lông Nâng Cao K02).',
         '/manager/transactions', NOW() - INTERVAL '20 minutes', NOW() - INTERVAL '30 minutes'),

        -- Receptionists
        (v_rec_lan, 'ORDER_NEEDS_REVIEW', 'Đơn DH20260016 cần xử lý lệch tiền',
         'Học viên Trần Đăng Khoa chuyển thiếu 50.000đ cho Gói thành viên 1 Tháng.',
         '/reception/needs-action', NULL, NOW() - INTERVAL '4 hours'),
        (v_rec_lan, 'TICKET_CREATED', 'Phiếu hỗ trợ mới từ học viên',
         'Lê Minh Tuấn gửi câu hỏi về lịch học lớp Bơi Ếch Cơ Bản K01.',
         '/reception/support', NULL, NOW() - INTERVAL '2 hours'),
        (v_rec_lan, 'TICKET_CREATED', 'Phiếu báo hỏng thiết bị mới',
         'HLV Trần Quang Minh báo hỏng 2 phao lưng tập bơi tại Hồ bơi Trong nhà B1.',
         '/reception/support', NULL, NOW() - INTERVAL '3 hours'),

        -- Coaches
        (v_coach_minh, 'CLASS_FINISHED', 'Lớp Cầu Lông Cơ Bản K00 đã đủ lượt đánh giá',
         'Lớp đã nhận đủ 4 lượt đánh giá ẩn danh từ học viên.',
         '/coach/sessions', NULL, NOW() - INTERVAL '1 day'),
        (v_coach_hoa, 'CLASS_FINISHED', 'Lớp Yoga Thư Giãn & Phục Hồi K00 đã đủ lượt đánh giá',
         'Lớp đã nhận đủ 3 lượt đánh giá ẩn danh từ học viên.',
         '/coach/sessions', NULL, NOW() - INTERVAL '18 hours'),

        -- Members
        (v_m_an, 'CLASS_CANCELLED', 'Lớp Bóng Chuyền Cơ Bản Sáng K00 đã hủy – vui lòng chọn phương án',
         'Trung tâm đã hủy lớp do chưa đủ sĩ số tối thiểu. Bạn có 7 ngày để chọn chuyển lớp khác hoặc yêu cầu hoàn tiền.',
         '/member/my-classes', NULL, NOW() - INTERVAL '2 days'),
        (v_m_an, 'HOMEWORK_ASSIGNED', 'Bài tập mới từ HLV Trần Quang Minh',
         'Bài tập thở & giãn khớp vai trước buổi tập sắp tới (Lớp Bơi Ếch Cơ Bản K01).',
         '/member/my-classes', NULL, NOW() - INTERVAL '1 day'),
        (v_m_an, 'SYSTEM', 'Cộng bù 5 ngày gói hội viên',
         'Gói thành viên 1 Tháng của bạn đã được cộng thêm 5 ngày do bảo trì khu vực tủ đồ.',
         '/member/memberships', NOW() - INTERVAL '3 days', NOW() - INTERVAL '4 days'),
        (v_m_tuan, 'MEMBERSHIP_EXPIRING', 'Gói hội viên sắp hết hạn sau 5 ngày',
         'Gói thành viên 1 Tháng của bạn sẽ hết hạn sau 5 ngày. Gia hạn nối tiếp để không gián đoạn lịch tập.',
         '/member/memberships', NULL, NOW() - INTERVAL '2 days'),
        (v_m_linh, 'COACH_MESSAGE', 'Thông báo từ HLV Nguyễn Thị Hoa',
         'Lưu ý chuẩn bị cho buổi tập mở vai tối thứ Năm (Lớp Yoga Căn Bản K01).',
         '/member/my-classes', NULL, NOW() - INTERVAL '10 hours');

    -- =========================================================================
    -- 8.12 AUDIT LOGS (Exact Backend Action & EntityType codes matching AuditLogsPage)
    -- =========================================================================
    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, entity_code, old_values, new_values, reason, created_at) VALUES
        (v_mgr, 'MEMBER_LOCKED', 'Member', v_m_phuc::text, 'HV00009',
         '{"status":"ACTIVE"}'::jsonb, '{"status":"LOCKED"}'::jsonb,
         'Tạm khóa tài khoản theo đề nghị của học viên trong thời gian đi công tác nước ngoài', NOW() - INTERVAL '15 days'),
        (v_mgr, 'CLASS_OPENED', 'CLASS', v_cls_swim::text, 'CL-' || v_cls_swim,
         '{"status":"DRAFT"}'::jsonb, '{"status":"ONGOING","capacity":12}'::jsonb,
         'Mở lớp Bơi Ếch Cơ Bản K01 đúng kế hoạch khai giảng', NOW() - INTERVAL '10 days'),
        (v_mgr, 'INVOICE_ADJUSTMENT', 'INVOICE', COALESCE((SELECT id::text FROM invoices WHERE receipt_no = 'BN202612-0002-DC' LIMIT 1), '0'), 'BN202612-0002-DC',
         '{"payer_name":"Phạm Thùy Linh"}'::jsonb, '{"payer_name":"Phạm Thùy Linh (HV00002)"}'::jsonb,
         'Bổ sung mã học viên vào biên nhận theo yêu cầu học viên', NOW() - INTERVAL '16 days'),
        (v_mgr, 'MEMBERSHIP_DAYS_ADJUSTED', 'MEMBERSHIP', v_m_an::text, 'HV00001',
         '{"days_added":0}'::jsonb, '{"days_added":5}'::jsonb,
         'Cộng bù thời gian bảo trì khu vực tủ đồ và phòng thay đồ tầng 1', NOW() - INTERVAL '4 days'),
        (v_mgr, 'CLASS_CANCELLED', 'CLASS', v_cls_cancel::text, 'CL-' || v_cls_cancel,
         '{"status":"OPEN"}'::jsonb, '{"status":"CANCELLED"}'::jsonb,
         'Hủy lớp Bóng Chuyền Cơ Bản Sáng K00 do chưa đạt sĩ số tối thiểu', NOW() - INTERVAL '2 days'),
        (v_mgr, 'REFUND_RECORD', 'ENROLLMENT', COALESCE((SELECT enrollment_id::text FROM refund_records WHERE reference_code = 'FT26120988412' LIMIT 1), '0'), 'FT26120988412',
         NULL, '{"amount":1400000,"member":"HV00008","reference_code":"FT26120988412"}'::jsonb,
         'Hoàn 100% học phí lớp Bóng Chuyền Cơ Bản Sáng K00 cho Phan Trung Đức', NOW() - INTERVAL '1 day'),
        (v_rec_lan, 'PAYMENT_CASH', 'ORDER', COALESCE((SELECT id::text FROM orders WHERE order_code = 'DH20260006' LIMIT 1), '0'), 'DH20260006',
         '{"status":"PENDING"}'::jsonb, '{"status":"PAID","method":"CASH","amount":1350000}'::jsonb,
         'Thu tiền mặt Gói thành viên 3 Tháng tại quầy lễ tân', NOW() - INTERVAL '1 hour'),
        (v_rec_lan, 'PAYMENT_CASH', 'ORDER', COALESCE((SELECT id::text FROM orders WHERE order_code = 'DH20260015' LIMIT 1), '0'), 'DH20260015',
         '{"status":"PENDING"}'::jsonb, '{"status":"PAID","method":"CASH","amount":1650000}'::jsonb,
         'Thu tiền mặt học phí Cầu Lông Nâng Cao K02 tại quầy lễ tân', NOW() - INTERVAL '30 minutes');

    UPDATE orders SET created_at = paid_at - INTERVAL '2 minutes',
        expires_at = paid_at + INTERVAL '13 minutes'
    WHERE status = 'PAID' AND created_at = paid_at AND expires_at = paid_at
        AND order_code LIKE 'DH2026%';
END $$;

COMMIT;
