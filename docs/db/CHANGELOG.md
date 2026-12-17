# Database Changelog – SCMS (Kinetra)

Ghi lại toàn bộ các phiên bản thiết kế cơ sở dữ liệu trong `docs/db/`, lý do thay đổi và phạm vi ảnh hưởng.

---

## `v1.9-2026-12-17` (46 bảng, 7 module)

UC42 chỉ dành cho HLV và Quản lý. Migration 009 bỏ quyền điểm danh hộ và các liên kết vai trò tương ứng. Giữ nguyên ID các quyền khác, dữ liệu điểm danh và check-in.

## `v1.8-2026-12-17` (46 bảng, 7 module)

[Migration 008](migrations/008_v1.7_to_v1.8_catalogs.sql) tách loại phòng và đơn vị tính thiết bị thành `room_types` và `equipment_units` theo UC21. Sao lưu DB v1.7 trước khi chạy. Giữ tên hiện có, gộp các tên chỉ khác hoa thường hoặc khoảng trắng hai đầu, bổ sung các lựa chọn cũ và tạo khóa ngoại. Đổi tên cập nhật toàn bộ liên kết. Xóa mục đang được dùng bị chặn. Nhóm thiết bị giữ nguyên.

## `v1.7-2026-12-17` (44 bảng, 7 module)

- UC17 lưu ảnh riêng trong `support_ticket_images`, tối đa ba vị trí mỗi phiếu. Chỉ trả nội dung trong chi tiết phiếu đã kiểm tra quyền.
- UC37 có chỉ mục duy nhất theo ngày chuyển và mã tham chiếu đã cắt khoảng trắng hai đầu, không phân biệt hoa thường. Sao lưu DB v1.6 trước khi chạy [migration 007](migrations/007_v1.6_to_v1.7_ticket_images_refunds.sql). Nếu có mã cũ trùng trong ngày, giao dịch nâng cấp thất bại. Đối chiếu chứng từ thực tế trước khi chạy lại.

## `v1.6-2026-12-15` (43 bảng, 7 module)

UC12 và UC31 dùng bảng liên kết `coach_sports` cho phân công dạy thay. Sau khi chạy [migration 006](migrations/006_v1.5_to_v1.6_manager_workflows.sql), Quản lý cần gán môn trong Nhân sự. Không tự suy ra môn từ hồ sơ tự nhập. UC30 bổ sung loại buổi và liên kết đến buổi gốc với chỉ mục duy nhất cho buổi bù chưa hủy. UC21 chuẩn hóa mã nhóm thiết bị. Script dừng và báo nhóm cũ cần ánh xạ nếu chưa nhận diện được. UC22 bỏ cột `courses.suggested_price`. Học phí hiện có ở lớp được giữ nguyên. Sao lưu DB trước khi nâng cấp.

## `v1.5-2026-12-09` (42 bảng, 7 module)

UC42 lưu dòng Vắng do hệ thống chốt với `attendances.recorded_by = NULL`. Ràng buộc `ck_attendances_automatic_absence` bắt buộc có người ghi cho các trạng thái khác. Đơn hết hạn có QR lưu cờ `orders.qr_cancel_pending` cùng giao dịch nhả chỗ. Hangfire dùng chỉ mục riêng để tìm và thử lại các lần hủy QR đang chờ. Máy đang dùng v1.4 chạy migration 004 trước khi bật job.

## `v1.4-2026-12-08` (42 bảng, 7 module)

Đơn hàng lưu thời điểm phát hành VietQR, người cấp và thời điểm chặn để tính hạn mức cho học viên. Mỗi liên kết payOS chỉ được gắn với một đơn. Migration 003 giữ nguyên dữ liệu và khôi phục thời điểm cấp mã đã được ghi nhận. Nếu đã có mã liên kết trùng, cần đối soát trước khi nâng cấp.

## `v1.3-2026-12-06` (Bản trước – 42 bảng, 7 module)

Bổ sung xóa mềm cho kế hoạch tập luyện (`UC44`), xóa mềm danh mục thiết bị chưa sử dụng (`UC21`) và theo dõi kế hoạch đã áp dụng trên lịch sử gợi ý AI (`UC49`):

- **`training_plans`**: thêm cột `deleted_at TIMESTAMPTZ` (nullable) để Huấn luyện viên xóa mềm kế hoạch tập luyện của lớp mình phụ trách khi lớp chưa Kết thúc/Hủy mà vẫn giữ nguyên lịch sử phiên bản trong DB; chuyển `idx_training_plans_class_member` thành partial index `WHERE deleted_at IS NULL`.
- **`equipment`**: thêm cột `deleted_at TIMESTAMPTZ` (nullable) để Quản lý xóa mềm thiết bị chưa gắn phòng và chưa có phiếu báo hỏng; chuyển `uq_equipment_name_ci` thành partial unique index `ON equipment (LOWER(BTRIM(name))) WHERE deleted_at IS NULL`.
- **`ai_recommendations`**: thêm `applied_plan_id INT REFERENCES training_plans(id) ON DELETE SET NULL` và `applied_at TIMESTAMPTZ` để ghi nhận kế hoạch tập và thời điểm HLV đã áp dụng gợi ý AI.
- **Nâng cấp không mất dữ liệu cho máy đang chạy v1.2:** chạy `docs/db/migrations/002_v1.2_to_v1.3_training_plan_soft_delete.sql` (idempotent, chạy lại nhiều lần vẫn an toàn).

