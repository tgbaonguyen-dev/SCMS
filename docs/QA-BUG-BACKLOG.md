# Danh sách lỗi QA E2E đã đối chứng (Backlog sửa lỗi)

| Mục | Giá trị |
|---|---|
| Ngày đối chứng | 08/12/2026 |
| Báo cáo QA nguồn | `2026-12-07-e2e-qa-report.md` (chạy tại `dev @ 5a1b7ef`, ngay sau PR `#81`) |
| Đối chứng với code hiện tại | `dev @ df6c576` (đã merge thêm PR `#83`, `#85`, `#84`) và PR đang mở `#86` (`891cffac`) |
| Nhánh làm việc | `fix/qa-e2e-bug-backlog` |
| Trạng thái | **Chỉ ghi nhận danh sách lỗi & quyết định nghiệp vụ, chưa sửa code** |

---

## 1. Tóm tắt & Cảnh báo bảo mật

### 1.1 Tổng quan đối chứng
Báo cáo QA ngày 07/12/2026 được chạy trước khi nhóm merge 3 PR Frontend lớn (`#83`, `#85`, `#84`) và trước PR `#86` (RBAC UI). Kết quả đối chứng trực tiếp trên `dev @ df6c576`:

| Nhóm | Trong báo cáo QA (`5a1b7ef`) | Đã sửa sau QA (`df6c576` / PR `#86`) | Còn tồn tại trên `dev` |
|---|---:|---:|---:|
| Mức Cao | 6 | 1 (`C-01`) | **5** (`C-02`, `C-03`, `C-05`, `C-06` + `C-04` GAP đã biết) |
| Mức Trung bình | 22 | 7 sửa xong + 4 sửa một phần | **15** (gồm các phần còn sót của `TB-06`, `TB-10`, `TB-17`, `TB-18`) |
| Mức Thấp | 24 | 0 (chưa đụng phần lớn) | **21** (đã loại 3 mục đúng SRS: `T-10`, `T-20`, `T-21`) |
| Hạ tầng test / dev | 5 | 0 | **5** (`HT-01`–`HT-05`) |

- **Lưu ý nguyên nhân gốc**: Một số lỗi báo cáo QA ghi thiên về UI (**TB-17**, **TB-18**, **TB-19**) thực chất xuất phát từ **Backend DTO thiếu trường** (`OrderDto`, `ClassReportItemDto`, `ReportCollectorDto`).

### 1.2 Cảnh báo bảo mật (từ Phụ lục B báo cáo QA)
- Các khóa **Gmail SMTP App Password**, **payOS (ClientId / ApiKey / ChecksumKey)** và **Gemini API key** đã từng được dán vào phiên chat kiểm thử. Cần **xoay vòng (rotate)** nếu đang dùng chung ở môi trường khác.

---

## 2. Quyết định nghiệp vụ đã chốt (08/12/2026) & Điểm chờ xác nhận cuối

### 2.1 Đã chốt bởi Leader
- **TB-22 (R10 Phiếu hỗ trợ của Lễ tân)**: **Mở form phản hồi + đổi trạng thái** cho Lễ tân trên `SupportQueuePage.tsx` (khớp `UC17` và quyền `ticket.handle` mặc định Bật; Backend `POST /api/support-tickets/{id}/replies` đã hoạt động). Cập nhật lại mô tả R10 trong `docs/requirements/screens.md`.
- **TB-11 (Trần giá & giá 0đ)**:
  - Đặt trần giá tối đa **`1.000.000.000 ₫` (1 tỷ)** cho cả gói thành viên và khóa học (áp dụng đồng bộ BE validator + FE form).
  - Giá khóa học / lớp học **được phép bằng 0** (hỗ trợ lớp miễn phí theo `UC22`, `UC23`, `FR-3.9`).
