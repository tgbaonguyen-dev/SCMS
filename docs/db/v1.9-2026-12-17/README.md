# ERD – Sports Center Management System (v1.9-2026-12-17)

Tài liệu này sinh tự động từ `db/v1.9-2026-12-17/scms.dbml` bằng `tools/gen_db_readme.js`. Không sửa tay; sửa file gốc rồi chạy lại.

Tổng cộng **46 bảng**, **97 quan hệ**, **23 enum**, chia **7 module**.

## 1. Các file

| File | Dùng để |
|---|---|
| `scms.dbml` | **File gốc**, chứa toàn bộ 46 bảng. Chỉ sửa ở đây |
| `modules/0-overview.dbml` | Sơ đồ tổng quan: 7 khối module và quan hệ phụ thuộc giữa chúng |
| `modules/1-identity.dbml` | Sơ đồ chi tiết module 1. Tài khoản và phân quyền |
| `modules/2-catalog.dbml` | Sơ đồ chi tiết module 2. Danh mục: môn, khóa học, phòng, thiết bị |
| `modules/3-scheduling.dbml` | Sơ đồ chi tiết module 3. Lớp và lịch |
| `modules/4-membership.dbml` | Sơ đồ chi tiết module 4. Gói thành viên và lượt vào |
| `modules/5-billing.dbml` | Sơ đồ chi tiết module 5. Đăng ký lớp và thanh toán |
| `modules/6-training.dbml` | Sơ đồ chi tiết module 6. Đào tạo và AI |
| `modules/7-support_system.dbml` | Sơ đồ chi tiết module 7. Hỗ trợ và hệ thống |
| `README.md` | Tài liệu này |

## 2. Mở sơ đồ trên dbdiagram.io

1. Vào https://dbdiagram.io, đăng nhập (tài khoản miễn phí là đủ), chọn **Create your diagram**.
2. Xóa toàn bộ đoạn mẫu ở khung soạn thảo bên trái.
3. Mở một file trong `db/modules/`, sao chép **toàn bộ** nội dung, dán vào khung soạn thảo. Sơ đồ hiện ở khung bên phải.
4. Đặt tên diagram theo file, ví dụ "SCMS – 5. Đăng ký lớp và thanh toán".
5. Nếu các bảng chồng lên nhau, bấm **Auto-arrange** trên thanh công cụ để dbdiagram tự sắp xếp. Sau đó kéo thả bảng cho gọn.
6. Khung **Hướng dẫn đọc** (sticky note) nằm cùng sơ đồ; kéo nó sang cạnh các bảng.
7. Lặp lại bước 1–6 cho từng file, bắt đầu từ `0-overview.dbml`. Mỗi file nên là một diagram riêng.

### Đọc sơ đồ

- **Bảng có màu** là bảng của module đang xem, hiện đủ cột. Mỗi module có một màu riêng, giống nhau ở mọi file.
- **Bảng màu xám** là bảng của module khác mà module này trỏ tới. Chỉ giữ khóa chính và tên, để thấy đường nối mà không rối.
- **Đường nối** đi từ cột khóa ngoại tới khóa chính. Đầu có dấu `*` là phía nhiều, đầu có số `1` là phía một. Ví dụ `orders.member_id *——1 users.id`: một người dùng có nhiều đơn.
- Mỗi sơ đồ chỉ vẽ quan hệ **đi ra** khỏi module. Quan hệ đi vào được vẽ ở module kia, nên sơ đồ Tài khoản không có 30 bảng khác bám vào.
- Rê chuột vào **tên bảng** để xem mô tả bảng, vào **tên cột** để xem ghi chú (khoảng giá trị, ý nghĩa, quy tắc).
- Biểu tượng chìa khóa là khóa chính. Cột in đậm hoặc có dấu `!` là bắt buộc (not null).

### Xuất hình để chèn vào báo cáo

1. Trên dbdiagram, chọn **Export → Export to PNG** (hoặc PDF).
2. Lưu với tên theo module, ví dụ `erd-5-billing.png`.
3. Trong file Word SRS, chèn hình vào cuối Phụ lục C hoặc một chương thiết kế dữ liệu riêng, mỗi module một hình, đặt tên "Hình C-1: ERD module …".

## 3. Quy ước thiết kế

| Quy ước | Chi tiết |
|---|---|
| Hệ quản trị | PostgreSQL, truy cập bằng EF Core + Npgsql |
| Đặt tên | Bảng và cột dạng snake_case, tên bảng số nhiều |
| Khóa chính | `smallint` (`roles`, `permissions`); `int` (bảng nghiệp vụ); `bigint` (5 bảng log/tần suất cao). Bảng nối dùng khóa chính ghép |
| Chuỗi và độ dài | Văn bản tự do lưu `text` (validate độ dài ở Backend bằng FluentValidation); chỉ giữ `varchar(n)` cho mã định danh cố định |
| Tiền | `bigint`, đơn vị VND, số nguyên, không âm (NFR-17) |
| Thời điểm | `timestamptz`, lưu UTC, hiển thị giờ Việt Nam. Ngày thuần dùng `date` |
| Trạng thái (Enum) | Lưu chuỗi `varchar(30)`, quản lý giá trị tại C# (`SCMS.Domain/Enums`). Enum trong DBML chỉ để hiển thị sơ đồ |
| Xóa mềm | Cột `deleted_at timestamptz` cho các bảng có thao tác xóa; unique kèm `WHERE deleted_at IS NULL` |
| Chống ghi đè đồng thời | Cột hệ thống `xmin` của PostgreSQL làm RowVersion cho `classes`, `orders`, `payments`, `system_settings` |
| Chống trùng lịch | Ràng buộc loại trừ (`btree_gist`) trên `sessions` (`WHERE status IN ('SCHEDULED', 'COMPLETED')`) và `holiday_closures` |
| Đăng ký trùng | Unique một phần trên `enrollments(class_id, member_id)` với trạng thái còn hiệu lực |
| Idempotent webhook | `payments.provider_txn_id` unique |
| Không sửa, không xóa | `invoices` (biên nhận) và `audit_logs` (trigger chặn UPDATE, DELETE) |
| Ngoài sơ đồ | Bảng của Hangfire (kể cả hàng đợi retry Email) nằm ở schema riêng, không vẽ |

## 4. Tổng quan module

