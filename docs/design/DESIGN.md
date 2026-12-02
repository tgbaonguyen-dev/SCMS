# Thiết kế hệ thống – SCMS (Kinetra)

Tài liệu tổng hợp các quyết định thiết kế kiến trúc, cơ sở dữ liệu và quy ước kỹ thuật đã chốt của dự án. Chi tiết yêu cầu xem tại `docs/requirements/SRS-SCMS-VI.md`; chi tiết lược đồ DB hiện hành xem tại `docs/db/v1.2-2026-12-02/`.

---

## 1. Kiến trúc tổng thể

- **Mô hình:** Monolith 3 tầng (`SCMS.Api → SCMS.Business → SCMS.Data`) + `SCMS.Domain` dùng chung, bên trong chia thư mục theo 10 nghiệp vụ (`Identity`, `Membership`, `Scheduling`, `Payments`, `Training`, `Support`, `AI`, `Reporting`, `Notifications`, `Audit`).
- **Luồng request:** `Frontend (React 19 + TS)` → `Controller` (HTTP + `[RequirePermission]`) → `Service` (nghiệp vụ, FluentValidation, DTO) → `Repository` (truy vấn EF Core riêng theo aggregate, **không** gọi `SaveChanges`) → `Service` gọi `_unitOfWork.SaveChangesAsync()` **đúng 1 lần** cuối mỗi nghiệp vụ → `PostgreSQL 17`.
- **Tác vụ nền:** Hangfire lưu trực tiếp trên PostgreSQL (schema riêng), không dùng Redis. Xử lý cả 11 tác vụ định kỳ lẫn hàng đợi gửi + retry Email (`[AutomaticRetry]`).
- **Tích hợp ngoài:** Đi qua interface (`IPaymentGateway`, `IEmailSender`, `IAiClient`), mỗi interface đều có bản giả lập cho môi trường dev/test (không dùng SMS).
- **Biểu đồ kiến trúc:** Lưu tại `docs/design/diagrams/` (C4 C1–C3, ERD xuất PNG, biểu đồ hoạt động/trạng thái).

### Frontend SCMS-25 · Mock development

- **Transport.** Vite đăng ký middleware `POST /__scms_mock/*` khi chạy development và `VITE_USE_MOCK_AUTH` khác `false`. Các adapter thành viên, nhân sự và phân quyền gọi qua HTTP client dùng chung. Tài khoản, token, ma trận quyền và snapshot học viên nằm trong bộ nhớ của một tiến trình Vite. F5 giữ dữ liệu. Khởi động lại Vite nạp seed và làm token cũ mất hiệu lực.
- **Phiên và phân quyền.** `sessionStorage` giữ phiên theo tab. Middleware xác minh token đã cấp, chủ thể, thời hạn và quyền ở từng request. HTTP client chuyển lỗi `401` về Auth theo token của request để tránh xóa nhầm phiên mới. Mock thu hồi token khi khóa hoặc đặt lại mật khẩu. DTO của Lễ tân loại ghi chú chấn thương, khai báo sức khỏe và chỉ số cơ thể trước khi trả về. Thay đổi quyền có hiệu lực ở request kế tiếp và UI làm mới quyền qua xác minh phiên định kỳ.
- **Revision control.** Ma trận G04 và snapshot Portal theo từng học viên có revision riêng. Lệnh lưu gửi revision đã đọc. Middleware trả `409` khi revision cũ và giữ bản đã lưu. Phiên Portal gặp xung đột dừng ghi và có thể tải bản mới, thao tác này bỏ thay đổi chưa lưu trong tab.
- **Ranh giới với production.** Khi tắt mock, Auth gọi HTTP Backend còn danh mục public và Member Portal giữ dữ liệu cục bộ theo baseline. Lỗi tải Portal chỉ ảnh hưởng các trang dùng Portal. Nếu xác minh phiên lúc khởi tạo thất bại, người dùng có thể thử lại hoặc xóa phiên cục bộ để về đăng nhập. Các adapter quản trị vẫn trả `503` ở client ngoài chế độ mock cho đến khi SCMS-26 có contract và kết nối Backend.
- **Điểm tích hợp còn mở.** Mock lưu ma trận hai vai trò trong một lần ghi. API-SPEC mô tả ghi theo từng vai trò, nên SCMS-26 cần chốt cách xử lý thất bại một phần theo UC13. Các quyết định về migration phiên cũ, DTO, thu hồi phiên thật, refresh quyền và audit được theo dõi trong phần việc tiếp theo của [HANDOFF.md](../HANDOFF.md).

