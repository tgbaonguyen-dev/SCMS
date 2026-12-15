-- Migration: 005_v1.5_sync_settings_and_coach_schedule_perm.sql
-- Purpose:
--   1. Remove default schedule.view_all permission from COACH role (role_id = 2) to match SRS 02f-quy-tac.md (D04).
--   2. Ensure the 3 operational system_settings keys (ai.enabled, ai.daily_limit_global, policy.member_cancel_refund_hours)
--      exist on databases initialized from schema.sql without seed-dev.sql.
-- Safe to run multiple times (idempotent).

BEGIN;

DELETE FROM role_permissions
WHERE role_id = 2
  AND permission_id = (SELECT id FROM permissions WHERE code = 'schedule.view_all');

INSERT INTO system_settings (key, group_name, value, default_value, value_type, unit, description)
VALUES
    ('ai.enabled', 'AI', 'true', 'true', 'bool', NULL, 'Bật hoặc tắt chức năng gợi ý bài tập bằng AI cho Huấn luyện viên'),
    ('ai.daily_limit_global', 'AI', '100', '100', 'int', 'lượt/ngày', 'Tổng số lượt gọi AI tối đa toàn trung tâm mỗi ngày'),
    ('policy.member_cancel_refund_hours', 'Giờ quy định', '24', '24', 'int', 'giờ', 'Số giờ tối thiểu trước buổi đầu để Học viên hủy lớp được hoàn 100%')
ON CONFLICT (key) DO NOTHING;

COMMIT;