| Module | Số bảng | File | Mô tả |
|---|:-:|---|---|
| 1. Tài khoản và phân quyền | 8 | `1-identity.dbml` | roles, users, member_profiles, coach_profiles, permissions, role_permissions, otp_codes, refresh_tokens |
| 2. Danh mục: môn, khóa học, phòng, thiết bị | 11 | `2-catalog.dbml` | sports, courses, room_types, equipment_units, rooms, coach_sports, room_sports, equipment, room_equipment, room_closures, holiday_closures |
| 3. Lớp và lịch | 2 | `3-scheduling.dbml` | classes, sessions |
| 4. Gói thành viên và lượt vào | 4 | `4-membership.dbml` | membership_plans, memberships, membership_adjustments, check_ins |
| 5. Đăng ký lớp và thanh toán | 5 | `5-billing.dbml` | enrollments, orders, payments, invoices, refund_records |
| 6. Đào tạo và AI | 10 | `6-training.dbml` | attendances, session_results, training_plans, training_plan_versions, progress_notes, coach_messages, coach_message_recipients, class_reviews, body_measurements, ai_recommendations |
| 7. Hỗ trợ và hệ thống | 6 | `7-support_system.dbml` | support_tickets, support_ticket_images, support_ticket_replies, notifications, audit_logs, system_settings |

## 5. Từ điển dữ liệu

### 1. Tài khoản và phân quyền

#### `roles`

Bốn vai trò cố định: Quản lý, Huấn luyện viên, Học viên, Lễ tân. Dữ liệu khởi tạo, không thêm vai trò mới. Mỗi tài khoản có đúng một vai trò.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | smallint | PK | Có |  |
| `code` | varchar(20) | Unique | Có | MANAGER, COACH, MEMBER, RECEPTIONIST |
| `name` | text |  | Có |  |



#### `users`

Mọi tài khoản (Học viên và nhân sự). Đăng nhập bằng Email + mật khẩu. SĐT chỉ là thông tin liên hệ tùy chọn. Trạng thái Chưa kích hoạt (Lễ tân tạo hộ, chưa có mật khẩu), Hoạt động, Đã khóa. Dùng ở UC01–UC12.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `email` | text |  | Có | Định danh đăng nhập duy nhất không phân biệt hoa thường (LOWER(BTRIM(email))) |
| `password_hash` | text |  |  | Null khi tài khoản Chưa kích hoạt |
| `full_name` | text |  | Có |  |
| `phone` | varchar(10) |  |  | Số điện thoại liên hệ tùy chọn, không bắt buộc |
| `role_id` | smallint | FK → `roles.id` | Có |  |
| `status` | account_status |  | Có | Mặc định ACTIVE.  |
| `must_change_password` | boolean |  | Có | Mặc định false. Mật khẩu tạm của nhân sự |
| `failed_login_count` | smallint |  | Có | Mặc định 0.  |
| `login_locked_until` | timestamptz |  |  | Tạm khóa 15 phút sau 5 lần sai |
| `lock_reason` | text |  |  |  |
| `last_login_at` | timestamptz |  |  |  |
| `created_by` | int | FK → `users.id` |  | Lễ tân đăng ký hộ, Quản lý tạo nhân sự |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(role_id)`; `(status)`; `(phone)`.

#### `member_profiles`

Hồ sơ riêng của Học viên, quan hệ 1–1 với users. Gồm mã thành viên, mục tiêu, ghi chú chấn thương, người liên hệ khẩn cấp, sự đồng ý cho AI và khai báo sức khỏe (9 câu dựa trên PAR-Q+). Dùng ở UC07.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `user_id` | int | PK, FK → `users.id` | Có |  |
| `member_code` | varchar(7) | Unique | Có | M + 6 chữ số |
| `date_of_birth` | date |  | Có |  |
| `gender` | gender |  | Có |  |
| `avatar_url` | text |  |  |  |
| `training_goal` | text |  |  |  |
| `injury_note` | text |  |  | Chỉ Huấn luyện viên phụ trách và Quản lý xem |
| `health_answers` | jsonb |  |  | 9 câu khai báo dựa trên PAR-Q+: {heart_or_bp, chest_pain, dizziness, chronic_condition, medication, bone_joint, supervised_only, pregnant, recent_surgery}, mỗi câu true/false/null |
| `has_health_flag` | boolean |  | Có | Mặc định false. Có ít nhất một câu Có, để hiện cảnh báo cho Huấn luyện viên |
| `health_note` | text |  |  |  |
| `health_declared_at` | timestamptz |  |  |  |
| `emergency_contact_name` | text |  |  | Bắt buộc nếu dưới 16 tuổi |
| `emergency_contact_phone` | varchar(10) |  |  |  |
| `ai_consent` | boolean |  | Có | Mặc định false.  |
| `ai_consent_at` | timestamptz |  |  |  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |



#### `coach_profiles`

Hồ sơ công khai của Huấn luyện viên, quan hệ 1–1 với users. Hiện trên trang lớp và trang Huấn luyện viên. Dùng ở UC18.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `user_id` | int | PK, FK → `users.id` | Có |  |
| `photo_url` | text |  |  |  |
| `bio` | text |  |  |  |
| `years_experience` | smallint |  |  | 0–60 |
| `specialties` | text |  |  |  |
| `certifications` | text[] |  |  | Tối đa 20 dòng |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |



#### `permissions`

Danh mục 34 mã, gồm 33 quyền hiện hành và coach_profile.edit_own đã ngừng sử dụng. parent_id là quyền cha: bật con thì bật cha, tắt cha thì tắt con. Dữ liệu khởi tạo.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | smallint | PK | Có |  |
| `code` | varchar(50) | Unique | Có | Ví dụ payment.cash |
| `name` | text |  | Có |  |
| `group_name` | varchar(50) |  | Có |  |
| `parent_id` | smallint | FK → `permissions.id` |  | Quyền cha (phụ thuộc) |



#### `role_permissions`

Quyền của từng vai trò. Có dòng nghĩa là vai trò đó được phép nhận quyền. is_enabled là đang bật, is_core là quyền lõi luôn bật, is_default dùng cho nút Khôi phục mặc định. Chỉ có dòng cho Huấn luyện viên và Lễ tân. Dùng ở UC13.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `role_id` | smallint | PK, FK → `roles.id` | Có |  |
| `permission_id` | smallint | PK, FK → `permissions.id` | Có |  |
| `is_core` | boolean |  | Có | Mặc định false. Quyền lõi, luôn bật |
| `is_default` | boolean |  | Có | Giá trị mặc định để khôi phục |
| `is_enabled` | boolean |  | Có |  |
| `updated_by` | int | FK → `users.id` |  |  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |



#### `otp_codes`

Mã OTP gửi qua Email cho đăng ký, kích hoạt, quên mật khẩu, đổi Email. Chỉ lưu bản băm. Hết hạn 5 phút, sai tối đa 5 lần.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | bigint | PK | Có | Tự tăng. |
| `email` | text |  | Có |  |
| `purpose` | otp_purpose |  | Có |  |
| `user_id` | int | FK → `users.id` |  |  |
| `code_hash` | text |  | Có |  |
| `expires_at` | timestamptz |  | Có | 5 phút |
| `attempt_count` | smallint |  | Có | Mặc định 0. Tối đa 5 |
| `verified_at` | timestamptz |  |  | Đã xác minh OTP (bước 4), chờ hoàn tất đặt mật khẩu/đổi Email |
| `consumed_at` | timestamptz |  |  | Đã hoàn tất bước cuối |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(email, purpose, created_at)`.