---

## `v1.2-2026-12-02` (Bản lưu – 42 bảng, 7 module)

Chuyển hoàn toàn luồng định danh tài khoản và gửi OTP từ **SMS (SĐT)** sang **Email**, đồng thời đồng bộ 2 điểm từ review v1.1:

- **`users`**: `email` chuyển thành `TEXT NOT NULL` kèm functional unique index không phân biệt hoa thường `uq_users_email_norm ON users (LOWER(BTRIM(email)))`. `phone` chuyển thành `VARCHAR(10)` nullable (thông tin liên hệ tùy chọn, không unique), kèm partial index `idx_users_phone WHERE phone IS NOT NULL` để tra cứu nhanh.
- **`otp_codes`**: đổi `phone` → `email TEXT NOT NULL`, đổi index sang `idx_otp_codes_email_purpose_created ON otp_codes (LOWER(BTRIM(email)), purpose, created_at)`, đổi `otp_purpose` từ `CHANGE_PHONE` → `CHANGE_EMAIL`.
- **`permissions`**: đổi mã quyền số 5 từ `member.change_phone` → `member.change_email` ("Đổi Email hộ").
- **Đồng bộ review v1.1 (F10 & F12)**:
  - `scms.dbml`: thống nhất tên khóa giờ mở cửa trong `Note` là `center.opening_hours` (khớp `schema.sql`).
  - EF Core (`AppDbContext.cs` & `Invoice.cs`): sửa quan hệ tự tham chiếu `Invoice.Original` từ 1:1 (`WithOne`) sang 1:N (`WithMany`) vì một biên nhận gốc có thể có nhiều bản `ADJUSTMENT` + tối đa 1 bản `VOID`.
- **Nâng cấp không mất dữ liệu cho máy đang chạy v1.1:** chạy `docs/db/migrations/001_v1.1_to_v1.2_email_auth.sql` (idempotent, chạy lại nhiều lần vẫn an toàn).

---

## `v1.1-2026-12-02` (Bản lưu – 42 bảng, 7 module)

Rà soát toàn diện đối chiếu 50 UC (`UC01`–`UC50`), 11 tác vụ nền và quy chuẩn PostgreSQL 17 + EF Core 10 trước khi dựng Entity & Migration đầu tiên.

### 1. Bỏ bảng trùng lặp với Hangfire
- **Bỏ `notification_deliveries`** (và 2 enum `delivery_channel`, `delivery_status`): Dự án dùng Hangfire (lưu trên PostgreSQL) đã có sẵn hàng đợi, tự động retry (`[AutomaticRetry]`) và Dashboard `/hangfire`. Không có UC/màn hình nào yêu cầu tra cứu lịch sử gửi SMS/Email trong ứng dụng, nên bỏ bảng này để tránh viết lại cơ chế queue thừa.