- **T-21 (`xmin` cho `membership_plans`)**: Giữ đúng `docs/design/DESIGN.md` — không cần bổ sung `xmin` cho `membership_plans`.
- **T-23 (`GET /api/classes*`, `GET /api/room-closures` trả 403 cho Member)**: Giữ nguyên hành vi chặn Member (403, vì Member dùng `/api/public/classes*`) và cập nhật lại `docs/design/API-SPEC.md` cho khớp.
- **T-10 (Tuổi tối thiểu khi đăng ký)**: Giữ đúng `UC01` — không chặn tuổi tối thiểu, chỉ chặn ngày sinh ở tương lai và yêu cầu người liên hệ khẩn cấp cho học viên `< 16` tuổi (`FR-1.5`).
- **T-20 (Audit log nhóm Đào tạo)**: Giữ đúng `docs/requirements/src-vi/02f-quy-tac.md` — nhóm Đào tạo chỉ ghi audit khi sửa điểm danh hoặc kết quả sau hạn chốt; không ghi audit cho kế hoạch tập, tin nhắn, nhận xét hay chỉ số cơ thể.
- **TB-10 (`receipt.void` của Lễ tân)**: Giữ đúng `02f-quy-tac.md` (`receipt.void` mặc định Tắt với Lễ tân). PR `#86` đã ẩn nút theo quyền; FE chỉ cần đưa thông báo lỗi vào bên trong modal khi thao tác hủy thất bại.

### 2.2 Chờ xác nhận chốt cuối trước khi sửa code
- **TB-09 (Tạo lớp: ngày bắt đầu, trùng tên & xung đột ở bước Nháp)**:
  - *Đã rõ theo `UC23` (bắt buộc sửa)*: Chặn ngày bắt đầu `<= hôm nay` ngay ở `preview-schedule` và `create`; kiểm tra & chặn xung đột với lớp đã mở (`SCHEDULED`) và phòng bị chặn (`room_closures`) ngay ở bước preview/create.
  - *Đề xuất chờ xác nhận*:
    1. Xung đột với lớp `DRAFT` khác: không chặn cứng khi tạo nháp (chỉ cảnh báo nhẹ hoặc để bước `Mở đăng ký` chặn).
    2. Trùng tên lớp: chặn trùng tên (không phân biệt hoa thường/khoảng trắng) giữa các lớp đang hoạt động (`DRAFT`, `OPEN`, `IN_PROGRESS`) trong cùng một khóa học; vẫn cho phép tái sử dụng tên khi lớp cũ đã `FINISHED` hoặc `CANCELLED`.
- **T-22 (Quyền `schedule.view_all` của HLV)**:
  - *Cách hiểu chờ xác nhận*: Mặc định `schedule.view_all` với HLV là **Tắt** (bình thường HLV chỉ xem buổi dạy của mình), nhưng khi Quản lý **bật** `schedule.view_all` cho HLV ở màn Phân quyền thì `SessionService.cs` kiểm tra quyền động và cho xem lịch toàn trung tâm (đồng thời cập nhật `02f-quy-tac.md` mặc định `C` = Tắt, giữ `L` = Bật).

---

## 3. Lỗi THẬT còn tồn tại trên `dev` (`df6c576`)

### 3.1 Mức CAO (5/6 còn lại)

| ID | Khu vực | Phụ trách | Vị trí code | Nguyên nhân đã đối chứng & Hướng sửa |
|---|---|---|---|---|
| **C-02** | Thanh toán / M06, M07 | Đạt (BE) + My (FE) | `backend/src/SCMS.Api/Controllers/Payments/OrdersController.cs` | Thiếu hoàn toàn endpoint `POST /api/orders/{id}/cancel`. Cần thêm API hủy đơn PENDING (chủ đơn hoặc Lễ tân/Quản lý), hủy link QR payOS nếu có, giải phóng enrollment/membership `PENDING_PAYMENT`; FE nối API và chống trùng toast khi bấm nhiều lần. |
| **C-03** | Quản lý G16, G17 | Hải (FE) | `frontend/src/features/reporting/api/managerApi.ts:342-415` | `getAuditLogsApi`, `getSystemSettingsApi`, `updateSystemSettingsApi` vẫn bọc `withNotFoundFallback(...)` trả dữ liệu giả từ `localStorage` khi nhận 404 (vi phạm quy tắc không silent fallback). Cần hiển thị trạng thái lỗi / chưa khả dụng kèm nút thử lại. |
| **C-05** | Lễ tân R11 | Đạt (BE) + Hải (FE) | `backend/src/SCMS.Business/Services/Reporting/ReportDtos.cs:35-36` | `CashSummaryItemDto` chỉ có `PaymentId, OrderId, OrderCode, Amount, ReceivedAt` → bảng chi tiết R11 hiện `—` cho Học viên, Nội dung, Biên nhận. Cần bổ sung `MemberName`, `MemberCode`, `Description`, `ReceiptNo` ở BE và map ở FE. |
| **C-06** | Hạ tầng / DB Pool | Đạt / Bảo (BE) | `backend/src/SCMS.Api/appsettings.json` (và cấu hình connection string) | Chưa cấu hình `Maximum Pool Size` cho Npgsql (mặc định 100 = đúng `max_connections` của PostgreSQL; Hangfire dùng chung DB) → 100 user đồng thời làm cạn 100/100 kết nối (`FATAL: sorry, too many clients already`). Cần thêm `Maximum Pool Size=50;Connection Idle Lifetime=60`. |
| **C-04** | Toàn hệ thống *(GAP đã biết)* | Đạt (BE), Hải (FE) | Theo `docs/HANDOFF.md` | Các API/màn hình chưa triển khai: `UC08–13`, `UC40–41` (`/api/members*`, `/api/staff`, `/api/permissions/matrix`, `/api/audit-logs`, `/api/system-settings`, `/api/sessions/{id}`); UI `R01–R05`, `G02–G04`, `G10–G14`, `C01`. **Việc nhỏ cần làm ngay**: disable nút Thêm và bộ lọc trên các màn placeholder `G02`/`G03`. |