#### `refresh_tokens`

Phiên đăng nhập. Thu hồi khi đăng xuất, đổi mật khẩu, khóa tài khoản, đổi Email.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | bigint | PK | Có | Tự tăng. |
| `user_id` | int | FK → `users.id` | Có |  |
| `token_hash` | text | Unique | Có |  |
| `expires_at` | timestamptz |  | Có |  |
| `revoked_at` | timestamptz |  |  |  |
| `device_info` | text |  |  |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(user_id)`; `(expires_at)`.

### 2. Danh mục: môn, khóa học, phòng, thiết bị

#### `sports`

Danh mục môn học (Yoga, Bơi, Boxing…). Môn đã có khóa học thì chỉ ngừng sử dụng, không xóa. Dùng ở UC20.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `name` | text |  | Có | Unique không phân biệt hoa thường WHERE deleted_at IS NULL |
| `description` | text |  |  |  |
| `image_url` | text |  |  |  |
| `status` | active_status |  | Có | Mặc định ACTIVE.  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |
| `deleted_at` | timestamptz |  |  | Xóa mềm khi chưa có khóa học (UC20) |



#### `courses`

Khóa học: mẫu do Quản lý soạn gồm số buổi chuẩn, sĩ số tối thiểu, mục tiêu đầu ra, đề cương. Lớp được mở từ khóa học. Không sửa khi có lớp đang mở hoặc đang học. Dùng ở UC22.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `sport_id` | int | FK → `sports.id` | Có |  |
| `name` | text |  | Có | Unique theo (sport_id, LOWER(TRIM(name))) WHERE deleted_at IS NULL |
| `level` | course_level |  |  |  |
| `standard_sessions` | smallint |  | Có | 1–100 |
| `min_capacity` | smallint |  |  | Cảnh báo thiếu sĩ số |
| `learning_outcome` | text |  | Có |  |
| `syllabus` | text |  | Có | Tối đa 10.000 ký tự (validate ở BE) |
| `status` | course_status |  | Có | Mặc định ACTIVE.  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |
| `deleted_at` | timestamptz |  |  | Xóa mềm khi chưa từng có lớp (UC22) |

Chỉ mục: `(sport_id)`.

#### `room_types`

Danh mục loại phòng tập. Tên tối đa 150 ký tự, duy nhất không phân biệt hoa thường.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `name` | text | Unique | Có |  |

Chỉ mục: `(lower(name))` unique.

#### `equipment_units`

Đơn vị tính thiết bị. Tên tối đa 50 ký tự, duy nhất không phân biệt hoa thường.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `name` | text | Unique | Có |  |

Chỉ mục: `(lower(name))` unique.

#### `rooms`

Phòng tập: sức chứa, diện tích, vị trí, ảnh. Phòng Ngừng sử dụng không xếp được lớp mới. Dùng ở UC21.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `name` | text |  | Có | Unique không phân biệt hoa thường |
| `room_type` | text | FK → `room_types.name` | Có | ON UPDATE CASCADE, ON DELETE RESTRICT |
| `capacity` | smallint |  | Có | 1–500 |
| `area_m2` | numeric(8,2) |  |  |  |
| `location` | text |  |  |  |
| `description` | text |  |  |  |
| `image_urls` | text[] |  |  | Tối đa 10 ảnh |
| `status` | active_status |  | Có | Mặc định ACTIVE.  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |



#### `coach_sports`

Bộ môn Manager đã gán cho HLV để kiểm tra khi phân công dạy thay.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `coach_id` | int | PK, FK → `users.id` | Có |  |
| `sport_id` | int | PK, FK → `sports.id` | Có |  |



#### `room_sports`

Môn phù hợp của từng phòng (nhiều–nhiều). Lớp chỉ xếp vào phòng phù hợp với môn của khóa (BR-15).

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `room_id` | int | PK, FK → `rooms.id` | Có |  |
| `sport_id` | int | PK, FK → `sports.id` | Có |  |



#### `equipment`

Danh mục loại thiết bị (tạ, thảm, máy cardio…). Hỗ trợ xóa mềm (deleted_at). Dùng ở UC21.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `name` | text |  | Có | Unique không phân biệt hoa thường khi chưa xóa mềm |
| `group_name` | varchar(30) |  | Có | EquipmentCategory: FITNESS_MACHINE, WEIGHT, SPORT_EQUIPMENT, TRAINING_ACCESSORY, AQUATIC_EQUIPMENT, ELECTRONIC, FACILITY, OTHER |
| `unit` | text | FK → `equipment_units.name` | Có | ON UPDATE CASCADE, ON DELETE RESTRICT |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |
| `deleted_at` | timestamptz |  |  | Xóa mềm thiết bị chưa gắn phòng/phiếu hỗ trợ (UC21) |



#### `room_equipment`

Số lượng từng thiết bị trong từng phòng: tổng và đang hỏng. Báo hỏng qua phiếu hỗ trợ loại Cơ sở vật chất.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `room_id` | int | PK, FK → `rooms.id` | Có |  |
| `equipment_id` | int | PK, FK → `equipment.id` | Có |  |
| `total_qty` | int |  | Có | 1–9.999 |
| `broken_qty` | int |  | Có | Mặc định 0. 0 ≤ broken ≤ total |



#### `room_closures`

Chặn phòng theo khoảng thời gian (bảo trì, sự kiện, khác). Không xếp lớp hay buổi mới vào khoảng bị chặn. Dùng ở UC25.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `room_id` | int | FK → `rooms.id` | Có |  |
| `starts_at` | timestamptz |  | Có |  |
| `ends_at` | timestamptz |  | Có |  |
| `closure_type` | closure_type |  | Có |  |
| `note` | text |  |  |  |
| `status` | closure_status |  | Có | Mặc định ACTIVE.  |
| `created_by` | int | FK → `users.id` | Có |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(room_id, starts_at)`.

