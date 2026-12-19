# Thiết kế hệ thống – SCMS (Kinetra)

Tài liệu tổng hợp các quyết định thiết kế kiến trúc, cơ sở dữ liệu và quy ước kỹ thuật đã chốt của dự án. Chi tiết yêu cầu xem tại `docs/requirements/SRS-SCMS-VI.md`; chi tiết lược đồ DB hiện hành xem tại `docs/db/v1.9-2026-12-17/`.

---

## 1. Kiến trúc tổng thể

- **Mô hình:** Monolith 3 tầng (`SCMS.Api → SCMS.Business → SCMS.Data`) + `SCMS.Domain` dùng chung, bên trong chia thư mục theo 10 nghiệp vụ (`Identity`, `Membership`, `Scheduling`, `Payments`, `Training`, `Support`, `AI`, `Reporting`, `Notifications`, `Audit`).
- **Luồng request:** `Frontend (React 19 + TS)` → `Controller` (HTTP + `[RequirePermission]`) → `Service` (nghiệp vụ, FluentValidation, DTO) → `Repository` (truy vấn EF Core riêng theo aggregate, **không** gọi `SaveChanges`) → `Service` gọi `_unitOfWork.SaveChangesAsync()` **đúng 1 lần** cuối mỗi nghiệp vụ → `PostgreSQL 17`.
- **Tác vụ nền:** Hangfire lưu trực tiếp trên PostgreSQL (schema riêng), không dùng Redis. Xử lý cả 11 tác vụ định kỳ lẫn hàng đợi gửi + retry Email (`[AutomaticRetry]`).
- **Tích hợp ngoài:** Đi qua interface (`IPaymentGateway`, `IEmailSender`, `IAiClient`), mỗi interface đều có bản giả lập cho môi trường dev/test (không dùng SMS). Riêng `IAiClient` đã có bản thật `GeminiAiClient` gọi REST Interactions API (`gemini-3.5-flash-lite` với `thinking_level: "minimal"` + File Search Store lọc metadata theo môn trên 10 giáo trình PDF chính thống + Structured Output, `store: false`), tự fallback về `MockAiClient` khi chưa cấu hình `Gemini:ApiKey`.
- **Biểu đồ kiến trúc:** Lưu tại `docs/design/diagrams/` (C4 C1–C3, ERD xuất PNG, biểu đồ hoạt động/trạng thái).

### Lịch vận hành trung tâm (SCMS-55)

`CenterJobs:Enabled` bật mặc định ngoài Development. Tám lịch chạy theo `Asia/Ho_Chi_Minh`. Job lớp và buổi chạy mỗi phút. Job gói chạy 00:05, nhắc gói 08:00, nhắc buổi mỗi 5 phút, cảnh báo sĩ số mỗi giờ. Hạn chọn và lời mời đánh giá chạy lúc 00:00. API đánh giá kiểm tra hạn theo `finished_at` và số ngày cấu hình.

Job chốt điểm danh kiểm tra mỗi phút để áp dụng cả giờ chốt tùy chỉnh. Với 23:59, job chốt sau khi hết phút đó. Học viên đã ghi danh chưa có dòng điểm danh được ghi Vắng với `recorded_by = NULL`. Dòng đã có và người ghi được giữ nguyên.

Khi đơn quá hạn, hệ thống lưu trạng thái hết hạn, nhả chỗ và đánh dấu QR cần hủy trong cùng giao dịch. Job `cancel-expired-order-qr` chạy mỗi phút, chỉ xóa dấu sau khi payOS xác nhận hoặc đơn đã chuyển trạng thái.

Các job nhắc cập nhật dấu đã gửi và tạo thông báo trong cùng một giao dịch PostgreSQL. Thông báo thay đổi lịch học (đổi giờ/phòng, hủy buổi, đổi HLV, hủy lớp, chặn phòng, nghỉ lễ) và lời nhắc hết hạn gói đưa ID thông báo vào Hangfire. Worker chờ giao dịch ghi hoàn tất trước khi đọc người nhận và nội dung. Resend nhận khóa idempotency theo ID thông báo. SMTP dùng Message-ID ổn định. Ở Development, khi tắt worker và chọn Pickup, thư được ghi vào hộp thư cục bộ.

### Lưu trữ ảnh nội bộ (`POST /api/uploads/images`)