---

### 3.2 Mức TRUNG BÌNH — Frontend

| ID | Khu vực | Phụ trách | Vị trí code | Chi tiết lỗi còn tồn tại |
|---|---|---|---|---|
| **TB-01** | Public P03 | My | `frontend/src/pages/public/ClassDetailPage.tsx:91` | `openClasses.find((item) => item.id === targetClassId) ?? openClasses[0]` fallback về lớp đầu tiên khi ID không tồn tại (`/classes/99999999`, `/classes/abc`). Cần bỏ `?? openClasses[0]` để hiện trạng thái không tìm thấy lớp. |
| **TB-06** *(sót)* | Học viên M13 | My | `frontend/src/pages/member/HealthMetricsPage.tsx:393` | PR `#83` đã thêm đủ 14 chỉ số và rule "ít nhất 1 chỉ số", nhưng dòng 393 vẫn `createEmptyForm(latest?.heightCm)` tự điền sẵn chiều cao → mở form bấm Lưu ngay không nhập gì vẫn qua validation và tạo bản ghi mới. |
| **TB-10** *(sót)* | Lễ tân R07 | Hải | `frontend/src/pages/reception/ReceptionOrdersReceiptsPage.tsx` | PR `#86` đã ẩn nút `HỦY (VOID)` theo quyền `receipt.void`. Phần còn sót: nếu thao tác hủy biên nhận trả lỗi, banner lỗi hiện ở nền phía sau modal thay vì hiển thị ngay bên trong modal. |
| **TB-16** | Responsive 390px | Hải | `/reception/cash-summary`, `/coach/plans`, `/coach/ai-recommendations`, `/manager/reviews`, `/manager/courses` | Tràn ngang ở mobile 390px (`scrollWidth` 412–488px): cắt nút "IN BẢNG KÊ CHỐT QUỸ", cột số tiền, nút điều hướng kế hoạch, nút AI; bảng reviews/courses vỡ dòng hoặc mất cột thao tác. |
| **TB-17** *(sót FE)* | Lễ tân R07 | Hải | `frontend/src/pages/reception/ReceptionOrdersReceiptsPage.tsx:279` | Lỗi chính tả `"Nội nội dung đơn"` đã sửa ở PR `#84`. **Còn sót FE**: tab `Biên nhận (0)` sai số đếm lúc mới vào trang (chỉ tải khi bấm tab); modal chi tiết biên nhận chưa đóng khi bấm phím `Esc`. *(Phần id thô do BE `OrderDto`, xem mục 3.3.)* |
| **TB-18** *(sót FE)* | Quản lý G15 | Hải | `frontend/src/pages/manager/ManagerReportsPage.tsx:323,590` | Ký hiệu `₫` đã sửa ở PR `#84`. **Còn sót FE**: dòng 590 hiển thị `-{formatVnd(0)}` thành `-0 ₫`; dòng 323 `Mã lớp (tùy chọn)` vẫn là ô nhập tay thay vì dropdown chọn lớp; khi lọc khoảng ngày lỗi vẫn giữ số liệu/toast cũ trên màn. *(Phần Môn/HLV & Số giao dịch do BE DTO, xem mục 3.3.)* |
| **TB-21** | HLV & Lễ tân Home | Hải | `/coach`, `/reception` | Trang chủ chỉ có lời chào + 4 nút tắt, thiếu số liệu tổng quan nhanh (buổi hôm nay, đơn chờ, tiền mặt đã thu…). |
| **TB-22** | Lễ tân R10 | Hải | `frontend/src/pages/reception/SupportQueuePage.tsx:140` | Đang để chế độ chỉ đọc theo `screens.md`. Cần bổ sung form phản hồi & đổi trạng thái phiếu cho Lễ tân theo quyết định đã chốt (`UC17`). |