#### `holiday_closures`

Ngày nghỉ lễ do Quản lý nhập tay. Buổi rơi vào ngày nghỉ bị bỏ qua khi sinh lịch. Ràng buộc loại trừ btree_gist trên daterange(start_date, end_date, []) WHERE deleted_at IS NULL chống giao nhau. Dùng ở UC26.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `name` | text |  | Có |  |
| `start_date` | date |  | Có |  |
| `end_date` | date |  | Có |  |
| `created_by` | int | FK → `users.id` | Có |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `deleted_at` | timestamptz |  |  | Xóa mềm ngày nghỉ (UC26) |



### 3. Lớp và lịch

#### `classes`

Lớp: một đợt mở của một khóa học, có Huấn luyện viên phụ trách, phòng, sĩ số, giá, quy tắc lặp (ISO 8601). Vòng đời Nháp → Mở đăng ký → Đang diễn ra → Kết thúc, hoặc Đã hủy. Dùng cột xmin của PostgreSQL làm RowVersion. Dùng ở UC23, UC24, UC32.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `course_id` | int | FK → `courses.id` | Có |  |
| `name` | text |  | Có |  |
| `coach_id` | int | FK → `users.id` | Có | Huấn luyện viên phụ trách |
| `room_id` | int | FK → `rooms.id` | Có | Phòng mặc định khi sinh lịch |
| `capacity` | smallint |  | Có | ≤ sức chứa phòng (BR-14) |
| `price` | bigint |  | Có | Có thể bằng 0 |
| `start_date` | date |  | Có |  |
| `end_date` | date |  | Có | Tự tính khi sinh đủ số buổi |
| `days_of_week` | smallint[] |  | Có | ISO 8601: 1=Thứ 2 .. 7=Chủ nhật, ví dụ {1,3,5} |
| `start_time` | time |  | Có |  |
| `end_time` | time |  | Có |  |
| `status` | class_status |  | Có | Mặc định DRAFT.  |
| `cancel_reason` | text |  |  |  |
| `is_emergency` | boolean |  | Có | Mặc định false.  |
| `cancelled_at` | timestamptz |  |  |  |
| `finished_at` | timestamptz |  |  | Thời điểm thực tế lớp chuyển Kết thúc (mốc tính 14 ngày đánh giá UC48) |
| `review_invite_sent_at` | timestamptz |  |  | Tránh job gửi trùng lời mời đánh giá |
| `low_enrollment_alerted_at` | timestamptz |  |  | Tránh job mỗi giờ cảnh báo trùng thiếu sĩ số (FR-2.22) |
| `low_enrollment_dismissed_at` | timestamptz |  |  | Quản lý bấm Vẫn mở lớp để đóng cảnh báo (UC32) |
| `created_by` | int | FK → `users.id` | Có |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |
| `deleted_at` | timestamptz |  |  | Xóa mềm lớp ở trạng thái Nháp (UC24) |

Chỉ mục: `(course_id)`; `(coach_id)`; `(status)`.

#### `sessions`

Buổi học sinh từ quy tắc lặp của lớp, đủ số buổi chuẩn. Buổi của lớp Nháp ở trạng thái DRAFT (chưa khóa phòng/HLV); khi Mở đăng ký chuyển sang SCHEDULED. Ràng buộc loại trừ (btree_gist) trên tstzrange(starts_at, ends_at) WHERE status IN (SCHEDULED, COMPLETED): không trùng phòng, không trùng Huấn luyện viên (FR-2.5). Dùng ở UC23, UC30, UC31.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `class_id` | int | FK → `classes.id` | Có |  |
| `session_type` | varchar(30) |  | Có | Mặc định REGULAR. REGULAR, MAKEUP, EXTRA |
| `makeup_for_session_id` | int | FK → `sessions.id` |  | One non-cancelled replacement per cancelled session in the same class |
| `seq_no` | smallint |  | Có |  |
| `starts_at` | timestamptz |  | Có |  |
| `ends_at` | timestamptz |  | Có |  |
| `room_id` | int | FK → `rooms.id` | Có |  |
| `coach_id` | int | FK → `users.id` | Có | Huấn luyện viên dạy buổi này (phụ trách hoặc dạy thay) |
| `is_substitute` | boolean |  | Có | Mặc định false.  |
| `status` | session_status |  | Có | Mặc định DRAFT.  |
| `cancel_reason` | text |  |  |  |
| `is_emergency` | boolean |  | Có | Mặc định false.  |
| `reminder_sent_at` | timestamptz |  |  | Tránh job mỗi 5 phút gửi trùng nhắc buổi 2 giờ (FR-2.17) |
| `attendance_locked_at` | timestamptz |  |  | Thời điểm job chốt điểm danh & kết quả (BR-12, UC39) |

Chỉ mục: `(class_id, seq_no)` unique; `(starts_at)`; `(coach_id, starts_at)`; `(room_id, starts_at)`.

### 4. Gói thành viên và lượt vào

#### `membership_plans`

Danh mục gói thành viên: giá, thời hạn (1–180 ngày). Gói đã bán thì chỉ ngừng bán, không xóa. Dùng ở UC14.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `name` | text |  | Có | Unique không phân biệt hoa thường WHERE deleted_at IS NULL |
| `price` | bigint |  | Có | > 0 |
| `duration_days` | smallint |  | Có | 1–180 |
| `description` | text |  |  |  |
| `is_on_sale` | boolean |  | Có | Mặc định true.  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |
| `deleted_at` | timestamptz |  |  | Xóa mềm khi chưa từng bán (UC14) |



#### `memberships`