- Ảnh đại diện Học viên (`M02`), ảnh Huấn luyện viên (`G03`), ảnh môn học (`G06`) và ảnh phòng (`G07`) đi qua endpoint dùng chung `POST /api/uploads/images` (`multipart/form-data`, `IImageUploadService` / `LocalImageUploadService` trong `SCMS.Api/Uploads/`).
- Kiểm tra tệp ở phía máy chủ: giới hạn tối đa **5 MB**, chỉ chấp nhận `JPG`/`PNG`/`WEBP` xác thực bằng **magic bytes** (không tin `Content-Type` hay đuôi tệp từ client), đổi tên tệp sang GUID ngẫu nhiên và phân quyền theo `category` (`avatars` cho mọi tài khoản đăng nhập; `coaches` chỉ cho `MANAGER`; `sports`, `rooms`, `general` chỉ cho `MANAGER`).
- Ảnh được lưu dưới `wwwroot/uploads/{category}/{file}` và phục vụ tĩnh qua `app.UseStaticFiles()` tại đường dẫn tương đối `/uploads/{category}/{file}` để gán thẳng vào các trường `avatarUrl` / `imageUrl` / `imageUrls`.

### Quy tắc đồng bộ triển khai nghiệp vụ đã chốt (06/12/2026)

- **Chặn phòng & ngày nghỉ lễ 2 bước (`UC25`/`UC26`):** `POST /api/room-closures` và `POST /api/holiday-closures` cho phép lưu lịch chặn/nghỉ trước với `sessionActions` rỗng, giữ hàng đợi `GET /api/{room,holiday}-closures/{id}/affected-sessions` để Quản lý xử lý từng buổi (`UC30` hoặc `POST /api/holiday-closures/{id}/sessions/{sessionId}/push-to-end`), hỗ trợ sửa `PUT` và ghi đầy đủ `audit_logs`.
- **Giám sát đào tạo của Quản lý (`FR-4.11`):** Quản lý chỉ xem (không tạo/sửa/xóa) kế hoạch tập, nhận xét tiến độ và tin nhắn của Huấn luyện viên; giữ nguyên quyền xem và ghi đè điểm danh/kết quả sau giờ chốt (`FR-4.1`/`FR-4.6`).
- **Mở lại khóa học (`UC22`):** `POST /api/courses/{id}/reopen` chuyển khóa từ `DISCONTINUED` về `ACTIVE` (yêu cầu môn học đang `ACTIVE`) và ghi `audit_logs`.

### Xác thực bằng email (UC01–UC06)

- OTP lưu dưới dạng HMAC có salt. Xác minh thành công cấp token được bảo vệ bằng ASP.NET Core Data Protection. Token gắn với bản ghi OTP, bị thay thế khi gửi mã mới và được tiêu thụ trong giao dịch hoàn tất nghiệp vụ.
- Access token JWT chứa id tài khoản, id phiên, phiên bản token và vai trò. API đối chiếu phiên trong `refresh_tokens` cùng trạng thái tài khoản. Refresh giữ id phiên và đổi cặp token. Đổi mật khẩu giữ phiên hiện tại và đặt lại mật khẩu thu hồi mọi phiên.
- PostgreSQL dùng khóa dòng tài khoản và khóa advisory theo email trong giao dịch để tuần tự hóa lần thử OTP, gửi lại, dùng token, cập nhật mật khẩu và xoay vòng phiên.
- MailKit gửi OTP qua SMTP với STARTTLS. Đăng ký và kích hoạt gửi trực tiếp để phản hồi lỗi gửi. Quên mật khẩu dùng hàng đợi Hangfire khi chạy SMTP, với mã OTP được mã hóa trước khi ghi vào tham số tác vụ.

### Thanh toán và báo cáo (UC35–UC39)

- UC35 lưu thời điểm cấp QR, người yêu cầu và thời điểm chặn trên đơn hàng. Hạn mức 3 mã trong 15 phút áp dụng cho Học viên tự thanh toán. Giao dịch tại quầy được miễn.