---

### 3.3 Mức TRUNG BÌNH — Backend & DTO

| ID | Khu vực | Phụ trách | Vị trí code | Chi tiết lỗi còn tồn tại |
|---|---|---|---|---|
| **TB-02** | Đăng ký lớp đồng thời | Bảo | `EnrollmentService` (`EnrollAsync`) | 20 user cùng đăng ký lớp còn 11 chỗ → chỉ 1 người 201, 19 người 409 `CONCURRENCY_CONFLICT` dù còn 10 chỗ. Cần thêm retry ngắn (2–3 lần) khi gặp `DbUpdateConcurrencyException` hoặc `SELECT ... FOR UPDATE` trên dòng `classes`. |
| **TB-03** | Phiếu hỗ trợ | Bảo | `SupportTicketService` (`POST /api/support-tickets`) | Bấm đúp / gửi đồng thời tạo nhiều phiếu y hệt. Cần chống gửi trùng (Idempotency-Key hoặc dedup ngắn theo owner + tiêu đề/nội dung) + FE disable nút khi đang gửi. |
| **TB-09** | Tạo lớp & preview | Bảo | `ClassService` (`preview-schedule`, `create`) | Cho phép tạo lớp với `startDate` quá khứ (`2025-01-06`, preview `2020-01-01`) và không chặn trùng lịch với lớp `SCHEDULED` / phòng bị chặn ở bước preview/create. Cần chặn `startDate <= today` và kiểm tra xung đột ngay ở preview/create (kèm quy tắc trùng tên & DRAFT sau khi chốt). |
| **TB-11** | Validation giá | Bảo | `CreateMembershipPlanRequestValidator.cs:14`, `UpdateMembershipPlanRequestValidator.cs:14`, `CreateCourseRequestValidator.cs:40`, `UpdateCourseRequestValidator.cs:40` | Không có trần giá tối đa (nhận tới `9.007.199.254.740.991 ₫`). Cần thêm `.LessThanOrEqualTo(1_000_000_000L)` (đồng bộ FE); giữ `>= 0` cho khóa/lớp. |
| **TB-12** | Rate limit AI | Bảo | `backend/src/SCMS.Api/Authentication/AuthRegistration.cs:72-77` | `AddFixedWindowLimiter("ai")` dùng 1 bucket global duy nhất (4 lượt/phút chung mọi HLV), và request lỗi validation 400 vẫn bị trừ lượt. Cần thêm giới hạn theo user (vd 2 lượt/phút/HLV) bên cạnh global cap, không trừ lượt cho lỗi 400. |
| **TB-13** | Rate limit bổ sung | Bảo | `backend/src/SCMS.Api/Authentication/AuthRegistration.cs` | Chưa có rate limit cho `/api/public/*` (cho `pageSize=100`, dễ kéo cạn DB pool), `POST /api/support-tickets`, `POST /api/orders`, `POST /api/check-ins`. Cần bổ sung policy per-IP / per-user và cấu hình `UseForwardedHeaders` khi chạy sau proxy. |
| **TB-17 / TB-19** *(gốc BE)* | Thanh toán R07, M06, M11 | Đạt | `backend/src/SCMS.Business/Services/Payments/OrderDto.cs:6-22` (và Invoice DTO) | `OrderDto` thiếu `MemberCode`, `ItemName`/`Description`, `BankName`; Invoice DTO thiếu `OrderCode`. Đây là nguyên nhân gốc khiến R07 hiện id `"5"/"6"` và lặp `orderCode`, M06 lặp `#DH... · DH...` và thiếu tên ngân hàng, M11 hiện `"Đơn 2"`. |
| **TB-18** *(gốc BE)* | Báo cáo G15 | Đạt | `backend/src/SCMS.Business/Services/Reporting/ReportDtos.cs:5-15` | `ClassReportItemDto` thiếu `SportName`, `CoachName` (làm cột Môn/HLV luôn `"— · —"`); `ReportCollectorDto` thiếu `TransactionCount` (làm cột Số giao dịch luôn `"—"`). |