Gói Học viên đã mua. Mua khi còn hạn thì gói mới nối tiếp (Chờ hiệu lực). Tổng thời hạn còn lại khi mua ≤ 180 ngày (BR-10). Dùng ở UC15.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `member_id` | int | FK → `users.id` | Có |  |
| `plan_id` | int | FK → `membership_plans.id` | Có |  |
| `duration_days` | smallint |  | Có | Snapshot thời hạn gói lúc tạo đơn (dùng tính lại ngày khi tiền về trễ) |
| `start_date` | date |  | Có |  |
| `end_date` | date |  | Có |  |
| `price` | bigint |  | Có | Snapshot giá tại thời điểm mua |
| `status` | membership_status |  | Có | Mặc định PENDING_PAYMENT.  |
| `expiry_reminded_at` | timestamptz |  |  | Đã gửi nhắc sắp hết hạn 7 ngày (FR-1.13); reset NULL khi cộng bù ngày |
| `created_by` | int | FK → `users.id` |  |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(member_id, end_date)`; `(status, end_date)`.

#### `membership_adjustments`

Lịch sử cộng bù ngày vào gói, bắt buộc lý do, được vượt trần 180 ngày. Dùng ở UC16.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `membership_id` | int | FK → `memberships.id` | Có |  |
| `days` | smallint |  | Có | 1–90 |
| `reason` | text |  | Có |  |
| `adjusted_by` | int | FK → `users.id` | Có |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(membership_id)`.

#### `check_ins`

Lượt vào trung tâm do Lễ tân bấm ghi nhận. Chỉ ghi cho tài khoản không bị khóa có gói còn hiệu lực hoặc đã đăng ký thành công lớp sắp khai giảng hay đang học (BR-13). Dùng ở UC10.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | bigint | PK | Có | Tự tăng. |
| `member_id` | int | FK → `users.id` | Có |  |
| `checked_in_at` | timestamptz |  | Có | Mặc định now().  |
| `recorded_by` | int | FK → `users.id` | Có |  |

Chỉ mục: `(member_id, checked_in_at)`.

### 5. Đăng ký lớp và thanh toán

#### `enrollments`

Đăng ký lớp của Học viên. Unique một phần (class_id, member_id) với trạng thái Chờ thanh toán, Đã đăng ký, nên đăng ký lại được sau khi hết hạn. Khi trung tâm hủy lớp: Chờ chọn → Đã chuyển lớp hoặc Chờ hoàn tiền → Đã hoàn. Dùng ở UC27, UC28, UC32, UC33.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `class_id` | int | FK → `classes.id` | Có |  |
| `member_id` | int | FK → `users.id` | Có |  |
| `status` | enrollment_status |  | Có | Mặc định PENDING_PAYMENT.  |
| `enrolled_at` | timestamptz |  |  |  |
| `cancelled_at` | timestamptz |  |  |  |
| `choice_deadline` | timestamptz |  |  | Hạn chọn phương án khi lớp bị hủy (7 ngày) |
| `transferred_to_id` | int | FK → `enrollments.id` |  | Đăng ký mới khi chuyển lớp |
| `created_by` | int | FK → `users.id` |  | Lễ tân đăng ký hộ |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(class_id, member_id)` – Unique một phần: chỉ với PENDING_PAYMENT, ENROLLED; `(member_id)`; `(status, choice_deadline)`.

#### `orders`

Đơn thanh toán cho đúng một gói hoặc một đăng ký lớp. Hết hạn sau 15 phút. Partial unique (member_id) WHERE order_type = MEMBERSHIP AND status = PENDING (UC15). Dùng cột xmin làm RowVersion. Dùng ở UC15, UC27, UC35–UC37.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `order_code` | varchar(10) | Unique | Có | DH + 8 chữ số, dùng làm nội dung chuyển khoản |
| `member_id` | int | FK → `users.id` | Có |  |
| `order_type` | order_type |  | Có |  |
| `membership_id` | int | FK → `memberships.id` |  |  |
| `enrollment_id` | int | FK → `enrollments.id` |  |  |
| `source_enrollment_id` | int | FK → `enrollments.id` |  | Đăng ký AWAITING_CHOICE cũ cần đóng khi trả xong đơn CLASS_DIFFERENCE (UC33) |
| `source_order_id` | int | FK → `orders.id` |  | Đơn NEEDS_REVIEW cũ cần đóng khi trả xong đơn CLASS_DIFFERENCE (UC37) |
| `amount` | bigint |  | Có |  |
| `status` | order_status |  | Có | Mặc định PENDING.  |
| `expires_at` | timestamptz |  | Có | 15 phút sau khi tạo |
| `paid_at` | timestamptz |  |  |  |
| `reconciled_at` | timestamptz |  |  | Đã đối soát với nhà cung cấp thanh toán (FR-3.5) |
| `provider_ref` | varchar(100) |  |  | Mã link hoặc QR ở dịch vụ thanh toán |
| `qr_created_at` | timestamptz |  |  |  |
| `qr_issued_by` | int | FK → `users.id` |  |  |
| `qr_blocked_at` | timestamptz |  |  |  |
| `qr_cancel_pending` | boolean |  | Có | Mặc định false. Cờ yêu cầu hủy QR sau khi đơn hết hạn, job thử lại khi lỗi |
| `qr_content` | text |  |  |  |
| `review_reason` | review_reason |  |  |  |
| `resolution` | resolution |  |  |  |
| `resolved_by` | int | FK → `users.id` |  |  |
| `resolved_at` | timestamptz |  |  |  |
| `resolution_note` | text |  |  |  |
| `created_by` | int | FK → `users.id` |  |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(provider_ref)` unique; `(qr_issued_by, qr_created_at)`; `(member_id, qr_blocked_at)`; `(status, expires_at)`; `(member_id)`; `(membership_id)`; `(enrollment_id)`.

#### `payments`

Giao dịch thực nhận (VietQR hoặc tiền mặt). provider_txn_id unique để webhook không ghi trùng. is_duplicate đánh dấu Trả trùng. Dùng cột xmin làm RowVersion khi xử lý trả trùng. Dùng ở UC35, UC36, UC37.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `order_id` | int | FK → `orders.id` | Có |  |
| `method` | payment_method |  | Có |  |
| `amount` | bigint |  | Có |  |
| `provider_txn_id` | varchar(100) | Unique |  | Idempotent webhook (FR-3.4) |
| `received_at` | timestamptz |  | Có |  |
| `cash_received` | bigint |  |  | Tiền khách đưa, để tính tiền thối |
| `collected_by` | int | FK → `users.id` |  | Người thu tiền mặt |
| `note` | text |  |  | Ghi chú khi thu tiền mặt (UC36) |
| `is_duplicate` | boolean |  | Có | Mặc định false. Trả trùng |
| `duplicate_resolved_by` | int | FK → `users.id` |  | Người xử lý hoàn tiền cho giao dịch trả trùng (UC37) |
| `duplicate_resolved_at` | timestamptz |  |  | NULL = chưa xử lý, NOT NULL = đã hoàn tiền |
| `raw_payload` | jsonb |  |  |  |