### 2. Tối ưu kiểu dữ liệu & chiến lược Validation
- **Phân tầng kiểu ID (Phương án A):**
  - `smallint`: `roles`, `permissions` (dữ liệu seed cố định < 100 dòng).
  - `int`: Toàn bộ 35 bảng nghiệp vụ (2,14 tỷ bản ghi dư dả cho 1 trung tâm, giảm 50% dung lượng PK/FK/Index, tự nhiên hơn trong C#).
  - `bigint`: Chỉ 5 bảng log/phát sinh tần suất cao (`otp_codes`, `refresh_tokens`, `check_ins`, `notifications`, `audit_logs`).
- **Chuỗi tự do dùng `text`, ràng buộc độ dài ở Backend (`FluentValidation`):**
  - Trên PostgreSQL, `text` và `varchar(n)` có hiệu năng và lưu trữ giống hệt nhau. Đổi toàn bộ cột văn bản tự do sang `text` để tránh tạo migration mỗi khi đổi giới hạn ký tự (đồng thời giải quyết luôn các cột cũ bị lệch nhỏ hơn SRS như `rooms.room_type`, `equipment.group_name`, `room_closures.note`, `orders.resolution_note`, `system_settings.value`).
  - Chỉ giữ `varchar(n)` ở DB cho mã định danh có cấu trúc cố định (`phone`, `member_code`, `order_code`, `receipt_no`, `roles.code`, `permissions.code`, `system_settings.key`, `audit_logs.{action, entity_type, entity_id, entity_code}`, `notifications.event_type`, `refund_records.reference_code`, `orders.provider_ref`, `payments.provider_txn_id`).
- **Enum linh hoạt khi phát triển:** Không dùng PostgreSQL native `ENUM` (`CREATE TYPE`) và không đặt CHECK cứng danh sách enum ở DB. Lưu dạng `varchar(30)` và quản lý enum tại C# (`SCMS.Domain/Enums/`) qua EF Core `.HasConversion<string>()` để thêm giá trị enum mới không cần migration.
- **Thêm `Enum measurement_method`** cho `body_measurements.method` (trước đây để trần `varchar(20)`).
- **Chốt quy ước ISO 8601 cho `classes.days_of_week`:** `1 = Thứ 2 … 7 = Chủ nhật` (khác `System.DayOfWeek` của .NET nơi Chủ nhật = `0`).

### 3. Bổ sung cột bị thiếu theo SRS & 50 UC
- **`payments`:** Thêm `note` (ghi chú thu tiền mặt – UC36), `duplicate_resolved_by`, `duplicate_resolved_at` (theo dõi xử lý trả trùng và chống 2 người xử lý cùng lúc qua `xmin` – UC37); bỏ `duplicate_resolution` thừa.
- **`refund_records`:** Thêm `note` (ghi chú hoàn tiền – UC37).
- **`orders`:** Thêm `source_enrollment_id` (đóng đăng ký `AWAITING_CHOICE` cũ khi trả xong đơn `CLASS_DIFFERENCE` – UC33), `source_order_id` (đóng đơn `NEEDS_REVIEW` cũ khi chuyển lớp từ đơn Cần xử lý – UC37), `reconciled_at` (tránh job đối soát 5 phút hỏi lặp đơn cũ – FR-3.5).
- **`memberships`:** Thêm `duration_days` (snapshot thời hạn gốc để tính lại ngày khi tiền về trễ dù Quản lý đã sửa danh mục gói – UC14/UC15), `expiry_reminded_at` (nhắc hết hạn 1 lần trước 7 ngày – FR-1.13), `updated_at`.
- **`classes`:** Thêm `finished_at` (mốc 14 ngày đánh giá – UC48), `review_invite_sent_at` (gửi mời đánh giá 1 lần), `low_enrollment_alerted_at` (tránh job mỗi giờ spam cảnh báo thiếu sĩ số – FR-2.22), `low_enrollment_dismissed_at` (Quản lý bấm *"Vẫn mở lớp"* – UC32).
- **`sessions`:** Thêm trạng thái `DRAFT` vào `session_status` (tránh lớp Nháp khóa cứng phòng/HLV trên `btree_gist` trước khi mở đăng ký – UC23/UC24), thêm `reminder_sent_at` (nhắc buổi học trước 2 giờ – FR-2.17) và `attendance_locked_at` (chốt điểm danh 23:59 & báo cáo tỷ lệ có mặt – BR-12/UC39).
- **`otp_codes`:** Thêm `verified_at` cho luồng 2 bước (xác minh OTP xong mới sang bước đặt mật khẩu/đổi SĐT – UC01/02/05/08).
- **`coach_messages`:** Thêm `is_class_wide` (phân biệt gửi cả lớp vs 1 học viên – UC46).
- **`audit_logs`:** Đổi `entity_id` từ `bigint` → `varchar(100)` (hỗ trợ PK chuỗi của `system_settings` và PK ghép), thêm `entity_code varchar(50)` để lọc theo mã hiển thị (`DH00001234`, `M000123`… – UC40).
- **`system_settings`:** Thêm `group_name`, `default_value`, `unit` (hiển thị theo nhóm kèm giá trị mặc định & đơn vị – UC41) và dùng `xmin` làm RowVersion chặn sửa đè nhau.

### 4. Xóa mềm (Soft Delete) & Timestamp
- Áp dụng **xóa mềm (`deleted_at timestamptz`)** thay cho xóa cứng trên mọi bảng có thao tác xóa: `progress_notes`, `body_measurements`, `sports`, `courses`, `membership_plans`, `classes`, `holiday_closures` (kèm partial unique index `WHERE deleted_at IS NULL` ở PostgreSQL).
- Đồng bộ `created_at` / `updated_at` trên `sports`, `rooms`, `equipment`, `membership_plans`, `member_profiles`.

### 5. Chỉ mục (Indexes) bổ sung
- Bổ sung các index FK và truy vấn báo cáo/job hay dùng trên PostgreSQL: `refresh_tokens(expires_at)`, `courses(sport_id)`, `sessions(coach_id, starts_at)`, `sessions(room_id, starts_at)`, `memberships(status, end_date)`, `membership_adjustments(membership_id)`, `enrollments(status, choice_deadline)`, `orders(membership_id)`, `orders(enrollment_id)`, `invoices(order_id)`, `invoices(original_id)`, `refund_records(order_id, enrollment_id, payment_id, transfer_date)`, `attendances(member_id)`, `session_results(member_id)`, `coach_messages(class_id, sent_at)`, `coach_message_recipients(member_id, seen_at)`, `class_reviews(coach_id)`, `support_ticket_replies(ticket_id, created_at)`, `audit_logs(entity_code)`.

---

## `v1.0-2026-11-30` (Bản sao lưu gốc – 43 bảng, 7 module)

- Bản thiết kế ERD đầu tiên đi kèm SRS v0.7 (đã bỏ hàng chờ, bổ sung sức khỏe PAR-Q+ và chỉ số cơ thể UC50).
- Giữ nguyên trạng trong `docs/db/v1.0-2026-11-30/` để đối chiếu.