---

### 3.4 Seed DB & Mức THẤP còn tồn tại

#### Lỗi Seed DB & Backend nhỏ (đã xác minh)
| ID | Phụ trách | Vị trí code | Mô tả |
|---|---|---|---|
| **TB-08** | Bảo | `docs/db/seed-dev.sql:262-296` | Seed chèn buổi cứng theo `v_base_date + 0/2/4/7` và `+1/3/5/8` trong khi `days_of_week` để cứng `{1,3,5}` / `{2,4,6}` → thứ trong tuần của lớp lệch ngày thực tế của buổi học. Cần dùng `generate_series` lọc `isodow = ANY(days_of_week)` hoặc neo `v_base_date` vào thứ Hai kế tiếp. |
| **T-14** | Đạt | `backend/src/SCMS.Business/Services/Payments/InvoicePdfRenderer.cs:34` | PDF biên nhận in nguyên `Phương thức: CASH` / `VIETQR` thay vì tiếng Việt (`Tiền mặt tại quầy` / `Chuyển khoản VietQR`), chưa hiện tiền khách đưa / tiền thối. |
| **T-19** | Bảo | `ClassService.cs:497` vs `docs/db/seed-dev.sql:680` | Tên action audit không nhất quán: code ghi `CLASS_OPENED`, seed ghi `CLASS_OPEN`. |
| **T-22** | Bảo | `backend/src/SCMS.Business/Services/Scheduling/Sessions/SessionService.cs:75` | Đang khóa cứng `RoleCode == Coach` chỉ xem buổi của mình thay vì kiểm tra quyền động `schedule.view_all` (chờ xác nhận cuối ở mục 2.2). |
| **T-23** | Bảo / Đạt | `docs/design/API-SPEC.md` | Cập nhật tài liệu ghi rõ `GET /api/classes*`, `GET /api/room-closures` trả 403 với Member. |
| **T-24** | Bảo | `docs/db/seed-dev.sql:672` | Bản ghi AI seed đặt `completed_at = NOW() - INTERVAL '1 hour'` sớm hơn `created_at` (`NOW()`). |
| **T-04** | Bảo / Đạt | API model binding (`rooms`, `plans`, `reports`) | Lỗi model binding tiếng Anh (`"The request field is required."`, `"The value 'abc' is not valid."`, key `$.capacity`/`$.price`). |

#### UI/UX & Hiệu năng mức Thấp còn tồn tại
| ID | Khu vực | Mô tả |
|---|---|---|
| **T-01 / T-02 / T-03** | Nhiều màn FE | Một số ô ngày dùng `<input type="date">` hiện `mm/dd/yyyy`, còn lẫn ngày ISO `yyyy-mm-dd` ở R11/C04/C06/G15/G18, và thông báo HTML5 tiếng Anh ở modal kế hoạch C04. |
| **T-05** | G05 form gói | Form gói thành viên chưa dùng `CurrencyInput` (nhập `"250.000"` bị từ chối, thiếu hướng dẫn). |
| **T-06 / T-07 / T-08** | Auth & Public | Vùng chạm nhỏ `< 40px` ("Hiện mật khẩu" 18×18, nút menu 36×36); nút "TẤT CẢ LỚP HỌC" ở `/coaches/2` vỡ dòng ở 390px/768px; còn từ "Coach" xen "Huấn luyện viên". |
| **T-09** | `/change-password` | Học viên mở đổi mật khẩu vẫn thấy câu chữ dành cho nhân sự ("Bắt buộc ở lần đăng nhập đầu của nhân sự", nút "Quay lại cổng làm việc"). |
| **T-11 / T-12** | M02, M12 | Toast "Đã cập nhật hồ sơ" che nút "CHỈ SỐ CƠ THỂ"; header và sidebar cùng hiện badge "Thông báo (n)"; ô tiêu đề phiếu hỗ trợ chưa gắn `maxlength=150`. |
| **T-13** | Seed | Format mã đơn/biên nhận seed (`ORD0000001`, `BL20260001`) khác với sinh mới (`DH...`, `BN2026-...`). |
| **T-15 / T-16 / T-17 / T-18** | C03, C05, C06 | C05/C06 mặc định chọn lớp đã `FINISHED`; thẻ BMI/Eo-Hông C06 hiện `—` khi bản đo mới chỉ nhập cân nặng; modal có ô tìm kiếm chung `<form>` với nút Lưu; nút Có mặt/Đi trễ/Vắng ở C03 thiếu `aria-label` theo tên học viên. |
| **Perf FE** | Build FE | Bundle JS đơn ~1 MB chưa gzip, chưa `React.lazy` tách chunk theo portal (`/member`, `/reception`, `/coach`, `/manager`). |
| **i18n nhỏ** | `enumLabels.ts` | Bổ sung 2 key `PROGRESS_NOTE_CREATED` và `TRAINING_PLAN_UPDATED` vào `frontend/src/utils/enumLabels.ts:195-222` để hiện nhãn cụ thể thay vì nhãn chung `"Thông báo"`. |