Chỉ mục: `(order_id)`; `(collected_by, received_at)`.

#### `invoices`

Biên nhận thanh toán (không phải hóa đơn điện tử). Không sửa, không xóa (BR-8, trigger chặn UPDATE/DELETE). Hủy hoặc điều chỉnh tạo dòng mới trỏ về bản gốc. Dùng ở UC38.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `receipt_no` | varchar(20) | Unique | Có | BN2026-000123 |
| `kind` | receipt_kind |  | Có | Mặc định ORIGINAL.  |
| `order_id` | int | FK → `orders.id` | Có |  |
| `payment_id` | int | FK → `payments.id` |  |  |
| `original_id` | int | FK → `invoices.id` |  | Biên nhận gốc của bản hủy/điều chỉnh; partial unique (original_id) WHERE kind = VOID |
| `payer_name` | text |  | Có |  |
| `content` | text |  | Có |  |
| `amount` | bigint |  | Có |  |
| `reason` | text |  |  |  |
| `issued_by` | int | FK → `users.id` |  |  |
| `issued_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(order_id)`; `(original_id)`.

#### `refund_records`

Ghi nhận hoàn tiền làm ngoài hệ thống, kèm mã giao dịch ngân hàng. CHECK đúng 1 trong 3 FK (order_id, enrollment_id, payment_id) NOT NULL. Dùng ở UC37.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `order_id` | int | FK → `orders.id` |  |  |
| `enrollment_id` | int | FK → `enrollments.id` |  |  |
| `payment_id` | int | FK → `payments.id` |  | Khoản trả trùng được hoàn |
| `amount` | bigint |  | Có |  |
| `transfer_date` | date |  | Có |  |
| `reference_code` | varchar(50) |  | Có | Mã giao dịch ngân hàng |
| `note` | text |  |  | Ghi chú khi ghi nhận hoàn tiền (UC37) |
| `recorded_by` | int | FK → `users.id` | Có |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(transfer_date, upper(btrim(reference_code)))` unique; `(order_id)`; `(enrollment_id)`; `(payment_id)`; `(transfer_date)`.

### 6. Đào tạo và AI

#### `attendances`

Điểm danh từng buổi: Có mặt, Đi trễ, Vắng. Chốt lúc 23:59 ngày diễn ra buổi, sau đó chỉ Quản lý sửa (BR-12). Dùng ở UC42.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `session_id` | int | FK → `sessions.id` | Có |  |
| `member_id` | int | FK → `users.id` | Có |  |
| `status` | attendance_status |  | Có |  |
| `recorded_by` | int | FK → `users.id` |  | NULL chỉ khi hệ thống chốt Vắng (ABSENT) |
| `recorded_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(session_id, member_id)` unique; `(member_id)`.

#### `session_results`

Kết quả buổi học của từng học viên có mặt: mức hoàn thành 1–5, ghi chú, các chỉ số (jsonb). Cùng hạn chốt với điểm danh. Dùng ở UC43.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `session_id` | int | FK → `sessions.id` | Có |  |
| `member_id` | int | FK → `users.id` | Có |  |
| `completion_level` | smallint |  | Có | 1–5 |
| `note` | text |  |  |  |
| `metrics` | jsonb |  |  | Tối đa 10 chỉ số dạng [{name, value, unit}], ví dụ Plank 90 giây |
| `recorded_by` | int | FK → `users.id` | Có |  |
| `recorded_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(session_id, member_id)` unique; `(member_id)`.

#### `training_plans`

Kế hoạch tập của lớp (member_id null) hoặc của một học viên. Nội dung nằm ở bảng phiên bản. Hỗ trợ xóa mềm (deleted_at). Dùng ở UC44.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `class_id` | int | FK → `classes.id` | Có |  |
| `member_id` | int | FK → `users.id` |  | Null = kế hoạch cả lớp |
| `created_by` | int | FK → `users.id` | Có |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `deleted_at` | timestamptz |  |  | Xóa mềm kế hoạch tập bởi HLV (UC44) |

Chỉ mục: `(class_id, member_id)`.

#### `training_plan_versions`

Các phiên bản của kế hoạch tập. Mỗi lần sửa tạo phiên bản mới, giữ phiên bản cũ.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `plan_id` | int | FK → `training_plans.id` | Có |  |
| `version_no` | int |  | Có |  |
| `title` | text |  | Có |  |
| `content` | text |  | Có |  |
| `effective_from` | date |  | Có |  |
| `effective_to` | date |  | Có |  |
| `created_by` | int | FK → `users.id` | Có |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(plan_id, version_no)` unique.

#### `progress_notes`

Nhận xét tiến độ tự do của Huấn luyện viên cho học viên. Sửa, xóa mềm được trong 24 giờ. Dùng ở UC45.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `class_id` | int | FK → `classes.id` | Có |  |
| `member_id` | int | FK → `users.id` | Có |  |
| `coach_id` | int | FK → `users.id` | Có |  |
| `content` | text |  | Có |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  |  |  |
| `deleted_at` | timestamptz |  |  | Xóa mềm trong 24 giờ (UC45) |

Chỉ mục: `(member_id, class_id)`.

#### `coach_messages`

Thông báo hoặc bài tập về nhà Huấn luyện viên gửi cho lớp hoặc một học viên. Gửi rồi không sửa. Dùng ở UC46.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `class_id` | int | FK → `classes.id` | Có |  |
| `coach_id` | int | FK → `users.id` | Có |  |
| `is_class_wide` | boolean |  | Có | Mặc định false. true = gửi cả lớp, false = gửi một học viên (UC46) |
| `title` | text |  | Có |  |
| `content` | text |  | Có |  |
| `is_homework` | boolean |  | Có | Mặc định false.  |
| `due_date` | date |  |  |  |
| `send_email` | boolean |  | Có | Mặc định false.  |
| `sent_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(class_id, sent_at)`.

#### `coach_message_recipients`