- `POST /api/orders/{id}/qr` tạo hoặc trả lại QR cùng hạn gốc của đơn; payOS dùng mã số ngẫu nhiên riêng ở `orderCode`, lưu trong `orders.qr_content` khi phát hành và nội dung chuyển khoản `DH` + ID dạng base36 (tối đa 8 ký tự). Mã đơn chính thức `DH` + 8 chữ số vẫn dùng để tra cứu và ghi biên nhận. `orders.qr_content` giữ dữ liệu QR và tài khoản nhận để trả lại đúng QR cũ. Webhook phải khớp cả mã số và `paymentLinkId` đã lưu ở `provider_ref`. QR cũ dùng ID nội bộ làm mã số. Hủy và đối soát qua `paymentLinkId`.
- Chỉ bật `PayOs:AutoRegisterLocalWebhook` khi dùng kênh payOS riêng để phát triển trên Windows. Mỗi kênh chỉ có một URL webhook. Đăng ký từ máy cá nhân trên kênh dùng chung sẽ chuyển thông báo của cả nhóm sang máy đó. Backend chạy HTTP tại localhost:5012 và gọi `scripts/payos-webhook/start-webhook.ps1`. Cần Node.js và cloudflared trong PATH hoặc cloudflared.exe trong .local/payos-webhook. Log và dữ liệu tạm nằm trong .local/payos-webhook.
- Với Quick Tunnel, script chờ tối đa 150 giây mỗi lần để DNS và relay công khai sẵn sàng. Nếu Cloudflare trả HTTP 429 hoặc tên miền vẫn chưa phân giải được, script thử lại sau 30, 60 rồi 120 giây (tối đa 4 lần tạo, tôn trọng `Retry-After`). Chỉ đăng ký URL sau khi relay vượt qua kiểm tra. Kiểm tra `last-confirmed.json` theo mã `00`, thời điểm và PID của backend hiện tại để tránh nhầm với lần chạy cũ.
- `IPaymentGateway` có bản payOS (HTTP, HMAC SHA-256 cho yêu cầu tạo QR và webhook) và bản giả lập chỉ dùng khi phát triển. Môi trường không phải Development bắt buộc `PayOs:Mode=PayOs` cùng khóa và URL cấu hình ngoài Git. Webhook công khai có giới hạn tần suất, chống ghi trùng bằng `payments.provider_txn_id`; `xmin` chặn cập nhật đồng thời trên đơn. Khi lấy lại chỗ, cập nhật `classes.updated_at` để kiểm tra `xmin` của lớp.
- Giao dịch, trạng thái đơn, gói/ghi danh, biên nhận gốc, thông báo và nhật ký được lưu cùng một lần `SaveChangesAsync`. Email biên nhận A5 được gửi sau khi lưu: Hangfire retry cho SMTP, Pickup khi phát triển. Job Hangfire hết hạn đơn chạy mỗi phút, job đối soát kiểm tra mỗi phút và chỉ thực hiện tại các mốc UTC theo `payment.reconcile_interval_minutes` (mặc định 5, cho phép 1–60 phút); `PaymentJobs:Enabled` mặc định bật ngoài Development và có thể bật trong Development để thử nghiệm.
- Báo cáo dùng ngày nghiệp vụ UTC+7, xuất Excel bằng ClosedXML và PDF A4 ngang bằng QuestPDF. Doanh thu lấy khoản đã công nhận (đơn `PAID` hoặc `RESOLVED` theo `ACCEPTED`/`TRANSFERRED`), bỏ giao dịch trùng và khoản chưa công nhận rồi hoàn; chỉ khoản hoàn đảo doanh thu đã công nhận được trừ vào doanh thu thuần. Lấp đầy tính ghi danh `ENROLLED` kể cả lớp miễn phí, chuyên cần chỉ tính buổi đã chốt điểm danh.
- Các Controller thanh toán và báo cáo hiện dùng `[Authorize(Roles = ...)]` và truy vấn `role_permissions` trong service để thực thi quyền, vì middleware `[RequirePermission]` của UC13 chưa được triển khai. Phạm vi dữ liệu của Học viên và Huấn luyện viên được kiểm tra trong service.

---

## 2. Quyết định thiết kế Cơ sở dữ liệu (v1.9-2026-12-17)

- UC21 dùng hai danh mục có ID riêng. `rooms.room_type` và `equipment.unit` tham chiếu tên duy nhất, giữ hợp đồng API chuỗi. Khóa ngoại PostgreSQL cập nhật tên liên kết khi đổi tên và chặn xóa mục có tham chiếu. Xóa hẳn chỉ áp dụng với mục danh mục không có tham chiếu.
- UC17 dùng HTTP long polling có xác thực. Mỗi trang phiếu đang hiển thị chờ một mã phiên bản tối đa 20 giây. API báo thay đổi sau khi lưu phiếu, phản hồi hoặc trạng thái. Học viên và HLV theo dõi phiếu của mình, Quản lý và Lễ tân có quyền xử lý theo dõi hàng đợi. Client tải lại danh sách và chi tiết qua API phân quyền hiện có. Mã phiên bản lưu trong bộ nhớ của một tiến trình API. Khi chạy nhiều phiên bản API song song cần cơ chế đồng bộ tín hiệu giữa các tiến trình.
- UC17 dùng mảng `images` khi tạo phiếu, mỗi phần tử gồm `contentType` và `content` mã hóa Base64 trong JSON. Lưu tối đa 3 ảnh 5 MB/ảnh dưới dạng `bytea` theo vị trí trong `support_ticket_images`. Chỉ truy vấn ảnh cùng chi tiết phiếu có quyền xem, không cấp URL công khai.
- UC37 kiểm tra ngày nhận theo giờ Việt Nam tại tầng nghiệp vụ. PostgreSQL bảo đảm duy nhất theo `transfer_date` và `upper(btrim(reference_code))` kể cả khi hai yêu cầu đến đồng thời.

`coach_sports` nối người dùng có vai trò HLV với bộ môn do Quản lý gán. EF Core quản lý quan hệ nhiều–nhiều qua `User.TeachingSports`. Các buổi học dùng chung bảng `sessions`. Thao tác xử lý lịch theo lô lưu trong một giao dịch với khóa tư vấn PostgreSQL `schedule`.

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