---

### 3.5 Hạ tầng kiểm thử & môi trường dev

| ID | Vị trí | Mô tả & Hướng xử lý |
|---|---|---|
| **HT-01** | `backend/tests/SCMS.Tests/AuthPostgresFixture.cs:53-62` | Race `CREATE EXTENSION IF NOT EXISTS btree_gist` khi nhiều fixture test chạy song song trên DB test mới (41/324 fail). Cần tạo extension 1 lần trong collection fixture chung hoặc bọc `pg_advisory_lock`. |
| **HT-02** | Bộ test backend | `dotnet test` flaky do cạn kết nối PostgreSQL (>100 kết nối song song từ nhiều `WebApplicationFactory` + Hangfire). Cần đặt `Maximum Pool Size=10` trong `SCMS_TEST_POSTGRES`, giới hạn `maxParallelThreads` của xUnit, tắt Hangfire server trong test host. |
| **HT-03** | Playwright E2E | 3 test (`smoke`, `sidebar-layout`, `public-auth-shared`) fail trên DB seed mới do `manager.must_change_password = true`. Cần xử lý đổi mật khẩu lần đầu trong `global-setup` hoặc seed riêng cho E2E. |
| **HT-04** | `backend/global.json` | Pin SDK `10.0.401` (`rollForward: latestFeature`) gây lỗi khi chạy `dotnet` trong thư mục `backend/` trên máy cài `10.0.400`. |
| **HT-05** | `README.md` / `compose.yaml` | Chưa thống nhất tên DB/user (`scms`/`scms` vs cấu hình dev chung `SCMS`/`postgres`). |

---

## 4. Các lỗi trong báo cáo QA ĐÃ ĐƯỢC SỬA sau mốc `5a1b7ef`