Người nhận của từng tin và thời điểm đã xem.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `message_id` | int | PK, FK → `coach_messages.id` | Có |  |
| `member_id` | int | PK, FK → `users.id` | Có |  |
| `seen_at` | timestamptz |  |  |  |

Chỉ mục: `(member_id, seen_at)`.

#### `class_reviews`

Đánh giá lớp và Huấn luyện viên của học viên sau khi lớp kết thúc, mỗi người một lần, trong 14 ngày. Huấn luyện viên chỉ xem điểm trung bình. Dùng ở UC48.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `class_id` | int | FK → `classes.id` | Có |  |
| `member_id` | int | FK → `users.id` | Có |  |
| `coach_id` | int | FK → `users.id` | Có | Huấn luyện viên phụ trách lúc lớp kết thúc |
| `class_rating` | smallint |  | Có | 1–5 |
| `coach_rating` | smallint |  | Có | 1–5 |
| `comment` | text |  |  |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(class_id, member_id)` unique; `(coach_id)`.

#### `body_measurements`

Lịch sử chỉ số cơ thể theo ngày: cơ bản, thành phần cơ thể, vòng đo, sinh hiệu. Mọi chỉ số không bắt buộc, cần ít nhất một. BMI và tỷ lệ eo/hông do hệ thống tính. Người nhập sửa, xóa mềm trong 24 giờ. Dùng ở UC50.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `member_id` | int | FK → `users.id` | Có |  |
| `measured_on` | date |  | Có |  |
| `method` | measurement_method |  |  |  |
| `weight_kg` | numeric(4,1) |  |  | 20–300 |
| `height_cm` | numeric(4,1) |  |  | 100–250 |
| `bmi` | numeric(4,1) |  |  | Hệ thống tính khi có cân nặng và chiều cao |
| `body_fat_pct` | numeric(3,1) |  |  | 3–70 |
| `skeletal_muscle_kg` | numeric(4,1) |  |  | 5–100 |
| `visceral_fat_level` | smallint |  |  | 1–30, theo thang của máy đo |
| `bmr_kcal` | smallint |  |  | 500–5000 |
| `waist_cm` | numeric(4,1) |  |  |  |
| `hip_cm` | numeric(4,1) |  |  |  |
| `waist_hip_ratio` | numeric(3,2) |  |  | Hệ thống tính khi có eo và hông |
| `chest_cm` | numeric(4,1) |  |  |  |
| `arm_cm` | numeric(4,1) |  |  |  |
| `thigh_cm` | numeric(4,1) |  |  |  |
| `resting_hr` | smallint |  |  | 30–220 lần/phút |
| `bp_systolic` | smallint |  |  | mmHg |
| `bp_diastolic` | smallint |  |  | mmHg, nhỏ hơn tâm thu |
| `note` | text |  |  |  |
| `recorded_by` | int | FK → `users.id` | Có | Học viên hoặc Huấn luyện viên phụ trách |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  |  |  |
| `deleted_at` | timestamptz |  |  | Xóa mềm trong 24 giờ (UC50) |

Chỉ mục: `(member_id, measured_on)`.

#### `ai_recommendations`

Mỗi lần Huấn luyện viên yêu cầu gợi ý bài tập: ngữ cảnh đã ẩn danh, kết quả, trạng thái. AI không tự lưu vào kế hoạch. Lần lỗi được hoàn lượt. Dùng ở UC49.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `coach_id` | int | FK → `users.id` | Có |  |
| `class_id` | int | FK → `classes.id` | Có |  |
| `member_id` | int | FK → `users.id` |  | Null = cả lớp |
| `request_note` | text |  |  |  |
| `context_snapshot` | jsonb |  | Có | Ngữ cảnh đã ẩn danh |
| `status` | ai_status |  | Có | Mặc định PROCESSING.  |
| `result` | jsonb |  |  | Danh sách bài tập |
| `error_message` | text |  |  |  |
| `counts_toward_limit` | boolean |  | Có | Mặc định true. Lần lỗi được hoàn lượt |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `completed_at` | timestamptz |  |  |  |
| `applied_plan_id` | int | FK → `training_plans.id` |  | Kế hoạch tập đã áp dụng gợi ý (nếu có) |
| `applied_at` | timestamptz |  |  | Thời điểm HLV áp dụng gợi ý vào kế hoạch |

Chỉ mục: `(coach_id, created_at)`.

### 7. Hỗ trợ và hệ thống

#### `support_tickets`

Phiếu hỗ trợ: Học viên tạo, Lễ tân tạo hộ, Huấn luyện viên báo hỏng thiết bị. Trạng thái Mới → Đang xử lý → Đã xong. Dùng ở UC17.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `owner_id` | int | FK → `users.id` | Có | Người yêu cầu (Học viên, Huấn luyện viên hoặc Lễ tân) |
| `created_by` | int | FK → `users.id` | Có | Khác owner khi Lễ tân tạo hộ |
| `category` | ticket_category |  | Có |  |
| `title` | text |  | Có |  |
| `content` | text |  | Có |  |
| `room_id` | int | FK → `rooms.id` |  | Bắt buộc với FACILITY |
| `equipment_id` | int | FK → `equipment.id` |  |  |
| `status` | ticket_status |  | Có | Mặc định NEW.  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(status, created_at)`; `(owner_id)`.

#### `support_ticket_images`

Ảnh riêng tư của phiếu hỗ trợ, tối đa ba ảnh và 5 MB mỗi ảnh.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `ticket_id` | int | PK, FK → `support_tickets.id` | Có |  |
| `position` | int | PK | Có |  |
| `content_type` | text |  | Có |  |
| `content` | bytea |  | Có |  |



#### `support_ticket_replies`

Phản hồi trên phiếu hỗ trợ, kèm trạng thái sau phản hồi.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | int | PK | Có | Tự tăng. |
| `ticket_id` | int | FK → `support_tickets.id` | Có |  |
| `author_id` | int | FK → `users.id` | Có |  |
| `content` | text |  | Có |  |
| `status_after` | ticket_status |  |  |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(ticket_id, created_at)`.

#### `notifications`

Thông báo trong ứng dụng của từng người dùng. Việc gửi Email (kèm retry khi lỗi) chạy trực tiếp qua Hangfire.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | bigint | PK | Có | Tự tăng. |
| `user_id` | int | FK → `users.id` | Có |  |
| `event_type` | varchar(50) |  | Có |  |
| `title` | text |  | Có |  |
| `content` | text |  | Có |  |
| `link` | text |  |  |  |
| `read_at` | timestamptz |  |  |  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(user_id, read_at)`.