---

## 2. Quyết định thiết kế Cơ sở dữ liệu (v1.2-2026-12-02)

| Hạng mục | Quy ước đã chốt | Lý do |
|---|---|---|
| **Kiểu khóa chính (ID)** | `smallint` (`roles`, `permissions`); `int` (35 bảng nghiệp vụ); `bigint` (5 bảng log/tần suất cao: `otp_codes`, `refresh_tokens`, `check_ins`, `notifications`, `audit_logs`) | Tối ưu cho phạm vi 1 trung tâm (2,14 tỷ dòng dư dả), giảm 50% dung lượng PK/FK/Index, tự nhiên trong C# |
| **Độ dài chuỗi** | Văn bản tự do lưu `text` ở DB, ràng buộc độ dài bằng `FluentValidation` ở Backend. Chỉ dùng `varchar(n)` cho mã định danh cấu trúc cố định (`phone`, `member_code`, `order_code`, `receipt_no`, `code`, `key`…) | Trên PostgreSQL, `text` và `varchar(n)` có hiệu năng và lưu trữ giống hệt nhau; đổi độ dài không cần chạy EF Migration |
| **Enum** | Lưu chuỗi `varchar(30)` ở DB (không dùng PostgreSQL native `ENUM`, không CHECK cứng danh sách enum), quản lý giá trị tại `SCMS.Domain/Enums/` qua EF Core `.HasConversion<string>()` | Dev thêm giá trị enum mới chỉ sửa C#, không tốn migration DB |
| **Xóa mềm (Soft Delete)** | Dùng `deleted_at timestamptz` (không xóa cứng) trên `progress_notes`, `body_measurements`, `sports`, `courses`, `membership_plans`, `classes`, `holiday_closures` + partial unique `WHERE deleted_at IS NULL`. EF Core Global Query Filter chỉ gắn trên **3 bảng lá** (`HolidayClosure`, `ProgressNote`, `BodyMeasurement`); 4 bảng danh mục cha (`Sport`, `Course`, `MembershipPlan`, `Class`) lọc `DeletedAt == null` tường minh ở truy vấn catalog để không làm rơi historical JOIN | Bảo toàn dữ liệu tra cứu/đối chiếu, tránh mất dấu lịch sử |
| **Ngày trong tuần (`days_of_week`)** | Chuẩn **ISO 8601**: `1 = Thứ 2 … 7 = Chủ nhật` (khác `System.DayOfWeek` của .NET nơi Chủ nhật = `0`). Có helper chuyển đổi trong `SCMS.Domain` | Khớp lịch Việt Nam (tuần bắt đầu từ Thứ 2), dễ đọc trên DB và API |
| **Toàn vẹn ở tầng DB** | `xmin` làm RowVersion (`classes`, `orders`, `payments`, `system_settings`); `btree_gist` trên `sessions` (`WHERE status IN ('SCHEDULED', 'COMPLETED')`) và `holiday_closures`; functional unique `LOWER(TRIM(name))` cho danh mục; partial unique trên `enrollments`, `orders`, `invoices`; trigger chặn `UPDATE/DELETE` trên `invoices` & `audit_logs` | Chống race condition và đảm bảo toàn vẹn dữ liệu ngay cả khi có nhiều request đồng thời |
| **Gửi Email & retry** | Không dùng bảng queue riêng (`notification_deliveries` đã bỏ); dùng trực tiếp Hangfire + Serilog | Tránh làm trùng cơ chế queue/retry của Hangfire |
| **Cách dựng EF Core** | **Database-First (DB-First)**: viết `docs/db/<latest>/schema.sql` đầy đủ (`btree_gist`, unique, CHECK, trigger, seed data) → chạy lên PostgreSQL 17 → `dotnet ef dbcontext scaffold` vào `SCMS.Domain` & `SCMS.Data` | Chủ động kiểm soát toàn bộ tính năng PostgreSQL trước, rồi sinh Entity/DbContext khớp 100% DB thật |