| ID | Nội dung | PR / Commit đã sửa | Ghi chú kiểm chứng |
|---|---|---|---|
| **C-01** | Khóa nút mua gói thành viên trên UI | PR `#83` (`0a5985f`) / `#84` (`df6c576`) | `membershipApi.ts:79` đặt `isMembershipPurchaseAvailable = true`; `MemberPortalProvider.tsx:405-443` đã gọi `purchaseMembershipApi` thật |
| **TB-04** | Buổi tương lai ở C03/R09 báo "quá hạn chốt", tô sẵn "Có mặt" | PR `#85` (`bcc58cd`) | `sessionRecording.ts:35-64` tách `NOT_STARTED` trước `DEADLINE_PASSED`; `SessionTrainingWorkspacePage.tsx:275` giữ `null` thay vì tự chọn `PRESENT` |
| **TB-05** | Sửa kế hoạch tập (C04) tự đổi "Hiệu lực đến" | PR `#85` (`bcc58cd`) | `CoachTrainingPlansPage.tsx:375` giữ đúng `plan.effectiveTo` |
| **TB-06** *(phần lớn)* | Thiếu 14 chỉ số cơ thể & validation ở M13/C06 | PR `#83`, `#85` | Đã đủ 14 chỉ số + validate; chỉ còn sót prefill `heightCm` ở M13 (xem mục 3.2) |
| **TB-07** | Lịch học M07 lệch tuần `30/11`, lệch -7h | PR `#83` (`0a5985f`) | `MySchedulePage.tsx:219` tính động thứ Hai tuần hiện tại giờ VN, sửa timezone |
| **TB-10** *(ẩn nút)* | Lễ tân thấy nút `HỦY (VOID)` khi không có quyền | PR `#86` (`891cffac`, đang mở) | Đã ẩn nút theo `hasPermission('receipt.void')`; chỉ còn lỗi hiện sau modal (xem mục 3.2) |
| **TB-14** | Lộ mã nội bộ (`UC42`, `FR-5.1`, `BR-12`, `(C03)`…) | PR `#84` (`df6c576`) | Đã dọn sạch khỏi UI |
| **TB-15** | Enum tiếng Anh thô trên UI | PR `#84` (`df6c576`) | Đã map qua `frontend/src/utils/enumLabels.ts` |
| **TB-17** *(chính tả)* | Lỗi chính tả `"Nội nội dung đơn"` | PR `#84` (`df6c576`) | Đã sửa ở `CashCollectionModal.tsx:129` |
| **TB-18** *(ký hiệu)* | Ký hiệu tiền `đ` thay vì `₫` | PR `#84` (`df6c576`) | Đã thống nhất `formatVnd` (`₫`) |
| **TB-20** | Lịch sử điểm danh M08 hiện giờ `12:00` (-7h) | PR `#83` (`0a5985f`) | `MyClassDetailPage.tsx:353` đã đổi sang `toVnTimeHhmm(a.startsAt)` |

---

## 5. Đề xuất thứ tự xử lý & phân công

| Ưu tiên | ID | Công việc | Phụ trách |
|---|---|---|---|
| **P0** | Merge PR `#86` | Merge RBAC UI để có sẵn phần ẩn nút quyền (`TB-10`) | Leader |
| **P0** | **C-06** | Đặt `Maximum Pool Size=50;Connection Idle Lifetime=60` cho Npgsql | Đạt / Bảo |
| **P0** | **C-03** | Bỏ `withNotFoundFallback` dữ liệu giả ở G16/G17 (`managerApi.ts`) | Hải |
| **P0** | **TB-01** | Bỏ fallback `openClasses[0]` ở `ClassDetailPage.tsx:91`, hiện 404 | My |
| **P1** | **C-02** | Thêm `POST /api/orders/{id}/cancel` (kèm hủy payOS) + nối UI & chống trùng toast | Đạt + My |
| **P1** | **C-05**, **TB-17/18/19 (BE)** | Bổ sung trường cho `CashSummaryItemDto`, `OrderDto`, `InvoiceDto`, `ClassReportItemDto`, `ReportCollectorDto` | Đạt |
| **P1** | **TB-02**, **TB-09**, **TB-11** | Retry/khóa hàng `EnrollAsync`; chặn ngày quá khứ & xung đột preview; trần giá `1B` | Bảo |
| **P1** | **TB-16**, **TB-17/18 (FE)**, **TB-10 (modal)**, **TB-22** | Sửa tràn ngang 390px, tab Biên nhận, Esc modal, `-0 ₫`, lỗi trong modal void, mở form trả lời R10 | Hải |
| **P1** | **HT-01**, **HT-02**, **HT-03** | Ổn định bộ test backend & Playwright E2E | Bảo / Đạt / My |
| **P2** | **TB-03**, **TB-08**, **TB-12**, **TB-13**, **T-19**, **T-22**, **T-24** | Chống gửi đúp phiếu hỗ trợ, sửa `seed-dev.sql`, tách rate limit AI & bổ sung rate limit, `schedule.view_all` | Bảo |
| **P2** | **TB-06 (sót)**, **T-14**, **TB-21**, **T-23** | Bỏ prefill `heightCm` M13; Việt hóa PDF biên nhận; số liệu trang chủ HLV/Lễ tân; cập nhật `API-SPEC.md` | My, Đạt, Hải, Bảo |
| **P3** | **C-04**, **T-01…T-18**, Perf FE | Hoàn thiện các màn/API còn thiếu trong `HANDOFF.md`, polish UI nhỏ & lazy-load route | Cả nhóm |