#### `audit_logs`

Nhật ký thao tác quan trọng: ai, làm gì, lúc nào, giá trị cũ và mới, lý do. Chỉ thêm, trigger chặn UPDATE và DELETE (NFR-3). Dùng ở UC40.

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `id` | bigint | PK | Có | Tự tăng. |
| `actor_id` | int | FK → `users.id` |  | Null khi do hệ thống |
| `action` | varchar(50) |  | Có |  |
| `entity_type` | varchar(50) |  | Có |  |
| `entity_id` | varchar(100) |  |  | Chuỗi để hỗ trợ cả PK số, PK chuỗi (system_settings) và PK ghép |
| `entity_code` | varchar(50) |  |  | Mã hiển thị thân thiện để lọc ở UC40 (DH00001234, M000123, BN2026-000123…) |
| `old_values` | jsonb |  |  |  |
| `new_values` | jsonb |  |  |  |
| `reason` | text |  |  |  |
| `is_emergency` | boolean |  | Có | Mặc định false.  |
| `created_at` | timestamptz |  | Có | Mặc định now().  |

Chỉ mục: `(entity_type, entity_id)`; `(actor_id, created_at)`; `(created_at)`; `(entity_code)`.

#### `system_settings`

Các giá trị cấu hình ở Phụ lục B (thời hạn đơn, giờ quy định, trần 180 ngày…). Giờ mở cửa lưu ở khóa center.opening_hours dạng JSON. Dùng cột xmin làm RowVersion chặn hai Quản lý sửa đè nhau (UC41).

| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |
|---|---|---|:-:|---|
| `key` | varchar(100) | PK | Có |  |
| `group_name` | varchar(50) |  | Có | Nhóm hiển thị theo UC41 (Tài khoản, Gói, Thanh toán, Lớp, Giờ quy định, Đào tạo, AI, Trung tâm) |
| `value` | text |  | Có |  |
| `default_value` | text |  | Có |  |
| `value_type` | varchar(20) |  | Có | int, minutes, time, json… |
| `unit` | varchar(30) |  |  | phút, giây, ngày, giờ, %… |
| `description` | text |  |  |  |
| `updated_by` | int | FK → `users.id` |  |  |
| `updated_at` | timestamptz |  | Có | Mặc định now().  |



## 6. Enum

| Enum | Giá trị |
|---|---|
| `account_status` | `PENDING_ACTIVATION` (Chưa kích hoạt), `ACTIVE` (Hoạt động), `LOCKED` (Đã khóa) |
| `gender` | `MALE`, `FEMALE`, `OTHER` |
| `otp_purpose` | `REGISTER`, `ACTIVATE`, `RESET_PASSWORD`, `CHANGE_EMAIL` |
| `course_level` | `BASIC` (Cơ bản), `INTERMEDIATE` (Trung cấp), `ADVANCED` (Nâng cao) |
| `course_status` | `ACTIVE` (Hoạt động), `DISCONTINUED` (Ngừng mở) |
| `active_status` | `ACTIVE`, `INACTIVE` |
| `closure_type` | `MAINTENANCE` (Bảo trì), `EVENT` (Sự kiện), `OTHER` (Khác) |
| `closure_status` | `ACTIVE` (Có hiệu lực), `CANCELLED` (Đã hủy) |
| `class_status` | `DRAFT` (Nháp), `OPEN` (Mở đăng ký), `ONGOING` (Đang diễn ra), `FINISHED` (Kết thúc), `CANCELLED` (Đã hủy) |
| `session_status` | `DRAFT` (Nháp (chưa giữ chỗ phòng/HLV trên btree_gist)), `SCHEDULED` (Đã lên lịch), `COMPLETED` (Hoàn thành), `CANCELLED` (Đã hủy) |
| `enrollment_status` | `PENDING_PAYMENT` (Chờ thanh toán), `ENROLLED` (Đã đăng ký), `EXPIRED` (Hết hạn), `CANCELLED` (Đã hủy), `AWAITING_CHOICE` (Chờ chọn (lớp bị hủy)), `PENDING_DECISION` (Chờ xử lý (quá 7 ngày)), `TRANSFERRED` (Đã chuyển lớp), `AWAITING_REFUND` (Chờ hoàn tiền), `REFUNDED` (Đã hoàn) |
| `membership_status` | `PENDING_PAYMENT` (Chờ thanh toán), `PENDING_START` (Chờ hiệu lực), `ACTIVE` (Đang hiệu lực), `EXPIRED` (Hết hạn), `CANCELLED` (Đã hủy) |
| `order_type` | `MEMBERSHIP`, `CLASS`, `CLASS_DIFFERENCE` (Chênh lệch khi chuyển lớp) |
| `order_status` | `PENDING` (Chờ thanh toán), `PAID` (Đã thanh toán), `EXPIRED` (Hết hạn), `CANCELLED` (Đã hủy), `NEEDS_REVIEW` (Cần xử lý), `RESOLVED` (Đã xử lý) |
| `review_reason` | `LATE_NO_SEAT` (Tiền về trễ, lớp hết chỗ), `CANCELLED_ORDER` (Tiền về cho đơn đã hủy), `AMOUNT_MISMATCH` (Số tiền không khớp) |
| `resolution` | `ACCEPTED` (Chấp nhận và hoàn tất), `TRANSFERRED` (Chuyển lớp), `REFUNDED` (Hoàn tiền) |
| `payment_method` | `VIETQR`, `CASH` |
| `receipt_kind` | `ORIGINAL`, `VOID` (Bản hủy), `ADJUSTMENT` (Bản điều chỉnh) |
| `attendance_status` | `PRESENT` (Có mặt), `LATE` (Đi trễ), `ABSENT` (Vắng) |
| `measurement_method` | `SCALE` (Cân thông thường), `BODY_COMPOSITION` (Máy đo thành phần cơ thể (InBody…)), `TAPE` (Thước dây), `OTHER` (Khác) |
| `ai_status` | `PROCESSING` (Đang xử lý), `DONE` (Xong), `FAILED` (Lỗi) |
| `ticket_category` | `PAYMENT`, `CLASS`, `ACCOUNT`, `FACILITY` (Cơ sở vật chất), `OTHER` |
| `ticket_status` | `NEW` (Mới), `IN_PROGRESS` (Đang xử lý), `DONE` (Đã xong) |
