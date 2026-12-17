# Database Migrations (`docs/db/migrations/`)

Thư mục lưu các script SQL nâng cấp **từ phiên bản DB cũ lên phiên bản mới** mà không cần xóa trắng dữ liệu trên máy dev.

- **Máy mới cài lần đầu:** chạy thẳng `docs/db/<latest-version>/schema.sql` (không cần chạy các file trong thư mục này).
- **Máy đã chạy phiên bản cũ:** chạy lần lượt các file migration lớn hơn phiên bản hiện có trên máy (mỗi script chỉ chạy một lần, bọc trong `BEGIN; ... COMMIT;`).

## Danh sách migration

| File | Từ → Đến | Mô tả |
|---|---|---|
| `001_v1.1_to_v1.2_email_auth.sql` | `v1.1` → `v1.2` | Chuyển đăng nhập & OTP từ SMS (SĐT) sang Email, đặt `users.phone` tùy chọn, đổi quyền `member.change_phone` → `member.change_email` |
| `002_v1.2_to_v1.3_training_plan_soft_delete.sql` | `v1.2` → `v1.3` | Bổ sung xóa mềm `deleted_at` cho `training_plans` & `equipment` (kèm partial index) và `applied_plan_id`/`applied_at` cho `ai_recommendations` |
| `003_v1.3_to_v1.4_payment_qr.sql` | `v1.3` → `v1.4` | Lưu lượt cấp QR và ràng buộc duy nhất cho liên kết payOS |
| `004_v1.4_to_v1.5_automatic_absence.sql` | `v1.4` → `v1.5` | Cho phép hệ thống ghi Vắng khi chốt buổi, giữ các dòng điểm danh hiện có và lưu yêu cầu hủy QR chờ xử lý |
| `005_v1.5_sync_settings_and_coach_schedule_perm.sql` | `v1.5` (sync) | Thu hồi quyền mặc định `schedule.view_all` khỏi vai trò `COACH` và bổ sung 3 khóa cấu hình (`ai.enabled`, `ai.daily_limit_global`, `policy.member_cancel_refund_hours`) cho DB đã khởi tạo trước đó |
| [`006_v1.5_to_v1.6_manager_workflows.sql`](006_v1.5_to_v1.6_manager_workflows.sql) | `v1.5` → `v1.6` | Sao lưu trước khi chạy vì cột giá gợi ý sẽ bị xóa. Xem [hướng dẫn ánh xạ thiết bị và gán môn](../CHANGELOG.md) |
| [`007_v1.6_to_v1.7_ticket_images_refunds.sql`](007_v1.6_to_v1.7_ticket_images_refunds.sql) | `v1.6` → `v1.7` | Ảnh phiếu và mã hoàn duy nhất trong ngày. Kiểm tra mã trùng theo [changelog](../CHANGELOG.md). |
| [`008_v1.7_to_v1.8_catalogs.sql`](008_v1.7_to_v1.8_catalogs.sql) | `v1.7` → `v1.8` | Tạo danh mục loại phòng và đơn vị tính từ dữ liệu hiện có. |
| [`009_v1.8_to_v1.9_retire_proxy_attendance.sql`](009_v1.8_to_v1.9_retire_proxy_attendance.sql) | `v1.8` → `v1.9` | Gỡ quyền điểm danh hộ, giữ lịch sử điểm danh và check-in. |

## Cách chạy

```bash
docker exec -i scms-postgres psql -U scms -d scms -v ON_ERROR_STOP=1 < docs/db/migrations/001_v1.1_to_v1.2_email_auth.sql
```
