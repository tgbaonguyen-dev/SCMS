-- Remove only the retired grant. Preserve attendance records and check-ins.
BEGIN;
DELETE FROM role_permissions
WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'attendance.on_behalf');
DELETE FROM permissions WHERE code = 'attendance.on_behalf';
COMMIT;
