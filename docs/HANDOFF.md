# HANDOFF – Sports Center Management System (SCMS)

Tài liệu tổng quan và bàn giao dùng chung cho cả nhóm 4 thành viên (và mọi phiên làm việc mới). Đọc file này trước khi bắt đầu. Tài liệu dự án nằm trong `docs/` của repo `tgbaonguyen-dev/SCMS` (không push thẳng lên `dev` hoặc `main`, xem mục Git rules trong `AGENTS.md`). Code .NET nằm ở `backend/`, frontend ở `frontend/`.

Cập nhật: 14/12/2026. Phiên bản SRS: 0.8 (đã đồng bộ đầy đủ với mã nguồn thực tế 14/12/2026). Phiên bản DB: `v1.5-2026-12-09`.

---

## 1. Bối cảnh & Phân công nhóm

- **Dự án:** Hệ thống Quản lý Trung tâm Thể thao. Đồ án môn học SWP391, thời gian làm **3 tuần**. Tên sản phẩm: **Kinetra** (Kinetic + Central, "trung tâm của vận động"); tên đồ án: SCMS.
- **Nhóm 4 thành viên:**

  | Thành viên | Mảng | Phụ trách |
  |---|---|---|
  | Nguyễn Trần Gia Bảo (SE183271) | Backend | Figma (sáng & tối, đã xong), database, nghiệp vụ chính: danh mục, phòng, khóa học, lớp, sinh lịch, đăng ký lớp, gói thành viên, hỗ trợ, đào tạo Flow 4, AI Flow 5 |
  | Nguyễn Huỳnh Đạt | Backend | Đăng nhập JWT, Email OTP, quản lý thành viên/nhân sự, phân quyền 35 quyền (`UC13`), nhật ký, cấu hình; toàn bộ thanh toán (VietQR, webhook, tiền mặt, biên nhận PDF), báo cáo, Hangfire jobs |
  | Trương Đặng Thảo My | Frontend | Website công khai (`P01`–`P06`), xác thực (`A01`–`A05`), cổng Học viên (`M01`–`M13`) |
  | Lê Quang Hải | Frontend | Quầy lễ tân (`R01`–`R11`), cổng Huấn luyện viên (`C01`–`C09`), cổng Quản lý (`G01`–`G18`) |

  Flow 4–5 ai hoàn thành phần chính trước thì hỗ trợ nhận tiếp.
- **Figma:** file "Sports Center Web — Hyperfit Aesthetic" (key `FziBGmOrq3YtS5V4p2qse0`), trang 01 Design System có bộ nhận diện (logo Ki, pattern 4×4, 5 biến thể màu theo vai trò), các trang 02–08 là màn hình theo vai trò — **đã cập nhật toàn bộ 8 trang (118 node) sang Email & Email OTP**.
- **Stack đã chốt:** Backend dùng **.NET 10 (ASP.NET Core + EF Core + PostgreSQL 17)** trong `backend/`; Frontend dùng **React 19 + TypeScript, Vite, Tailwind CSS v4, oxlint** trong `frontend/`. Không tự ý đổi stack nếu chưa thống nhất cả nhóm.
- **Ngôn ngữ làm việc:** trao đổi và tài liệu SRS bằng **tiếng Việt**; toàn bộ Git (branch, commit, PR) bằng **tiếng Anh** (xem `AGENTS.md`).
- **Đề bài:** 4 vai trò Center Manager (Quản lý), Coach (Huấn luyện viên), Member (Học viên), Receptionist (Lễ tân) + Khách chưa đăng nhập. Flow 1–3 bắt buộc, Flow 4–5 mở rộng, Flow 6 ngoài phạm vi. Đề bài gốc được tóm tắt ở Phụ lục A của SRS (ma trận truy vết 32 dòng).

## 2. Quy ước làm việc & tài liệu chung của nhóm

- **Kiểm soát phạm vi:** bám sát mức tối thiểu đủ dùng theo đề bài và SRS; không tự ý thêm tính năng ngoài phạm vi hoặc tự chế quy tắc nghiệp vụ khi thiếu spec — phải báo leader/nhóm chốt trước.
- **Tài liệu sửa tiếp được:** mọi tài liệu SRS và ERD đều sinh từ nguồn Markdown/YAML/DBML (không sửa trực tiếp file sinh).
- **Khuôn đặc tả use case đã chốt (không thay đổi cấu trúc):**
  - Mỗi UC là **một bảng** gồm: thông tin chung → Luồng cơ bản (Basic Flow) → Luồng thay thế (Alternative Flow) → Luồng ngoại lệ (Exception Flow) → Quy tắc nghiệp vụ. Bảng dữ liệu đầu vào để riêng bên dưới.
  - Luồng thay thế và ngoại lệ **đánh số 1, 2, 3 từ trên xuống, không ghi rẽ từ bước nào**. Mỗi dòng tự mô tả đủ tình huống ("Khi …, …"), kết thúc bằng "Quay lại bước N của luồng cơ bản" hoặc "Use case kết thúc".
  - Không dùng cột "Rẽ từ bước", tiền tố "Ở bước N:", hay chèn nhánh ngay dưới bước cơ bản.
- **Ghi chú cá nhân của từng thành viên / từng agent:** lưu trong `docs/decisions/` (đã git-ignore, không bao giờ push lên repo chung).

## 3. Trạng thái hiện tại

SMTP, Pickup và Resend dùng mẫu HTML Kinetra kèm bản chữ thuần cho OTP và biên nhận. Email biên nhận và PDF A5 dùng chung dữ liệu thanh toán (UC38). Cấu hình `Email:PortalBaseUrl` bằng địa chỉ HTTPS của cổng học viên để hiện nút xem biên nhận và lịch sử giao dịch. Môi trường Development mặc định dùng `http://localhost:5173`. Khi thiếu địa chỉ hợp lệ, thư hướng dẫn mở mục Biên nhận của tôi. PDF vẫn được đính kèm. Khung VietQR ở trang đơn của học viên và lễ tân dùng chung giao diện.

| Hạng mục | Trạng thái |
|---|---|
| Nghiệp vụ | **Đã chốt** toàn bộ, kể cả phân quyền |
| SRS tiếng Việt v0.7 | **Xong**, theo chuẩn IEEE 830 của trường, 50 use case đặc tả đầy đủ, xuất được Word (`SRS-SCMS-VI.docx`) |
| ERD | **Xong v1.3** (`docs/db/v1.3-2026-12-06/`, 42 bảng, bổ sung xóa mềm `training_plans.deleted_at` & `equipment.deleted_at` và `ai_recommendations.applied_plan_id/applied_at`; sao lưu `v1.0`, `v1.1`, `v1.2`, có `CHANGELOG.md`) |
| Danh sách màn hình | **Xong**, 55 màn hình (`docs/requirements/screens.md`) |
| Biểu đồ (use case, hoạt động, trạng thái) | **Chưa vẽ**. 14 chỗ trống trong SRS để nhóm bổ sung |
| Trang bìa SRS, cột "Người viết" của UC | Để trống cho nhóm điền trước khi nộp |
| Phụ lục E (179+ giả định thiết kế) | **Duyệt dần** khi code tới từng UC (theo `_NOTES-A.md` & Figma/FE hiện tại: UC04 đăng xuất không có bước xác nhận) |
| SRS tiếng Anh | **Chưa làm** (khuôn sẵn sàng: `tools/build.py en`, `uc_render.py` có nhãn EN) |
| `schema.sql` đầy đủ | **Xong v1.3** (`docs/db/v1.3-2026-12-06/schema.sql`, 42 bảng PostgreSQL 17, bổ sung `training_plans.deleted_at` + migration `002`, định danh & OTP bằng Email, `btree_gist`, partial unique, append-only trigger, seed data, đã test chạy sạch trên Docker) |
| SCMS-55 – Thông báo và tác vụ định kỳ | Nhánh `feat/notifications-scheduled-jobs` đã bổ sung vòng đời lớp, buổi, gói và hạn lựa chọn, nhắc gói và buổi, cảnh báo thiếu sĩ số, chốt điểm danh, mời đánh giá và email tin lớp. Job hết hạn nhả chỗ trước khi gọi payOS. Job hủy QR thử lại mỗi phút khi gateway lỗi. Chạy migration 004 trên DB v1.4 trước khi phát hành. |
| Tên tác nhân | **Đã thống nhất tiếng Việt** trong SRS (PR #18): Khách, Học viên, Lễ tân, Huấn luyện viên, Quản lý. Bảng tác nhân giữ tên gốc tiếng Anh trong ngoặc. Code giữ tên tiếng Anh (`MemberProfile`, `coach_id`) |
| Repo và Git | **Xong**: nhánh `dev`/`main`, ruleset, lefthook, README tiếng Anh, mẫu PR, bảng định tuyến agent (mục 6b), cấu hình deploy gộp 1 container lên Railway (`Dockerfile`, `railway.toml`, `docs/DEPLOY-RAILWAY.md`) |
| Thiết kế & API Contract | `docs/design/DESIGN.md`, `docs/design/API-SPEC.md` (164 REST endpoint cho 50 use case và 55 màn hình) và **`docs/design/FRONTEND-UI-STANDARD.md`** (bộ chuẩn giao diện, token dark-mode, thiết kế component/utility/enum dùng chung và khung mẫu trang cho nhóm FE & coding agent, gắn luật bắt buộc trong `frontend/AGENTS.md`). Ghi chú thảo luận cục bộ lưu ở `docs/decisions/<agent>/` (git-ignored) |
| Figma | **Đã đồng bộ Email OTP** toàn bộ 8 trang (`01`–`08`, 118 node) trên file `FziBGmOrq3YtS5V4p2qse0` |
| Jira (`SCMS`) | **Đã dựng & đồng bộ backlog** trên `camellya.atlassian.net` (8 Epics + Tasks gắn bảng REST API chi tiết, đã đồng bộ 100% Email auth; đã đóng `SCMS-68`, `SCMS-69`, `SCMS-70` sau `#70`/`#75`, mở `SCMS-71`–`SCMS-74` và **7 gói task FE mới `SCMS-75`–`SCMS-81`** (để trống Assignee cho nhóm tự nhận, phủ 100% lỗi rà soát UI/UX, style bảng/sidebar, múi giờ, date/time `dd/mm/yyyy` + 24h, tích hợp BE `v1.3` và Playwright E2E)) |
| API phân quyền UC13 | **Đã hoàn tất (`#91` + `SCMS-82`):** đọc ma trận 35 quyền, lưu và khôi phục mặc định theo vai trò trên G04 (`#91`); dựng `[RequirePermission]` + `IAuthorizationPolicyProvider` + `PermissionChecker` có `IMemoryCache` và xóa cache ngay sau khi `RolePermissionService` lưu, đồng thời áp đủ phân quyền động cho toàn bộ 41 endpoint còn lại (gồm kiểm tra ngữ cảnh `injury.view`, `health.view`, `message.email`, `class.roster_all`, `ticket.handle`, `ticket.facility`, `membership.adjust`). |
| `SCMS-20` & `SCMS-21` Quản lý Nhân sự, Thành viên & Đổi Email (`UC08`, `UC10`–`UC12`) | **Đã hoàn tất (BE + FE + PostgreSQL tests + Playwright E2E):** bổ sung `/api/staff` (danh sách, tạo kèm mật khẩu tạm 1 lần & `coach_profiles`, sửa, khóa/mở khóa chặn tự khóa/Manager cuối/HLV còn buổi, đặt lại mật khẩu, thu hồi phiên + audit log), mở rộng `/api/members/{id}` (`GET`/`PUT`/khóa/mở khóa bắt buộc lý do, ẩn/chặn sửa chấn thương với Lễ tân `FR-4.8`), thêm `UC08` Đổi Email (`/api/users/me/change-email/*` tự đổi kiểm tra mật khẩu không tăng `failed_login_count` + `/api/members/{id}/change-email/*` đổi hộ quyền `member.change_email`), nối trọn FE `G02`/`G03`/`M03` và xác minh 358/358 BE tests + 22/22 E2E. |
| Code .NET | **Đã merge lên `dev` (tới PR `#79`):** toàn bộ phần nghiệp vụ Backend của Bảo đã **hoàn tất trọn gói** (#38–#42, #51/#52/#54, #64/#65, #69, #70, #75 và **#79**: củng cố bảo mật/ổn định/concurrency/AI, chuyển mặc định sang **`gemini-3.5-flash-lite`** với `thinking_level: "minimal"`, DB `v1.3-2026-12-06` thêm xóa mềm `training_plans` & `equipment`, `ai_recommendations.applied_plan_id/applied_at`, bắn thông báo in-app `UC44`/`UC45`/lớp miễn phí, `summary.myReview`, chặn lớp `DRAFT`/`CANCELLED` ở nhận xét & tin nhắn — **301/301 tests pass, 0 skip** trên PostgreSQL 17), cùng PR #37 của Đạt (Email OTP `UC01`–`UC06`, JWT thu hồi phiên, MailKit SMTP + Hangfire retry mã hóa OTP, Swagger UI `/swagger`) và PR #44 (`[Authorize]`/`[Authorize(Roles = ...)]`). PR #71 đã triển khai thanh toán và báo cáo (`UC35`–`UC39`), xử lý đơn chênh lệch của `UC33`/`UC37` và kiểm thử biên nhận. Sau khi đồng bộ dev ở `0c2ffb1`, bộ test của nhánh đạt **324/324** trên PostgreSQL với schema v1.3. Frontend đạt lint, build và **2/2** E2E Chromium với API thật và các tài khoản demo đã đổi mật khẩu lần đầu. Cần xác minh webhook bằng giao dịch payOS thật. **Còn lại (thuộc mảng Đạt):** phân quyền động 35 quyền (`UC13` + `[RequirePermission]`), quản lý Member/Staff (`UC08`–`UC12`), Nhật ký/Cấu hình (`UC40`–`UC41`) và các job định kỳ Hangfire |
| Frontend | **Đã merge lên `dev` (tới PR `#78`, `#81`, `#82`, `#83`, `#84`, `#85`, `#86`, `#87`, `#88`, `#102`):** `oxlint` 0 lỗi, `tsc -b && vite build` pass, đã xác minh Playwright E2E trên API thật. Đã hoàn tất nền tảng `SCMS-13`/`SCMS-14`, Auth (`A01`–`A05`), Website Công khai (`P01`–`P06`, `SCMS-76`), Cổng Học viên (`M01`–`M13`, `SCMS-77` — bật mua gói VietQR thật + `<QRCodeSVG>` + 15 chỉ số `UC50`), Cổng HLV (`C01`–`C02` `#102`, `C03`–`C09` & `R09` `SCMS-78` — khớp 100% BE `v1.3` + chỉ đọc Quản lý `FR-4.11`), Chuẩn hóa UI Copy/Enum/Ngày giờ/Tiền tệ (`SCMS-80`, `#84`), Phân quyền động 35 quyền & `403 → X02` (`SCMS-73`, `#86`), Upload ảnh thật/Mở lại khóa `G09`/Gộp adapter phòng/`React.lazy()` (`SCMS-72`, `#87`), chuẩn bị FE `G16`/`G17` (`SCMS-74`, `#88`) và sidebar thu gọn + mobile drawer (`SCMS-75` phần 1, `#78`). **Các việc FE còn lại (theo dõi trên Jira, tạm hoãn giao diện sáng):** `SCMS-74` (gỡ `localStorage` fallback & nghiệm thu live sau khi BE `SCMS-54` merge), `SCMS-75` (phần UI Kit/`DateField`/`TimeField`), `SCMS-79`, `SCMS-81`, `SCMS-48` (`G10`–`G12`, đã xong), `SCMS-40` (`G13`/`G14` đã mở khóa sau `#75`), `SCMS-33` (`R10` xử lý phiếu + hoàn thiện `C09`, và `R01`/`R02`/`R04`/`R05`), `SCMS-27` (`R03`) |
| SCMS-33 | **Đã merge `#68` lên `dev` (`f946e19`):** G05 đã quản lý danh mục theo API thật; R10 có hàng đợi & chi tiết chỉ đọc; C09 có modal tái sử dụng. Đã chốt `UC17` (tiêu đề C09 nhập tay `1–150` ký tự, điểm mở ở sidebar Cổng HLV theo `ticket.facility`, nội dung/phản hồi `≤ 2.000` ký tự, R10 đi 1 chiều `NEW → IN_PROGRESS → DONE` khóa phiếu `DONE`) — `M12` đã đồng bộ ở `#72`, còn `C09`/`R10` hoàn thiện ở PR sau; R01, R02, R04 chờ BE (`SCMS-20/21/29/49/51/52`). |
| `SCMS-24` Hồ sơ Member & đổi Email | **Đã merge `#63` lên `dev`** (xong phần M02; M03 chờ BE `SCMS-20`): M02 đã cải thiện và sửa được khai báo PAR-Q+ theo `FR-1.24`; đổi Email (M03) chờ backend (`SCMS-20`). Chi tiết ở mục 3b |
| `SCMS-32` Gói thành viên & phiếu hỗ trợ của Học viên | **Đã merge `#72` lên `dev` (`031c197`):** củng cố `P04`, `M04`, `M05`, `M12` (đồng bộ `UC17`). Mua gói bằng API thật đã bật lại ở `#83` (`SCMS-77`). Chi tiết ở mục 3c |
| `SCMS-40` / `SCMS-83` Danh mục Quản lý `G06`–`G09` & `G13`–`G14` | **G06–G09 đã merge `#73` (`30e574a`); G13–G14 (`SCMS-83`) đã merge `#98` (`d5b93d5`):** hoàn thiện 2 màn hình 2 bước **G13 Chặn phòng** (`/manager/room-closures`, `UC25`) và **G14 Ngày nghỉ lễ** (`/manager/holidays`, `UC26`) nối 100% API thật từ `#75` (`preview-conflicts`, tạo/sửa/hủy/xóa, hàng đợi `affected-sessions` dùng chung kèm `push-to-end`, đổi phòng/đổi giờ và hủy buổi). Đã xác minh lint, build và Playwright E2E (2/2 `closures-g13-g14` + 2/2 `smoke`). |
| `SCMS-75` Chuẩn hóa UI Kit, Sidebar & Date/Time | **Đã merge phần 1 `#78` lên `dev` (`a18149d`):** nhóm sidebar thu gọn, mobile topbar + slide-over drawer, token `--color-border-default`, E2E `sidebar-layout.spec.ts`. Còn phần UI Kit / `DateField` / `TimeField` (`In Progress`). |
| `SCMS-76` Sửa lỗi Website Công khai (`P01`–`P06`), Auth (`A01`–`A05`, `UC04`) & Thông báo/Lỗi (`X01`–`X02`) | **Đã merge `#81` lên `dev` (`5a1b7ef`):** sửa nút quay lại trang chủ `A01`, gỡ `/logged-out` & fake session, thêm `returnTo` + auth guard `/change-password`, thêm hamburger menu header (`390px`/`768px`/`1440px`), sửa lọc cấp độ `BASIC`, lọc `courseId`/`fromDate`–`toDate`/phân trang server `P02`/`P05`, sửa giờ VN/sức chứa phòng/sticky card/xác nhận đăng ký `P03`, hỗ trợ deep link `/member/enrollments/:id/resolve` (có RBAC guard), đồng bộ chuông `X01` & nối nút Thông báo trên `InternalPortalLayout`. |
| `SCMS-77` Sửa lỗi & Nâng cấp Cổng Học viên (`M01`–`M13` & `summary.myReview`) | **Đã merge `#83` lên `dev` (`0a5985f`):** gỡ đơn giả `DH00000851` & QR MB Bank giả, khu "Việc cần làm" thật `M01`, gộp nút lưu cuối PAR-Q+ & `healthDeclaredAt` `M02`, thông báo `EmailChanged` khi đổi Email `M03`, kiểm `<16t` & bật mua gói VietQR thật `M05`, tích hợp `<QRCodeSVG>` + Copy STK/số tiền + `Cancelled`/`Resolved` `M06`, sửa lệch `-7h` giờ VN + lưới tháng 7 cột + Cầu lông `M07`, tích hợp `summary.myReview` + `TrainingPlanContent` `M08`/`M09`, hạn 7 ngày theo timestamp `M10`, escape HTML A5 + `Voided`/`Adjusted` `M11`, `<textarea>` + đếm ký tự `M12`, đủ 15 chỉ số + 14 ngưỡng UC50 chuẩn BE + SVG tooltip/BMI/WHR `M13`. Đã xác minh Playwright E2E |
| `SCMS-78` Sửa lỗi & Hoàn thiện Cổng HLV (`C03`–`C09`, `R09`) | **Đã merge `#85` lên `dev` (`bcc58cd`):** hoàn thiện `C03`–`C09` & `R09` khớp 100% BE `v1.3` (xóa mềm kế hoạch tập, `appliedPlanId`/`appliedAt`, 14 chỉ số `UC50`, 9 câu PAR-Q+, cửa sổ nhận xét 24h, chặn chỉ đọc Quản lý `FR-4.11` trên `C04`/`C05`/`C06`/`C03→C07`, bộ E2E Postgres 17 cô lập `test:e2e:scms78`). |
| `SCMS-80` / PR `#84` Chuẩn hóa UI Copy, Enum, Ngày giờ & Tiền tệ | **Đã merge `#84` lên `dev` (`df6c576`):** đồng bộ `@/utils/{date,currency,enumLabels}` theo `docs/design/FRONTEND-UI-STANDARD.md` (đủ 23 enum DBML v1.3, `VN_TIME_ZONE`, `formatSignedVnd`), gỡ mã SRS/màn hình/enum thô trên 4 cổng và bổ sung E2E `ui-copy-i18n-cleanup.spec.ts`. |
| `SCMS-54` / `SCMS-74` – Nhật ký và cấu hình (`G16`, `G17`) | Đã triển khai trên `feat/audit-manager-api`. G16 tra cứu nhật ký PostgreSQL. G17 đọc và lưu 20 cấu hình, phát hiện xung đột theo nhóm và ghi nhật ký trong cùng giao dịch. Hai màn hình gọi API thật. |
| `SCMS-73` Đồng bộ phân quyền RBAC động FE, siết quyền Flow 4 (`FR-4.11`) & `403 → X02` Cổng Học viên | **Đã merge `#86` lên `dev`:** gắn đủ 35 mã quyền động trong `portalAccess.ts` (hỗ trợ route đa quyền OR cho `C06`, `R07`, `R08`), cấp phát `PortalPermissionsContext` từ `/api/auth/me` để ẩn/chặn nút hành động & quick-actions (`C03`, `C04`, `C06`, `R07`, `R08`), giữ chế độ chỉ đọc Quản lý `FR-4.11`, và bổ sung `SessionScopedErrorBoundary` + `isOnMemberPortalPath()` đẩy `403 FORBIDDEN` cổng Học viên về `X02` và thoát sang `/support` không lặp. Đã xác minh Playwright E2E `dynamic-rbac-ui.spec.ts`. |
| `SCMS-72` Tích hợp Upload ảnh thật, Mở lại khóa học (`G09`), Gộp adapter phòng & `React.lazy()` | **Đã merge `#87` lên `dev`:** thêm helper `uploadImageApi` (`POST /api/uploads/images`, `multipart/form-data ≤ 5 MB`, JPG/PNG/WEBP) + `resolveUploadedImageUrl` (gồm cả `coachAvatar.ts`) + Vite `/uploads` proxy và nối lên `M02` (`avatars`), `C08` (`coaches`), `G06` (`sports`), `G07` (`rooms`); thêm nút "Mở lại" (`POST /api/courses/{id}/reopen`) trên `G09` kèm xử lý lỗi môn học ngừng sử dụng; gộp `facilityRoomsApi.ts` và các hàm đọc phòng trong `supportApi.ts` về `catalogApi.ts`; áp dụng `React.lazy()` + `<Suspense>` (cả root và bên trong `InternalPortalRoute`) giúp bundle JS chính giảm từ ~1 MB xuống ~346 kB. Đã xác minh lint, build và Playwright E2E (4/4 `upload-reopen-lazy` + 2/2 `smoke`). |
| `SCMS-85` Quầy Lễ tân: Xử lý phiếu hỗ trợ (`R10`) & Check-in 1-click / Cộng bù ngày (`R01`) | **Đã merge `#99` lên `dev` (`0c024b1`):** nâng cấp `SupportQueuePage.tsx` (`R10`) sang xử lý đầy đủ `UC17` (trả lời phiếu 1–2.000 ký tự, chuyển trạng thái 1 chiều `NEW → IN_PROGRESS → DONE`, khóa thao tác khi `DONE`, kiểm tra quyền `ticket.handle`); bổ sung nút **Check-in vào phòng** 1-click (`POST /api/check-ins`, quyền `checkin.create`) và modal **Cộng bù ngày gói** (`POST /api/memberships/{id}/adjust-days`, quyền `membership.adjust`) ngay trên `CounterPage.tsx` (`R01`), kèm trường bổ sung `currentMembershipId` trên `GET /api/members/{id}`. Đã xác minh `dotnet build`, `dotnet format`, `oxlint`, `vite build` và Playwright E2E (2/2 `reception-r10-r01` + 2/2 `smoke`). |
| `SCMS-88` Chính sách hoàn tiền và lịch sử hoàn tiền (UI) | **Đã merge `#123` lên `dev`:** `M07` giải thích chính sách và hiển thị kết quả thật của `POST /api/enrollments/{id}/cancel` (`AWAITING_REFUND` hoặc `CANCELLED`), `M08` chỉ dẫn sang `M07`; `R08` và `G15` dùng chung `RefundHistoryPanel` đọc `GET /api/refunds` (lọc ngày, lọc nguồn, phân trang server, quyền `refund.record`); `G16`/`G17` dùng chung `utils/systemSettingLabels.ts` (22 khóa, gồm nhãn `policy.member_cancel_refund_hours`); `P01` giờ mở cửa thật; `R01` cộng bù theo gói cuối chuỗi; `G17` công tắc cho cấu hình kiểu bool; `G16` lọc theo mã audit AI; quyền động ở trang chủ Lễ tân/HLV. |
| `SCMS-89` Báo cáo & Chốt quỹ ngày (`R11`, `G15`, `UC39`) | **Đã merge `#124` lên `dev`:** hợp nhất workspace báo cáo (`ReportsWorkspace`), mở truy cập báo cáo cho Lễ tân/HLV theo quyền động, nối đủ 6 trường `CashSummaryItemDto` & tải PDF biên nhận thật ở `R11`. |
| `SCMS-90` Sửa luồng Học viên và trang công khai (`M10`, `P02`, `P03`, lỗi/bản địa hóa) | **Đã merge `#125` lên `dev`:** khóa gửi lặp và không gửi lại khi làm mới lỗi ở `M10`, 404 thật cho `P03`, lọc và phân trang phía máy chủ cho `P02`, trạng thái lỗi tiếng Việt có "Thử lại" chỉ đọc cho 6 trang. (Race BE `cancelled-class-choice` đã được giải quyết ở PR `#127`.) |
| Nâng cấp UI/UX toàn hệ thống & Thư viện hiện đại (`feat/ui-modern-libraries-polish`) | **Đã merge lên `dev`:** đồng bộ giao diện kính tối Graphite-Obsidian & chuẩn hóa tiêu đề/sidebar Pascal Case trên cả 4 cổng (Manager, Coach, Receptionist, Member); gỡ toàn bộ `SpotlightCard`; tích hợp biểu đồ `recharts` (`ManagerDashboardPage`, `ManagerReportsPage`), `@base-ui/react` (`ManagementDialog` compact/wide/drawer, `Select`, `DatePicker`, `Checkbox`, `Switch`), `cmdk` (`CommandPalette`), `sonner` toast; dựng bảng **Lịch tuần 3 Ca (`WeekCalendar`)** tối giản kèm popup chi tiết cho Manager/Coach/Member; bổ sung `CoachHomePage` & `ReceptionHomePage` kéo API thật, `TrainingPlanContentView` dùng chung, Master-Detail `CoachMemberProfilePage`, dropdown `NotificationBellDropdown` và sửa sidebar `/notifications`. |
| Hoàn thiện các tiêu chí QA UI/UX & chức năng còn thiếu (`UI-01`–`UI-06`, nhánh `feat/qa-ui-gaps-polish`) | **Đang mở PR vào `dev` (chỉ FE, 0 thay đổi BE):** bổ sung xóa mềm thiết bị trên `G08` (`DELETE /api/equipment/{id}` kèm báo lỗi `409` khi thiết bị đang gắn phòng/phiếu), bổ sung nút & modal **Điều chỉnh biên nhận** trên `R07` (`POST /api/invoices/{id}/adjust`, `UC38`), thêm ô ghi chú tùy chọn + chuẩn nhãn `(₫)` trên modal thu tiền mặt `R06`/`R08`/`G09`, tách helper `sportBanner.ts` & bổ sung 4 ảnh Hyperfit riêng cho Cầu lông, Bóng bàn, 2 HLV và 4 bước hành trình trên `/`/`/classes`/`/coaches`, thay 2 chỗ `.toISOString().slice(0, 10)` còn sót bằng helper `@/utils/date`, và thống nhất từ ngữ `Gói thành viên`. Đã xác minh `oxlint`, `tsc -b && vite build`, `qa-ui-gaps.spec.ts` (3/3) và `smoke` + `ui-copy-i18n-cleanup` trên local. |

## 3b. SCMS-24: M02 Hồ sơ của tôi và M03 Đổi Email (04/12/2026)

Phần này ghi hiện trạng sau khi merge PR `#63` vào `dev` (`3ebf840`). PR này không đổi SRS, backend hay hợp đồng API; hợp đồng PAR-Q+ đến từ `#64`/`#65`.

### Đã triển khai

- **M02, dùng API thật `GET`/`PUT /api/members/me/profile`:**
  - Có trạng thái đang tải, lỗi kèm "Thử lại" và rỗng (`404`). Không hiện form khi chưa tải được hồ sơ.
  - Kiểm tra trường theo UC07, báo lỗi tại từng trường; dưới 16 tuổi bắt buộc đủ tên và SĐT người liên hệ khẩn cấp (FR-1.5), tính theo ngày Việt Nam như backend.
  - Bố cục theo Figma `36:105`: form bên trái, thẻ Email và Mật khẩu bên phải.
- **M03 (giao diện theo Figma `36:186`, giữ 2 bước của UC08):**
  - Kiểm tra mật khẩu, định dạng và Email trùng Email hiện tại ở phía giao diện; chặn gửi đúp; đóng bằng "Đóng" hoặc Escape.
  - Khi máy chủ trả `404`/`405`, báo chức năng chưa khả dụng và giữ nguyên phiên.
  - Không còn mượn `useMockPayments`; chỉ giả lập khi `VITE_USE_MOCK_API=true`.

### Khai báo sức khỏe PAR-Q+ (FR-1.24)

- 9 câu cố định theo FR-1.24, lưu theo vị trí. Mỗi câu Có / Không / Bỏ trống (`true` / `false` / `null`). Không có câu hỏi động hay phiên bản bộ câu hỏi.
- Câu 8 (index 7, mang thai hoặc mới sinh) chỉ hiện khi giới tính là Nữ; Nam và Khác thấy câu 1–7 và câu 9 (giữ nguyên số), mảng gửi đi vẫn đủ 9 phần tử với `null` ở index 7.
- `healthDeclaration` và `healthNote` chỉ được gửi khi Học viên tự đổi đáp án đang hiển thị hoặc ghi chú. Đổi riêng giới tính, sửa trường khác, hoặc sửa rồi trả về giá trị cũ đều không gửi hai field này. `hasHealthFlag` do backend tính.
- Giới hạn 2.000 ký tự của ghi chú sức khỏe (UC07) chỉ áp dụng khi lần lưu có gửi khai báo. Ghi chú đã lưu dài hơn (backend không giới hạn) được giữ nguyên và không chặn việc sửa trường khác.
- Khi đang lưu, form hồ sơ và khai báo bị khóa; lưu lỗi thì mở lại và giữ bản đang sửa.
- Xóa khai báo: chọn "Bỏ trống" hết và xóa ghi chú, backend lưu 9 `null`. Không có cách đưa về trạng thái "chưa từng khai báo".

### Quyết định đã chốt cho PAR-Q+ (04/12/2026)

- **Chấp nhận hành vi `ProfileService` (`#65`):** backend xóa `index 7` (câu mang thai) và tính lại `hasHealthFlag` ở mọi lần lưu hồ sơ có giới tính sau khi lưu khác Nữ, kể cả khi request không gửi field sức khỏe. Đây là hành vi đúng chủ đích vì Nam/Khác không áp dụng câu hỏi mang thai.
- **Không cần migration dữ liệu cũ:** dự án đang ở giai đoạn phát triển, chưa có dữ liệu production thật (`docs/db/seed-dev.sql` chỉ có 2 tài khoản mẫu đều `false`). Từ sau `#63`/`#65`, hồ sơ Nam/Khác luôn lưu `null` ở `index 7`, không phát sinh lệch nghĩa khi chuyển giới tính.

### Bị chặn, chưa triển khai

| Tiêu chí | Đang chờ |
|---|---|
| Đổi Email (UC08, FR-1.18) | Backend chưa có `POST /api/users/me/change-email/send-otp` và `/confirm` (`SCMS-20`): cần kiểm tra mật khẩu, OTP, mã lỗi, thu hồi mọi phiên và ghi nhật ký |
| Về A01 với thông báo "đã đổi Email" | Router/auth dùng chung; hiện giao diện dùng lý do hết phiên |
| Đánh dấu người liên hệ khẩn cấp khi chuyển từ UC15/UC27 | Router dùng chung |
| Ảnh đại diện (UC07) | Backend đã bổ sung `POST /api/uploads/images` (PR `#75`); phần nối FE thay cho data URL theo dõi ở `SCMS-72` |

### Kiểm chứng

- PAR-Q+ sau review độc lập (04/12/2026): **33/33** kiểm tra Playwright với backend sau `#65` và PostgreSQL 17 tạm, tách riêng; thêm **4/4** kiểm tra hành vi mock của adapter. Hành vi xóa index 7 ở backend được tái hiện cho cả Nam và Khác.
- Hai lỗi của vòng review cuối: **10/10** kiểm tra Playwright (ghi chú 2.001 ký tự) và **6/6** kiểm tra mock `localStorage`.
- Đợt trước (03/12/2026) cho phần hồ sơ và M03: **43/43** và **26/26**; không chạy lại. Các ca PAR-Q+ của hai đợt này không còn áp dụng.
- Các bước OTP của M03 (đếm ngược, sai mã, hết số lần, thành công) chỉ được kiểm ở đợt đầu bằng phản hồi giả trong test, **chưa kiểm với backend thật**.
- `npm run lint`, `tsc -b`, `npm run build`, `git diff --check`: đạt.
- Script Playwright là script tạm, không nằm trong repo.

## 3c. SCMS-32: Gói thành viên và Phiếu hỗ trợ của Học viên (05/12/2026)

Đã merge PR `#72` vào `dev` (`031c197`). Chỉ đổi frontend; không đổi SRS, backend, hạ tầng đăng nhập hay hợp đồng thanh toán.

**Review độc lập cuối (05/12/2026): sẵn sàng mở PR (READY FOR PR), không còn phát hiện chặn.** Lượt đầu cùng ngày kết luận chưa sẵn sàng vì thẻ phiếu đang mở không cập nhật khi làm mới danh sách; lỗi đó và các điểm nhỏ đi kèm đã sửa và được xác nhận lại.

**Sẵn sàng mở PR không có nghĩa là `SCMS-32` đã xong.** Nghiệm thu Jira đầy đủ vẫn **chưa đạt**, chưa chuyển task sang `Done`:

| Tiêu chí Jira | Tình trạng |
|---|---|
| Cảnh báo khi mua vượt trần 180 ngày | Đạt ở bước xem trước; chưa có đường mua thật |
| Gửi và xem phản hồi phiếu theo thời gian thực | **Chưa đạt**: gửi và xem được, chỉ làm mới thủ công |
| `M05` thanh toán QR sang `M06` | **Chưa đạt**, chờ `SCMS-49` |

### Phát hiện còn lại, không chặn PR

- Mở thẻ của phiếu vừa bị đóng từ nơi khác (chưa bấm làm mới): thẻ hiện "Đã xong", thu lại thì dòng về "Mới" theo danh sách cũ. Đã tái hiện; không thao tác sai được, làm mới là đúng.
- Gửi phản hồi cho phiếu A rồi mở phiếu B trước khi có kết quả: chỉ đọc lại danh sách và A, không đọc lại luồng của B (đọc mã).
- Thông báo nháp bị ẩn ghi "bỏ bộ lọc" cả khi phiếu bị ẩn do chuyển trang (đọc mã).
- `getAllFacilityRoomsApi`/`getFacilityRoomDetailApi` trong `supportApi.ts` trùng chức năng với `facilityRoomsApi.ts` của `#68`.
- Nhãn người trả lời suy từ chủ phiếu (`supportApi.ts`): đúng ở M12, cần xem lại khi màn khác dùng chung mapper (`R10`).
- Các điểm khác của review (rời M12 khi đang gửi, trần 180 viết cứng, gói quá hạn kèm gói nối tiếp, ô phản hồi một dòng): xem "Giới hạn còn lại của giao diện".
- Review chỉ chạy Chromium; không chạy `dotnet test`; chưa kiểm `M06`, `M11` và mua thật.

### Đã triển khai

- **P04** (`GET /api/public/membership-plans`): tải lại mỗi lần mở trang; có trạng thái đang tải, lỗi kèm "Thử lại", rỗng. Bỏ dòng "Tiết kiệm 11%/20%" viết cứng.
- **M04** (`GET /api/memberships/me`): phân biệt `ACTIVE`, `PENDING_START`, `PENDING_PAYMENT`, `EXPIRED`, `CANCELLED`; gói chờ thanh toán không tính là đang hiệu lực hay nối tiếp; lịch sử gói thuộc đúng tài khoản; không bịa phương thức thanh toán hay lịch sử cộng bù.
- **M05** (`POST /api/memberships/preview`): chỉ cho tiếp tục khi có kết quả xem trước của đúng gói đang chọn; trần 180 ngày theo máy chủ. Phần chặn gửi đúp và xử lý `409` thuộc luồng mua, đang tắt với API thật.
- **M12** (`/api/support-tickets`): phân trang và lọc phía máy chủ, tải chi tiết theo từng phiếu; phiếu cơ sở vật chất lấy phòng từ `/api/rooms` và thiết bị từ `/api/rooms/{id}`. Theo `UC17` (05/12/2026): tiêu đề 1–150, nội dung và phản hồi 1–2.000 ký tự; lỗi báo tại từng trường; phiếu `DONE` chỉ đọc, nội dung chưa gửi vẫn xem và sao chép được; bản nháp được giữ khi lỗi; mọi lần làm mới (hai nút, "Thử lại", sau khi gửi) đọc lại cả danh sách lẫn phiếu đang mở mà không dựng lại thẻ; một trong hai bên báo đã xong là thẻ chuyển chỉ đọc; làm mới lỗi thì giữ dữ liệu cũ kèm thông báo; ô nhập không cắt nội dung dán quá dài mà báo lỗi tại trường và không gửi (đếm theo đơn vị UTF-16 như backend); lỗi không rõ kết quả thì nhắc kiểm tra trước khi gửi lại. Không có cập nhật theo thời gian thực.

### Mua gói bằng API thật đang tắt

Vì QR và trạng thái đơn chờ `SCMS-49`, M05 với API thật **chỉ xem trước, không gọi `POST /api/memberships/purchase`** (tránh tạo đơn chờ không thanh toán được). Không biến môi trường nào ghi đè được, kể cả `VITE_USE_MOCK_PAYMENTS`. Luồng giả lập đầy đủ chỉ chạy với `VITE_USE_MOCK_API=true`. Màn khác muốn tạo đơn gói (R04, `SCMS-33`) nên dùng `isMembershipPurchaseAvailable` trong `membershipApi.ts`; khi `SCMS-49` xong thì mở lại tại đó.

### Sửa sau review độc lập (04/12/2026)

- Bootstrap còn dở của tài khoản cũ không còn đọc dữ liệu bằng token của tài khoản mới; kết quả đọc gói gắn với đúng lần đăng nhập đã gửi yêu cầu.
- Số ngày còn lại tính cả ngày hết hạn, theo ngày Việt Nam (gói hết hạn hôm nay còn 1 ngày). Gói đã qua ngày hết hạn không được coi là đang hiệu lực, kể cả khi trạng thái lưu vẫn là `ACTIVE`; dòng lịch sử vẫn hiển thị trạng thái do API trả.
- Bỏ cờ thử nghiệm `VITE_ENABLE_MEMBERSHIP_PURCHASE`.
- M12 khóa form tạo phiếu trong lúc gửi để không mất phần sửa thêm.

### Trạng thái riêng theo phiên và ngày hiển thị (04/12/2026)

- Khi phiên đăng nhập đổi (đăng xuất, đăng nhập lại, đổi tài khoản), `MemberPortalProvider` xóa ngay trong lúc render lịch, đăng ký, đơn, biên nhận, thông báo lớp hủy, phiếu và lịch sử gói. Bảng giá và danh sách lớp công khai được giữ. Đã kiểm chạy thử việc bỏ phản hồi đến muộn của bootstrap (lịch, đọc gói); các thao tác khác xem mục "Chưa được kiểm".
- Mỗi lần bootstrap có số thế hệ: chỉ lần mới nhất của đúng phiên đang lưu được ghi dữ liệu, lỗi và cờ `isLoadingPortalData`, kể cả khi hai lần chạy chồng nhau trong cùng một phiên. Chưa màn nào đọc `isLoadingPortalData`/`portalDataError`. Giới hạn về lỗi HTTP: xem "Việc theo dõi tiếp".
- Ngày của gói trên M04, M05 được định dạng thẳng từ chuỗi `yyyy-mm-dd` (`formatMembershipDate`), không phụ thuộc múi giờ trình duyệt. P04 không hiển thị ngày. `utils/date.ts` dùng chung không đổi.
- M04 giữ nguyên trạng thái do API trả; dòng đã qua ngày hết hạn có thêm ghi chú "Đã quá ngày hết hạn".

### P04: khả năng thanh toán

Khi mua gói đang tắt, M04 ghi thanh toán VietQR là dự kiến và chỉ xem trước được; P04 ghi thanh toán VietQR, biên nhận PDF, thu tiền mặt và nhắc hạn là **dự kiến**, nút là "CHỌN GÓI"; mô tả gói lấy từ API giữ nguyên. M04 cũng ghi nhắc trước ngày hết hạn 7 ngày là dự kiến (backend chưa có job nhắc hạn). Chế độ mock giữ lời cũ. Chưa sửa (ngoài phạm vi): chân trang công khai và P01 còn lời tương tự.

### Giới hạn còn lại của giao diện

- Rời M12 khi đang gửi thì mất bản nháp, quay lại có thể gửi lần nữa.
- Gói `ACTIVE` quá hạn cộng gói `PENDING_START` đã tới ngày thì M04 báo chưa có gói hiệu lực (hệ quả của việc thiếu job vòng đời).
- Trần 180 ngày viết cứng ở frontend, backend đọc từ cấu hình.
- Ô phản hồi một dòng nên trình duyệt bỏ ký tự xuống dòng khi dán.

### Chưa được kiểm

Các thao tác Cổng Học viên sau có chốt bỏ kết quả khi phiên đổi (hoặc dựa vào bootstrap), mới đọc mã và kiểm tra kiểu, **chưa chạy thử**: đăng ký lớp, hủy đơn chờ, hủy đăng ký đã trả, chọn hoàn tiền hoặc chuyển lớp, tra trạng thái đơn, tải PDF biên nhận, tạo đơn gói. Cũng chưa kiểm: state riêng của M06 và M11, đổi phiên từ tab khác khi đang mở hai trang đó, đăng nhập lại cùng tài khoản ngay tại M05/M12, rời M12 khi đang gửi. Chốt đổi tài khoản khi đang tạo phiếu có ca kiểm, nhưng ca đó cũng đạt trên mã cũ nên không chứng minh riêng cho chốt.

### Việc theo dõi tiếp (hành vi có sẵn của `MemberPortalProvider`, chưa sửa)

- **Làm mới danh sách:** trong cùng một phiên, lần tải mới không trả đơn chờ hay lớp hủy nào thì danh sách cũ của hai loại này vẫn còn (phát hiện qua đọc mã).
- **Lỗi HTTP:** request lỗi trong bootstrap bị bỏ qua, không được đưa vào `portalDataError`; màn dùng dữ liệu này không phân biệt được lỗi với rỗng.

### Bị chặn hoặc chờ nhóm quyết định

| Vấn đề | Chi tiết |
|---|---|
| QR và trạng thái đơn | `SCMS-49` |
| Dữ liệu mẫu khi `VITE_USE_MOCK_PAYMENTS=true` | Mặc định ở dev: tài khoản thật vẫn thấy đơn và biên nhận **mẫu**. Thuộc người phụ trách thanh toán |
| Ngày ở màn ngoài phạm vi | M01, M02, M07 và các màn khác vẫn dùng `formatDateVn`, có thể lệch một ngày ở múi giờ âm. Cần phối hợp trước khi đổi helper dùng chung |
| M06 hiển thị VietQR | Ở chế độ API thật, M06 tạo mã qua API và hiển thị nội dung QR cùng tài khoản do cổng thanh toán trả về. |
| Đơn chờ quá hạn | Job hết hạn giải phóng chỗ giữ. Job đối soát kiểm tra đơn QR đủ điều kiện trong 48 giờ sau hạn thanh toán. |
| Gói quá hạn vẫn `ACTIVE` | Chưa có job vòng đời: `GET /api/memberships/me` và check-in vẫn báo `ACTIVE` (đã tái hiện 05/12). M04 tự loại kỳ đã qua khỏi phần đang hiệu lực |
| Phiếu cơ sở vật chất | Backend bắt buộc cả phòng và thiết bị, thiết bị phải thuộc phòng (`#69`). Phòng không có thiết bị thì không gửi được phiếu loại này |
| Phiếu hỗ trợ theo thời gian thực | Backend chỉ ghi bản ghi thông báo, không có kênh đẩy; cần chốt polling hay push (tiêu chí `SCMS-32`). Tạo phiếu hộ chờ API tra cứu Học viên |
| Dữ liệu API chưa trả | Phương thức thanh toán, lịch sử cộng bù ngày |
| Chữ khuyến mãi còn lại | Nhãn "Phổ biến nhất"/"Tiết kiệm nhất" ở mapper dùng chung với P01/P02; mô tả gói trong `seed-dev.sql` có "Tiết kiệm 10%/20%" |

### Kiểm chứng

- Đợt đầu: Playwright **19/19** trên backend thật và PostgreSQL 17 tạm (13 ca API thật, 5 ca chặn phản hồi, 1 mock).
- Sau khi sửa theo review: **15/15** ca nhắm đúng các phát hiện (11 ca API thật, 4 ca chặn hoặc giữ phản hồi) và **11/11** ca cũ liên quan; không chạy lại cả bộ. Ca thử hợp đồng mua thật (`201` rồi `409`, chặn gửi đúp) đã bỏ cùng cờ thử nghiệm, nên các nhánh đó **chưa còn được kiểm** cho đến `SCMS-49`.
- Trạng thái theo phiên và ngày hiển thị: **10/10** ca (4 ca chặn phản hồi, 1 mock, 5 ca API thật gồm ba múi giờ) và 4/4 ca hồi quy liên quan.
- Vòng đời tải và P04: **8/8** (6 ca chặn phản hồi trên bản sao frontend có gắn probe, 1 API thật, 1 mock) và 11 ca hồi quy liên quan. Năm ca tải đã trượt trên mã trước khi sửa.
- `npm run lint`, `tsc -b`, `npm run build`, `python3 tools/build.py vi`, `git diff --check`: đạt.
- **05/12/2026, trên `178555d`** với backend thật và PostgreSQL 17 tạm, Chromium: bộ `UC17` **13/13** (9 ca API thật, 4 ca chặn hoặc giữ phản hồi; trên mã M12 trước khi sửa trượt 12/13); hồi quy: tổng hợp 18/18, trạng thái theo phiên 10/10, phát hiện review 15/15, câu chữ 3/3, vòng đời tải 8/8. `npm run lint`, `tsc -b`, `npm run build`, `python3 tools/build.py vi`, `git diff --check`: đạt. Không chạy lại `dotnet test` (không đổi backend).
- **Sửa sau review 05/12:** ca nhắm đúng phát hiện **16/16** (trên mã trước khi sửa đạt 1/16, là ca đối chứng mock). Hồi quy: `UC17` 13/13, tổng hợp 18/18, phiên 10/10, phát hiện cũ 15/15, câu chữ 3/3, vòng đời tải 8/8; bộ của reviewer 12/15 và 4/4 (ba ca không đạt: một ca mong hành vi cắt âm thầm cũ, hai ca sai route trong script). `lint`, `tsc -b`, `build`, `build.py vi`, `git diff --check`: đạt.
- **Xác nhận độc lập sau khắc phục (05/12):** reviewer tự chạy `lint`, `tsc -b`, `build`, `build.py vi`, `git diff --check` (đạt), chạy lại bộ 16 ca (16/16) và 2 ca bổ sung (2/2); các bộ hồi quy khác chỉ soát bằng chứng.
- Script kiểm thử nằm ngoài repo (`reports/scms-32/`, `reports/scms-32-delta/`, `reports/scms-32-review/`, `reports/scms-32-remediation/`).

## SCMS-48: Lớp học & lịch cho Quản lý và Lễ tân (09/12/2026)

Nhánh `feat/class-scheduling-workflows`, đã merge `dev` `08c04b0` (`#98`, `#99`, `#100`) vào nhánh. **Chưa push, chưa mở PR.** Chỉ sửa frontend và tài liệu. `C01`, `C02` thuộc `SCMS-84`, không làm ở nhánh này.

- **Đã làm:** `G10` tạo lớp & xem trước lịch (`/manager/classes/new`), `G11` danh sách và chi tiết lớp (`/manager/classes`, `/manager/classes/:classId`, có lối xem đào tạo chỉ đọc theo quyền), `G12` lịch tuần theo trục giờ, theo phòng/Huấn luyện viên, có khối chặn phòng (`/manager/schedule`, quyền `schedule.view_all`), `R05` đăng ký lớp hộ trong luồng quầy có sẵn (`/reception/counter`). Nối API thật.
- **Cho SCMS-84 `C01`:** dùng lại `features/scheduling/components/WeekCalendar.tsx`, `utils/calendarEntries.ts` và `utils/sportTheme.ts` (chung bảng màu với lịch học viên), không dựng lịch thứ hai.
- **Hành vi cần biết:** `G10` tạo lớp ở trạng thái Nháp, mở đăng ký từ `G11` (`UC23`); xem trước không giữ chỗ nên được kiểm lại ngay trước khi tạo; sau lỗi mạng, form tìm lớp trùng thông tin trước khi gửi lại (không phải idempotency). Form sửa lớp/buổi đọc lại dữ liệu trước khi ghi và không ghi nếu đã đổi (không phải khóa đồng thời phía server). `R05` không coi đã tạo mã QR là đã thanh toán.
- **Phụ thuộc component dùng chung:** chưa có `Modal`, `DateField`, `TimeField` của `SCMS-75`. Form dùng panel trong trang; `ConfirmDestructiveModal` được bọc thêm focus/Escape tại `SchedulingConfirm`.
- **Sai lệch Backend:** `docs/design/SCMS-48-BACKEND-GAPS.md` (8 điểm khác đặc tả, 1 mâu thuẫn tài liệu cần chốt).
- **Dùng chung với `G13`/`G14`:** `G12` đọc chặn phòng, dời và hủy buổi qua `features/catalog/api/closureApi.ts`.
- **Kiểm chứng sau khi merge `dev`:** `oxlint`, `tsc -b && vite build`, `git diff --check` pass. `e2e/class-scheduling.spec.ts` 18/18, 0 skip, trên PostgreSQL dùng một lần (`PaymentJobs__Enabled=true node scripts/e2e-scms78.mjs --shared-only class-scheduling.spec.ts`), gồm ca chặn phòng/ngày lễ tạo ở `G13`/`G14` hiện đúng ở `G12` và bản xem trước `G10`; các ca ghi dữ liệu tự bỏ qua khi chạy `npm run test:e2e` trên stack riêng. `npm run test:e2e:all`: 172 pass, 4 fail, 2 chưa chạy (chạy riêng thì pass).
- **4 ca fail đều có sẵn trên `dev` `08c04b0`** (đã chạy `test:e2e:all` trên bản xuất sạch): `transaction-history.spec.ts` (do `identity-staff-member-email.spec.ts` đổi email `member.linh`), `coach-manager-readonly.spec.ts` ca Lễ tân `R09` (regex bắt cả nút "Thông báo" trên header), 2 ca chỉ số cơ thể trong `coach-member-profile.spec.ts` (chưa tìm nguyên nhân).
- **Lỗi chập chờn trên `dev`:** ca `G13` trong `closures-g13-g14.spec.ts` fail một lần trên bản sạch `08c04b0`. Mở form "Tạo lịch chặn phòng" trước khi danh sách phòng tải xong thì ô phòng để trống.

## SCMS-84: Lịch dạy và Lớp của tôi cho Huấn luyện viên (09/12/2026)

**Đã merge PR `#102` vào `dev` (`4b07db0`, merge commit — nhánh `feat/coach-schedule-class-detail`, nền `2a2c5f5`).** Chỉ sửa frontend và tài liệu; Backend, schema, Jira, Figma không đổi.

- **Đã làm:** `C01` lịch dạy tuần/tháng tại `/coach` (thay trang tổng quan cũ), `C02` danh sách `/coach/classes` và chi tiết `/coach/classes/:classId` (học viên, buổi học, tin đã gửi, điểm đánh giá). Menu Huấn luyện có thêm "Lịch dạy" và "Lớp của tôi". Bấm một buổi ở `C01` mở đúng lớp và buổi ở `C03` (`?classId=&sessionId=`); từ `C02` có lối sang `C04` (kế hoạch tập), `C06` (hồ sơ học viên), `C03` (điểm danh) và `C07` (gửi tin, chỉ HLV phụ trách).
- **Dùng chung, không dựng lịch thứ hai:** `C01` dùng `WeekCalendar`, `calendarEntries`, `sportTheme`. Tách `MonthCalendar` (từ lịch học viên), `CalendarNavigator`/`CalendarLegend` (từ `G12`), `ClassSessionsTable`/`ClassFactList` (từ `G11`), `CoachRatingStrip` (từ `C03`); `G11`, `G12`, lịch học viên và `C03` đã chuyển sang dùng các thành phần này.
- **Quyền riêng tư:** mục tiêu, chấn thương và cờ PAR-Q+ chỉ hiện khi server cho phép (HLV phụ trách, hoặc người dạy thay trong ngày); cột chấn thương cần `injury.view`, cột PAR-Q+ cần `health.view`. Thiếu dữ liệu ghi "Chưa được xem" hoặc "Không có cờ cảnh báo", không bao giờ ghi "bình thường". Điểm đánh giá chỉ của lớp đang xem, chỉ cho HLV phụ trách có `review.view_own`, và chỉ hiện khi server trả nhận xét ẩn danh (đã đủ ngưỡng).
- **Quyết định cần chốt sau PR `#102` (`UC34` / `schedule.view_all` — Lưu ý #1):** `UC34` cho phép HLV có quyền `schedule.view_all` xem lịch toàn trung tâm (lọc theo phòng/HLV/môn, không thấy danh sách học viên lớp khác), nhưng BE `SessionService.cs` (PR `#79`, dòng 74–77) đang ép lọc `GET /api/sessions` theo `coachId` của HLV đăng nhập. Hiện FE tạm xử lý an toàn bằng cách hiện nút "Xem lịch toàn trung tâm" (khi có `schedule.view_all`) và hiển thị thông báo *"Lịch toàn trung tâm chưa khả dụng"* thay vì hiển thị lịch thiếu. **Cần Leader chốt hướng xử lý:** **(1)** Mở `GET /api/sessions` cho HLV có quyền `schedule.view_all` xem lịch toàn trung tâm (không kèm danh sách học viên) theo `UC34`, **hoặc (2)** Giữ nguyên khóa BE của PR `#79`, cập nhật lại `UC34` và bỏ nút "Xem lịch toàn trung tâm" trên `C01`. Xem đầy đủ 5 điểm Backend còn thiếu ở `docs/design/SCMS-84-BACKEND-GAPS.md`.
- **Khác Figma có chủ đích:** bỏ "x/y buổi" của từng học viên, BMI, biểu tượng đồng ý AI, đường giờ hiện tại, nhãn "Sức khỏe bình thường", và điểm trung bình các khóa trước (hai con số cạnh nhau cho phép suy ra nhóm chưa đủ ngưỡng).
- **Kiểm chứng:** `oxlint`, `tsc -b && vite build`, `git diff --check` pass. Ảnh chụp 390/768/1280/1440px của `C01`, `C02`, `G11`, `G12`, lịch học viên, `C03`, `C04`: không tràn ngang; tương phản AA đạt ở các trang mới (trừ nút phân trang `disabled`). `npm run test:e2e:all` trên PostgreSQL dùng một lần: 189 pass, 4 fail, 2 chưa chạy. Bộ mới `coach-schedule` (7) và `coach-class-detail` (10) pass hết, `class-scheduling` (`G12`) và `member-portal-polish` (lịch tháng học viên) pass.
- **4 ca fail không phải do nhánh này:** chạy `test:e2e:all` trên bản xuất sạch của `2a2c5f5` cho đúng 4 ca fail và 2 ca chưa chạy như trên (`transaction-history`, `R09` trong `coach-manager-readonly`, hai ca chỉ số cơ thể trong `coach-member-profile`).
- **Lưu ý khi viết E2E:** các spec của nhánh này dùng dữ liệu tiền tố `E2E84` ở tháng 3/2032, vì spec dùng chung `class-scheduling` tạo lớp của coach.minh từ tháng 3/2027. Quyền HLV bật/tắt qua `PUT /api/permissions/roles/COACH`; sửa SQL không có tác dụng trong 5 phút do backend lưu cache quyền.

## SCMS-25 / SCMS-33: sửa lỗi nghiệm thu quầy và nhân sự (09/12/2026)

Nhánh `fix/staff-reception-acceptance`, nền `4b07db0` (`dev`). **Chưa push, chưa mở PR.** Chỉ sửa frontend và tài liệu; Backend, schema, SRS, Jira, Figma không đổi.

- **G04:** trang cuộn ngang ở 390/768px do ô `sr-only` của công tắc quyền định vị theo trang thay vì theo vùng cuộn của bảng. Đã đặt `relative` cho nhãn công tắc.
- **G03:** khi khóa HLV còn buổi, hộp thoại liệt kê các buổi chưa diễn ra (đọc từ `GET /api/sessions?coachId=`, dữ liệu thật) kèm liên kết sang lớp (đổi HLV, `UC31`) và lịch trung tâm (dạy thay từng buổi).
- **R04:** mỗi gói có nút "Thu tiền mặt" / "Tạo mã VietQR"; bấm mở xem trước từ `POST /api/memberships/preview` (ngày bắt đầu, ngày hết hạn, cảnh báo trần 180 ngày, chặn xác nhận khi vượt). Với tiền mặt, `CashCollectionModal` (dùng chung với R06) tạo đơn và thu tiền trong một lần xác nhận, nên luồng là: chọn học viên, bấm "Thu tiền mặt", xác nhận (3 click). Không còn bước `/reception/orders` riêng cho đơn tiền mặt. Validation số tiền và xác nhận bắt buộc vẫn giữ.
- **R02:** thêm "Đổi Email hộ" (`member.change_email`), "Sửa hồ sơ" (`member.edit`), "Khóa tài khoản" (`member.lock`) bằng `MemberProfileDialog` và `AccountActionDialog` của G02; thêm thẻ "Lớp đang học" (`activeClasses` của chi tiết học viên) và "Thống kê check-in" (tổng lượt và lần gần nhất từ `GET /api/check-ins`).
- **Mã BR:** `stripRuleCodes` (`utils/uiCopy.ts`) bỏ mã như `(BR-10)` khỏi thông báo lỗi ở quầy.
- **Test:** `identity-staff-member-email` khôi phục email `member.linh` trong `finally` (qua API Quản lý), không còn làm hỏng `transaction-history`. Thêm `staff-reception-acceptance.spec.ts`.

### Bị chặn, cần BE hoặc PO

- **BE (SCMS-25):** `409 COACH_HAS_UPCOMING_SESSIONS` vẫn chưa có `upcomingSessions[]` như API-SPEC. FE dùng tạm API lịch trung tâm; khi BE bổ sung thì chuyển sang đọc từ lỗi và bỏ lần gọi thêm.
- **BE (SCMS-33):** thông báo vượt trần 180 ngày của `POST /api/memberships/purchase` còn mã `(BR-10)` và chưa theo câu chữ UC15. FE đã bỏ mã và chặn trước bằng bước xem trước, nhưng câu gốc cần BE sửa.
- **PO (SCMS-33 / R10):** NEW → DONE trực tiếp vẫn được cả FE và BE chấp nhận, UC17 ghi "theo thứ tự". Chưa đổi gì chờ quyết định.
- **Cách đếm click:** repo và SRS không định nghĩa "dưới 3 click". Đã đếm như báo cáo nghiệm thu (không tính gõ phím và Enter; R01 được tính đạt ở 3), nên bán gói tiền mặt là 3 click. Nếu PO hiểu "dưới 3" là tối đa 2 thì cần quyết định thêm.

## SCMS-91: sửa quy trình Lễ tân và Quản lý (15/12/2026)

Nhánh `feat/scms-91-staff-workflow-polish`, nền `7026304` (PR `#122`); tám nhóm commit SCMS-91 kết thúc ở `12be8ba`. Đang trong trạng thái gộp `origin/dev` (`fbff364`, đã gồm các PR `#123`, `#124`, `#125`, `#127`) đã giải quyết xung đột và đưa vào index, **chưa tạo merge commit, chưa push**. Chỉ sửa frontend, E2E và tài liệu; Backend, schema và SRS không đổi (khớp `fbff364`). Bằng chứng kiểm thử bên dưới được tách thành **trước tích hợp** (cây nền `7026304`) và **sau tích hợp** (cây đã gộp); xem mục "Kết quả tích hợp với `fbff364`".

- **R08 (Cần xử lý):** lỗi của hộp thoại chuyển lớp và hoàn tiền hiển thị ngay trong hộp thoại (`role="alert"`), giữ nguyên giá trị đã nhập. Khóa gửi bằng `useRef` để bấm đúp không tạo hai thao tác ghi. Không tự gửi lại; kết quả không rõ (mã 0, 408, từ 500 trở lên) được báo riêng với kết quả bị từ chối (4xx) qua `classifyMutationFailure` (`frontend/src/lib/http/mutationFailure.ts`). Sau khi ghi thành công, tải lại hàng đợi chỉ đọc; nếu tải lại lỗi thì chỉ hiện cảnh báo riêng, không coi là thao tác thất bại. Mã lý do khớp backend: `LATE_NO_SEAT`, `DUPLICATE`, `MEMBER_CANCELLED` (cũ `LATE_FULL`, `DUPLICATE_PAYMENT` không bao giờ được backend ghi); sau tích hợp, trang dùng bảng nhãn `NEEDS_ACTION_REASON_LABELS` của SCMS-88 với các khóa đúng này và lời văn trung tính của SCMS-88 cho `MEMBER_CANCELLED` ("Đăng ký lớp đã được hủy và đang chờ hoàn tiền.") và `CLASS_CANCELLED`. Mã tham chiếu hoàn tiền chỉ gồm chữ và số, tối đa 50 ký tự, như backend.
  - **Kết quả chuyển lớp:** `POST /api/billing/needs-action/{id}/resolve` trả `{order, differenceOrder}`. Khi lớp đích đắt hơn số tiền đã nhận, backend tạo đơn `CLASS_DIFFERENCE` chờ thanh toán và đơn gốc VẪN là `NEEDS_REVIEW`. `resolveNeedsActionApi` chỉ coi phản hồi là hợp lệ khi khớp yêu cầu đã gửi: `order.id` đúng đơn, `order.memberId` đúng học viên của mục, khóa `differenceOrder` có mặt rõ ràng. `completed` = `differenceOrder` là `null` và đơn gốc `RESOLVED`. `awaiting-difference` = đơn chênh lệch có id dương khác đơn gốc, mã đơn, đúng học viên, `CLASS_DIFFERENCE`, `PENDING`, số tiền nguyên dương, hạn hợp lệ, và đơn gốc `NEEDS_REVIEW`. Mọi phản hồi 2xx còn lại (sai id, sai học viên, thiếu khóa, số tiền âm...) là KHÔNG RÕ KẾT QUẢ (`UnverifiedAcknowledgementError`), không phải thành công. Hoàn tiền cũng phải trả lại đúng nguồn, số tiền, mã tham chiếu và ngày đã gửi.
  - **Khi chờ đơn chênh lệch:** mục ở lại hàng đợi, hiện mã và số tiền đơn chênh lệch, và KHÓA cả ba nút (Chấp nhận, Chuyển lớp, Ghi nhận hoàn tiền) vì backend từ chối cả ba khi còn đơn chênh lệch chờ thanh toán. Dấu này được lưu trong trình duyệt nên không mất khi tải lại. "Kiểm tra lại" đọc đơn gốc rồi đơn chênh lệch: đơn gốc `RESOLVED` thì gỡ mục; đơn chênh lệch `EXPIRED` hoặc `CANCELLED` thì gỡ dấu để xử lý lại.
  - **Rào chắn thao tác chưa rõ kết quả (lưu bền):** trước khi gửi, trình duyệt ghi một bản ghi theo tài khoản nhân viên (`user.id`) và mục (`sourceType:id`) vào `localStorage` (`frontend/src/lib/http/mutationLedger.ts`, khóa `scms.staffMutationLedger.v1`, không chứa token, email hay nội dung). Bản ghi bị xóa khi có phản hồi hợp lệ hoặc khi máy chủ từ chối rõ ràng (`4xx` có mã lỗi của backend); nếu mã 0, 408, từ 500 trở lên, phản hồi không đọc được hoặc trang bị tải lại giữa chừng thì bản ghi còn lại và mục bị khóa mọi thao tác ghi, kể cả sau khi đóng hộp thoại, chuyển trang, tải lại hoặc đổi tài khoản rồi quay lại. Chỉ khóa đúng mục đó, các mục khác vẫn thao tác được. Phân loại bị từ chối nay chặt hơn: chỉ `400/401/403/404/409/422` kèm mã lỗi của backend (hoặc `fieldErrors`) mới là "bị từ chối"; trang lỗi của proxy hoặc 4xx khác coi là chưa rõ kết quả.
  - **Gỡ rào chắn chỉ bằng bằng chứng chỉ-đọc, đúng danh tính:** "Kiểm tra lại" gỡ khóa khi (a) đọc lại đơn gốc (`GET /api/orders/{id}`) thì ĐÚNG đơn của thao tác (cùng `id`, cùng `memberId`, cùng mã đơn, loại đơn bằng loại hàng đợi báo hoặc ít nhất là loại đã biết, và chuyển lớp chỉ áp cho đơn `CLASS`) VÀ `RESOLVED`; (b) với hoàn tiền, thấy đúng khoản hoàn (nguồn, số tiền, mã tham chiếu, cùng học viên) trong `GET /api/refunds`; (c) với đơn chênh lệch, đọc lại đúng đơn đã tạo (cùng `id`, mã, học viên, loại `CLASS_DIFFERENCE`, số tiền) ở trạng thái `EXPIRED`/`CANCELLED` trong khi đơn gốc đúng danh tính vẫn `NEEDS_REVIEW`. Trạng thái `RESOLVED`/`EXPIRED`/`CANCELLED` của một đơn khác, của học viên khác, sai loại hoặc phản hồi thiếu trường KHÔNG gỡ khóa (khóa được giữ kèm thông báo "không khớp"). Backend không trả khóa liên kết đơn gốc – đơn chênh lệch (`OrderDto` không có `sourceOrderId`), nên quan hệ này không kiểm chứng được và chỉ dựa vào danh tính của từng đơn. Mục còn trong hàng đợi, đơn còn `NEEDS_REVIEW`, hoặc lịch sử chưa có khoản hoàn đều KHÔNG phải bằng chứng thao tác chưa xảy ra (máy chủ có thể còn đang commit, hoặc đã tạo đơn chênh lệch mà backend không cho tra ngược), nên khóa được giữ. Mục biến mất khỏi hàng đợi cũng không được dùng làm bằng chứng. Đọc lỗi thì giữ khóa. Hoàn tiền đã xác nhận (201 hợp lệ) rồi tải lại hàng đợi lỗi: chỉ hiện cảnh báo riêng, mục đã bị gỡ, không có khóa, không gửi lại.
- **R06 (Thu tiền mặt):** ghi chú tối đa 150 ký tự (trước là 250, backend `CashPaymentRequestValidator` từ chối nhiều hơn 150), có bộ đếm ký tự.
- **R07 (Đơn hàng và Biên nhận):** nút "In biên nhận PDF" ở tab Đơn hàng chọn biên nhận ĐIỀU CHỈNH mới nhất của đúng đơn đó, nếu không có thì biên nhận gốc, và gọi `GET /api/invoices/{id}/pdf` (quyền `receipt.print`). Đơn có biên nhận bị hủy thì báo, không in. Mã đơn trên tab Biên nhận lấy thật qua `GET /api/orders/{id}`; nếu không đọc được thì hiện "Mã đơn chưa xác định", không dựng mã từ số id.
- **R10 (Phiếu hỗ trợ):** nút "Tạo phiếu hộ học viên" (cần `ticket.handle` và `member.view`) mở hộp thoại tìm học viên rồi gửi `ownerId` là id thật của học viên đã chọn (`POST /api/support-tickets`). Không cho chọn nhóm "Cơ sở vật chất". Phản hồi 201 chỉ được tin khi có `id` nguyên dương và `ownerId`, `category`, `title`, `content` đúng với yêu cầu đã gửi (backend lưu `Title.Trim()` và `Content.Trim()`, không chuẩn hóa gì thêm, và yêu cầu đã được cắt khoảng trắng nên nội dung trả về phải bằng đúng nội dung đã gửi; thiếu `content` là không kiểm chứng được); sai khác (ví dụ chủ phiếu khác) là KHÔNG RÕ KẾT QUẢ: không mở phiếu trả về như kết quả của học viên đã chọn, không đóng hộp thoại. Khi chưa rõ kết quả, việc tạo đúng phiếu đó (cùng học viên, nhóm, tiêu đề, nội dung; nội dung chỉ lưu dạng băm) bị khóa bền trong trình duyệt theo tài khoản nhân viên: vẫn khóa sau khi đóng và mở lại hộp thoại, chuyển trang, tải lại; trang Hàng đợi hiện danh sách phiếu chưa rõ kết quả kể cả khi không mở hộp thoại. Phiếu khác (đổi tiêu đề/nội dung) là thao tác khác và không bị khóa, nhưng có thể trùng phiếu trước. "Kiểm tra phiếu" chỉ đọc: lấy danh sách (`GET /api/support-tickets?memberId=`) rồi đọc chi tiết từng phiếu có cùng chủ phiếu, nhóm, tiêu đề và được tạo sau thời điểm BẮT ĐẦU lần thử (thời điểm ghi trước khi gửi, không bao giờ bị đặt lại khi lỗi; lệch đồng hồ 2 phút) vì danh sách không có nội dung; chỉ phiếu có NỘI DUNG khớp (độ dài và dấu vân tay) mới là ỨNG VIÊN, tối đa 10 phiếu được đọc chi tiết và phần còn lại được báo rõ; chi tiết hiển thị mã phiếu, thời điểm, trạng thái, tên học viên, nhóm, tiêu đề và đoạn đầu nội dung để nhân viên xác nhận. Nội dung trùng KHÔNG phải bằng chứng danh tính yêu cầu và không làm việc tạo phiếu thành idempotent (người khác hoặc một lần tạo trước vẫn có thể trùng văn bản): chỉ khi nhân viên bấm "Đây đúng là phiếu vừa tạo" khóa mới gỡ. Không thấy phiếu, hoặc đọc lỗi, đều giữ khóa. Không bao giờ tự gửi lại.
- **R03 (Đăng ký hộ):** khi email đã tồn tại (`409 EMAIL_ALREADY_REGISTERED`), nếu backend trả `memberId` và lễ tân có `member.view` thì có nút "Mở hồ sơ học viên đã có"; email của tài khoản không phải học viên chỉ được giải thích, không lộ dữ liệu.
- **G12 (Lịch):** hộp thoại dạy thay cho phép chọn lại HLV phụ trách lớp để trả buổi về (backend đặt `IsSubstitute = false`).
- **Nhãn thông báo:** `enumLabels.ts` có đủ 13 giá trị `EventType` mà backend ghi nhưng trước đó thiếu nhãn. `e2e/lib/notification-labels.test.mjs` quét `backend/src` để nhãn không tụt lại sau backend.
- **Nhật ký thao tác:** bộ lọc đối tượng có "Giao dịch thanh toán" (`PAYMENT`). **Cài đặt hệ thống:** thông báo "đã đồng bộ lên Trang chủ" chỉ hiện khi lần lưu đó thật sự gửi `center.opening_hours` và máy chủ trả lại đúng giá trị.

### Sai khác giữa Jira/SRS và backend thật (đã theo backend)

- Hóa đơn (`InvoiceDto`) không trả `orderCode`, đơn hàng không trả `invoiceId`; vì vậy R07 ghép biên nhận theo `orderId` từ `GET /api/invoices?memberId=` và đọc mã đơn qua `GET /api/orders/{id}`. Cần BE bổ sung nếu muốn bỏ các lần gọi thêm.
- Lỗi `409 EMAIL_ALREADY_REGISTERED` trả khóa `memberId` (không phải `existingMemberId`).
- `availableTargetClasses` của hàng đợi Cần xử lý backend không bao giờ trả, nên chuyển lớp vẫn nhập mã lớp đích bằng số.

### Kiểm chứng trước tích hợp (cây nền `7026304`, trước khi gộp `fbff364`)

- `npm run lint` và `npm run build` (frontend); `npm run lint`, `npm run typecheck`, `npm run test:infra` (165/165) trong `e2e/`; `git diff --check` sạch.
- Spec mới: `staff-workflow-corrections.spec.ts` (`readOnly`, mọi thao tác ghi bị chặn bằng `route.fulfill`) và `staff-workflow-corrections-live.spec.ts` (`writes`, chỉ chạy trên stack của `runner.mjs`). Sau lần sửa cuối (danh tính, nội dung phiếu, sổ dùng chung): `runner.mjs --shared-only` hai spec này, 55/55 qua (51 spec chặn ghi, 4 spec ghi thật), không bỏ qua test nào; kiểm tra đột biến: khôi phục lỗi sổ cũ (bản sao bộ nhớ ghi đè cả sổ) thì test hai tab thất bại, đã khôi phục (cùng mã băm). Phần mới kiểm tra danh tính khi đối chiếu: đơn `RESOLVED` của đơn/học viên/mã/loại khác, đơn chênh lệch `EXPIRED`/`CANCELLED` sai id/học viên/loại/số tiền/mã, khoản hoàn của học viên khác; nội dung phiếu sai, thiếu hoặc chưa cắt khoảng trắng; phản hồi lỗi sau độ trễ vẫn giữ thời điểm bắt đầu; hai tab. Phần kiểm tra trước đó: phản hồi 2xx sai id/học viên/loại/số tiền (R08, 7 trường hợp; R10, 5 trường hợp; hoàn tiền sai nguồn), commit trễ sau lần đọc âm (hoàn tiền và đơn gốc), đóng/mở lại hộp thoại, chuyển trang, tải lại, đổi tài khoản, từ chối rõ ràng rồi gửi lại bản đã sửa, thao tác thành công nhưng tải lại lỗi, không có lần gửi tự động hay trùng (đếm đúng số POST). Chưa chạy toàn bộ bộ Playwright, nên chưa chứng minh không hồi quy ở các spec cũ.

### Sổ rào chắn dùng chung giữa các tab (R08, R10)

`localStorage` là nguồn sự thật duy nhất của `mutationLedger.ts`. Mỗi lần đọc phân tích lại giá trị mới nhất; mỗi lần ghi hoặc xóa chỉ đổi MỘT mục trên giá trị mới nhất đó, không ghi đè cả sổ bằng bản sao cũ trong bộ nhớ (lỗi cũ: một tab ghi mục không liên quan làm sống lại mục đã xóa ở tab khác). Bản trong bộ nhớ chỉ còn dùng cho các mục KHÔNG ghi được vì trình duyệt chặn lưu. Sự kiện `storage` làm các tab khác tải lại trạng thái hiển thị; các thao tác kiểm tra lại đọc trực tiếp từ sổ, không từ trạng thái React cũ. Khóa mục vẫn theo tài khoản nên các tài khoản không ảnh hưởng nhau.

Giới hạn còn lại: `localStorage` không có thao tác "so sánh rồi ghi" nguyên tử, nên hai tab ghi vào đúng cùng khoảnh khắc vẫn có thể làm mất một trong hai thay đổi (người ghi sau thắng); một tab đã gửi yêu cầu không thể biết tab khác vừa gửi cùng yêu cầu trước đó vài mili giây. Sổ không có tác dụng giữa các thiết bị, trình duyệt hay hồ sơ trình duyệt khác.

### Giới hạn hợp đồng backend còn lại (R08, R10)

Rào chắn ở trình duyệt KHÔNG phải idempotency của backend và KHÔNG bảo vệ giữa các thiết bị, trình duyệt, hồ sơ trình duyệt hay tài khoản khác; xóa dữ liệu trình duyệt sẽ mất nó. Để đạt đúng-một-lần, backend cần (không sửa trong SCMS-91):

1. **Mã yêu cầu do client sinh** (`Idempotency-Key` hoặc trường `clientRequestId`, UUID) cho `POST /api/billing/needs-action/{id}/resolve`, `POST /api/refunds` và `POST /api/support-tickets`, kèm ràng buộc duy nhất `(người thực hiện, mã yêu cầu)`. Gửi lại cùng mã phải trả đúng kết quả đã lưu (cùng `id`, cùng `differenceOrder`), khác nội dung thì 409.
2. **Tra cứu kết quả theo mã yêu cầu**: ví dụ `GET /api/operations/{requestId}` trả `PENDING | COMMITTED | NOT_FOUND_FINAL` kèm id thực thể tạo ra, để mở khóa chắc chắn cả khi "chưa thấy" và khi "đã xong".
3. **Liên kết đơn gốc – đơn chênh lệch**: trả `sourceOrderId` trong `OrderDto` và `pendingDifferenceOrder` trong mục hàng đợi, để không phải suy từ việc đơn còn `NEEDS_REVIEW`.
4. **Khoản hoàn tiền có khóa tự nhiên**: ràng buộc duy nhất cho `(sourceType, sourceId)` còn hiệu lực hoặc tra cứu theo `referenceCode`, thay vì quét lịch sử.
5. **Phiếu hỗ trợ** nhận `requestId` và lưu cùng phiếu, để "ứng viên" trở thành bằng chứng.

Cho đến khi có các hợp đồng này, giới hạn đã biết: (a) một thao tác chưa rõ kết quả nhưng KHÔNG có bằng chứng chỉ-đọc (ví dụ chuyển lớp đã tạo đơn chênh lệch mà phản hồi mất, đơn vẫn `NEEDS_REVIEW`; hoặc phiếu hỗ trợ đã tạo nhưng không thể chứng minh) sẽ bị khóa KHÔNG THỜI HẠN trên trình duyệt đó; (b) không có nút "bỏ khóa" trong giao diện, vì bất kỳ nút nào cũng đưa lại nguy cơ ghi trùng tiền; (c) cách xử lý: nhân viên báo quản lý hoặc bộ phận kỹ thuật kèm mã mục, thời điểm và mã vết hiển thị trong thông báo; người có quyền đối chiếu trực tiếp trên máy chủ (đơn, khoản hoàn, phiếu). Sau khi xác minh có thể xóa dữ liệu trình duyệt của hồ sơ đó (đây là biện pháp kỹ thuật, không phải tính năng); (d) khóa phiếu hỗ trợ chỉ gắn với đúng bộ (học viên, nhóm, tiêu đề, nội dung), nên sửa nội dung để tạo phiếu mới là lựa chọn có chủ đích và có thể trùng.

### Kết quả tích hợp với `fbff364` (gộp `origin/dev`, 15/12/2026)

Gộp `fbff364` (đã gồm `#123`, `#124`, `#125`, `#127`) vào `12be8ba`. Merge commit do người vận hành tạo; trạng thái hiện tại là đã giải quyết và đã đưa vào index, chưa commit.

**Ba tệp xung đột và cách giải quyết (không lấy nguyên bản của một bên):**

- `docs/HANDOFF.md`: giữ cả mục SCMS-91 và mục SCMS-89 (hợp của hai bên); mọi mục SCMS-88/89/90 của upstream giữ nguyên, chỉ đính chính các câu đã lỗi thời (nhánh nền, "chưa commit", "PR nháp") và tách bằng chứng trước/sau tích hợp.
- `receptionBillingApi.ts`: giữ `getRefundHistoryApi` của SCMS-88 và dùng lại nó trong `findRecordedRefundApi` (không có bản cài đặt thứ hai; vẫn kiểm tra phân trang, nguồn, số tiền, mã tham chiếu và cùng học viên); giữ ánh xạ tổng kết tiền mặt của SCMS-89, `resolveNeedsActionApi`/`recordRefundApi` có kiểm tra danh tính, `readOrderForReconciliationApi`, `selectOrderReceiptApi`, `getOrderCodesByIdApi`.
- `ReceptionNeedsActionPage.tsx`: giữ `RefundHistoryPanel` và điều kiện `refund.record`, bảng `NEEDS_ACTION_REASON_LABELS` + `refundNoteFor` (khóa đúng `LATE_NO_SEAT`, `DUPLICATE`; lời văn trung tính cho `MEMBER_CANCELLED`/`CLASS_CANCELLED`), `historyRefreshKey` tăng đúng một lần sau hoàn tiền đã xác nhận (không tăng khi lỗi hoặc chưa rõ kết quả, không gửi lại); giữ `processingKey`, khóa gửi, lỗi trong hộp thoại, sổ rào chắn bền, đối chiếu chưa rõ kết quả, kiểm tra danh tính đơn gốc/đơn chênh lệch, khóa ba nút khi có đơn chênh lệch chờ, cô lập theo tài khoản.
- Một điều chỉnh bắt buộc ngoài ba tệp: `e2e/specs/staff-workflow-corrections.spec.ts` đổi câu kỳ vọng cho `MEMBER_CANCELLED` sang lời văn trung tính của SCMS-88 (spec vẫn kiểm tra không lộ mã thô).

**Các tệp tự gộp đã soát:** `receptionBilling.types.ts` (kiểu SCMS-88/89 còn đủ; `orderCode` của hóa đơn thành tùy chọn cho R07); `ReceptionOrdersReceiptsPage.tsx` (tab Biên nhận theo `canPrintReceipt` của SCMS-88 cùng với chọn biên nhận ĐIỀU CHỈNH mới nhất của SCMS-91); `CounterPage.tsx` (chuỗi gói SCMS-88 còn nguyên, thêm nút "Mở hồ sơ học viên đã có"); `SystemSettingsPage.tsx` (công tắc bool của SCMS-88 còn nguyên, thông báo giờ mở cửa chính xác); `AuditLogsPage.tsx` (giống `fbff364`: `PAYMENT` đúng một lần); `enumLabels.ts` (`REFUND_SOURCE_META` của SCMS-88 cùng 13 nhãn thông báo); `e2e/helpers/write-specs.ts` (mỗi spec cần thiết đăng ký đúng một lần, gồm hai spec SCMS-91). Tệp của SCMS-90 (hồ sơ học viên/trang công khai) không bị đổi.

**Toàn vẹn:** `git ls-files -u` và `git diff --name-only --diff-filter=U` rỗng; `git diff --cached --check` sạch; `git diff --cached MERGE_HEAD -- backend docs/requirements` rỗng (không đổi Backend, schema, SRS so với upstream).

**Kiểm chứng SAU tích hợp (cây đã gộp, ngày 15/12/2026, stack dùng một lần do runner sở hữu):**

- `frontend`: `npm run lint` sạch, `npm run build` đạt. `e2e`: `npm run lint`, `npm run typecheck` sạch; `npm run test:infra` 168/168.
- Ưu tiên A: `staff-workflow-corrections` + `staff-workflow-corrections-live` 55/55 đạt (51 + 4), không bỏ qua test nào. `refund-workflows`: 11 đạt trên tổng 12 ca; 2 ca LỖI KHÔNG do tích hợp (xem dưới); ca cuối (`without refund.record…`) chạy riêng đạt. Gồm khóa hoàn tiền khi có đơn chênh lệch (spec SCMS-91), làm mới lịch sử sau hoàn tiền (GET `/api/refunds?`), nhãn trung tính `CLASS_CANCELLED`/`MEMBER_CANCELLED`, quyền `refund.record`.
- Ưu tiên B (`reception-cash-summary`, `reception-membership-chain`, `dynamic-permissions-sync`, `audit-log-action-filters`, `opening-hours-public`, `settings-audit-labels`, `settings-bool-switch`, `settings-missing-refund-key`, `reporting-filters`, `reporting-rbac`): 65/65 đạt, không bỏ qua.
- Ưu tiên C (`integration/member-cancelled-choice`, `member-public-read-errors`, `public-catalog-class-detail`, `coach-reporting`): 39/39 đạt, không bỏ qua.
- Không có hồi quy mới do tích hợp.

**Hai lỗi có sẵn ở upstream (không sửa; không làm yếu assertion):** (1) `refund-workflows` "M07: a free class and an unpaid enrolment end as CANCELLED" tạo lớp 08:00–09:00 cho HLV 3 vào đúng thứ của hôm nay + 21 ngày; trùng lớp seed "Bóng Chuyền Sáng K01" (Thứ Ba/Năm/Bảy 07:00–10:00) nên backend trả 409 vào các ngày đó (hôm chạy là Thứ Ba); spec giống hệt `fbff364`. (2) `refund-workflows` "G15 keeps the refund history filters…" bấm nút "Áp dụng" không tồn tại trong `ReportsWorkspace` của SCMS-89 (spec SCMS-88 viết trước workspace hợp nhất); cả hai tệp giống hệt `fbff364`. Đề nghị chủ PR `#123`/`#124` sửa spec (chọn ngày/giờ không trùng seed; dùng thao tác lọc hiện có). Hai ca này và ca nối tiếp sau chúng trong chế độ `serial` cần chạy bằng `--grep` loại ca lỗi.

**Chưa chạy:** `npm test` đầy đủ và `test:all`; dotnet build/test (không đổi Backend); `test:infra:db`; ca Playwright trên cơ sở dữ liệu dùng chung. Hai ca upstream nêu trên chưa có kết quả đạt.

**Giới hạn hợp đồng backend còn lại:** như mục "Giới hạn hợp đồng backend còn lại (R08, R10)" ở trên (không có idempotency key, không có tra cứu theo mã yêu cầu, `OrderDto` thiếu `sourceOrderId`, hoàn tiền thiếu khóa tự nhiên, phiếu hỗ trợ thiếu `requestId`); rào chắn trình duyệt không thay thế được chúng.

**Khuyến nghị đăng PR:** có thể mở Draft PR sau khi người vận hành tạo merge commit. Nên ghi rõ hai lỗi spec upstream ở trên trong mô tả PR và không chuyển sang Ready cho đến khi chủ spec xử lý hoặc Leader chấp nhận; giới hạn rào chắn trình duyệt cần Leader/BE xác nhận.

## SCMS-89: Báo cáo, bộ lọc và báo cáo cho nhân viên (14/12/2026)

Nhánh `feat/scms-89-reporting-workflows`, nền `7026304` (PR `#122`). **Chưa commit, chưa push, chưa mở PR.** Chỉ sửa frontend, e2e và `docs/design/API-SPEC.md`; Backend, schema và nguồn SRS không đổi. Không phụ thuộc PR `#123` (SCMS-88, bản nháp).

- **R11 Chốt quỹ ngày:** `getReceptionCashSummaryApi` map đủ sáu trường mới (`memberName`, `memberCode`, `itemDescription`, `invoiceId`, `invoiceCode`, `paymentNote`) và `paymentId`. Giá trị null giữ trống (hiện `—` hoặc "Chưa có biên nhận"), không bịa. In PDF dùng lại `downloadReceptionInvoicePdfApi` với `invoiceId` thật; thiếu `receipt.print` thì không hiện nút (server vẫn trả 403). Có trạng thái đang tải, lỗi, tải PDF lỗi; tổng tiền giữ nguyên.
- **G15 / UC39 ánh xạ:** `sportName` và `coachName` lấy từ API (lớp, điểm danh); bỏ giá trị giả (`—` cho môn, mã thành viên `String(memberId)`, tên gói). `hasExportData` của báo cáo thành viên dùng bốn chỉ số tổng hợp (`activeMembershipCount`, v.v.) nên báo cáo chỉ có số tổng vẫn xuất được.
- **G15 bộ lọc (chỉ phía server):** lớp (ngày, môn, khóa, HLV, trạng thái), doanh thu (ngày, loại đơn, phương thức, người thu), điểm danh (ngày, môn, khóa, HLV, lớp). Một `ReportsWorkspace` dùng chung cho Quản lý, Lễ tân, HLV. Đổi môn thì khóa không còn hợp lệ bị xóa; câu trả lời cũ không ghi đè câu mới; bộ lọc giữ qua tải lại, đổi tab và lỗi; ngày theo `@/utils/date` (Asia/Ho_Chi_Minh), tối đa 366 ngày. Xuất Excel/PDF dùng đúng truy vấn đang hiện trên màn hình.
- **Báo cáo cho nhân viên:** route `/reception/reports` và `/coach/reports`, mục "Báo cáo" ở thanh bên và lối tắt ở trang chủ chỉ hiện khi có quyền. Quyền thật là `report.revenue` (Lễ tân: tab Doanh thu) và `report.class` (Lễ tân: mọi lớp; HLV: chỉ lớp của mình, do `ReportService` ép). Mặc định hai quyền này tắt cho Lễ tân và HLV, Quản lý bật trong ma trận quyền.

### Bị chặn hoặc chờ quyết định

- **Tên quyền trong Jira không có trong hệ thống:** `report.operations` và `report.training` không tồn tại (schema chỉ có `report.cash_own`, `report.revenue`, `report.class`). `UC43`, `UC44`, `UC45` trong SRS là ghi kết quả buổi, lập kế hoạch tập, nhận xét tiến độ (HLV), không phải báo cáo. Đã làm theo hợp đồng thật; cần PO/leader xác nhận ánh xạ quyền ↔ vai trò. Không mở rộng quyền Backend.
- **BE (cosmetic):** CORS chưa expose `Content-Disposition`, nên trình duyệt (Vite `:5173` → API `:5012`) không đọc được tên file của server; FE dùng tên dự phòng `kinetra-report-...`.
- **BE (trình bày):** phần đầu file xuất ghi bộ lọc bằng id (`sportId=3`), không phải tên.
- **BE:** lọc HLV của báo cáo lớp khớp HLV phụ trách (`classes.coach_id`), không tính HLV dạy thay; lọc `collectedBy` loại các khoản không có người thu (VietQR). Danh sách người thu lấy từ báo cáo doanh thu không lọc, vì `/api/staff` chỉ dành cho Quản lý.
- **Hạ tầng:** `e2e/helpers/integration/db.ts` trỏ sai thư mục fixture ở bản nền (thiếu một cấp). Sửa một dòng, đề xuất thành commit riêng.

### Kiểm chứng (14/12/2026, PostgreSQL 17 tạm do runner sở hữu)

- `frontend`: `npm run lint` sạch, `npm run build` đạt. `e2e`: `npm run typecheck`, `npm run lint` sạch; `npm run test:infra` 161/161.
- Playwright mới: `reporting-filters` 11/11, `reporting-rbac` 7/7, `reception-cash-summary` 7/7, `integration/coach-reporting` 2/2 cộng bước chuẩn bị môi trường (Coach chạy riêng, tuần tự).
- Hồi quy các spec cũ chạm sidebar, quầy và quyền (`dynamic-rbac-ui`, `ui-copy-i18n-cleanup`, `sidebar-layout`, `staff-reception-acceptance`, `reception-counter`, `manager-permissions`, `smoke`): 14 đạt, 18 lỗi, **giống hệt** bản nền `7026304` (chạy trên bản xuất sạch với cùng sửa fixture). Một số ca cũ (`dynamic-rbac-ui`) còn tìm chuỗi "MÃ LỖI 403" mà trang lỗi hiện tại không còn; không sửa trong nhánh này.
- Chưa chạy: `npm test`/`test:all` toàn bộ, dotnet build/test (không đổi Backend), ca Playwright trên cơ sở dữ liệu dùng chung.

### Xung đột dự kiến với PR `#123` (SCMS-88)

> Ghi chú sau tích hợp (15/12/2026): `#123` và `#124` đã merge vào `dev` (`fbff364`) nên đây là mô tả lịch sử của bản nháp; phần xung đột không còn là dự kiến.

Trùng 9 tệp: `e2e/helpers/integration/db.ts` (cùng ý sửa), `e2e/helpers/write-specs.ts`, `frontend/src/config/portalAccess.ts`, `receptionBillingApi.ts`, `receptionBilling.types.ts`, `manager.types.ts`, `CoachHomePage.tsx`, `ReceptionHomePage.tsx`, `ManagerReportsPage.tsx`. Cần chú ý: `ManagerReportsPage` ở nhánh này chỉ là lớp bọc mỏng, nên `RefundHistoryPanel` của `#123` phải được gắn vào tab Doanh thu trong `ReportsWorkspace` (chỉ cho Quản lý); `#123` thêm `useRouteAccess` và `alsoRequires` ở hai trang chủ, có thể thay phần kiểm quyền lối tắt báo cáo ở đây.

## 3d. SCMS-40: Danh mục Quản lý G06–G09 (04–05/12/2026)

Đã merge PR `#73` vào `dev` (`30e574a`). Chỉ sửa frontend và tài liệu.

- **Review độc lập cuối (05/12): READY FOR PR**, không còn phát hiện chặn; đã merge lên `dev` cùng PR `#72`.
- **Nghiệm thu Jira: chưa đầy đủ.** READY FOR PR chỉ nói phần mã của nhánh đủ điều kiện mở PR. Tiêu chí tạo chuỗi Môn → Phòng → Thiết bị → Khóa học từ giao diện Quản lý đã đạt; `G13`/`G14` trong mô tả task chưa làm ở FE (BE 2 bước đã sẵn sàng ở PR `#75`); nút mở lại khóa và tải tệp ảnh trên FE theo dõi ở `SCMS-72` (BE và `audit_logs` danh mục đã xong ở `#75`). Chưa nên chuyển `SCMS-40` sang `Done`.

- **Đã làm:** `G06` Môn học (`/manager/sports`), `G07` Phòng (`/manager/rooms`, gồm môn phù hợp, ảnh bằng URL, thiết bị của phòng, lịch chặn chỉ xem), `G08` Danh mục thiết bị (`/manager/equipment`), `G09` Khóa học & đề cương (`/manager/courses`), nối 100% API thật.
- **Theo hợp đồng hiện có:** không hiển thị số lớp đang mở và Huấn luyện viên theo môn (G06); không có tải tệp ảnh (UC20/UC21 ghi tải tệp, API chỉ nhận URL); không có xóa thiết bị, không có cột báo hỏng ở G08 (xử lý phiếu thuộc R10/`SCMS-33`); **không có "Mở lại" khóa học** (UC22 yêu cầu, API chưa có); sĩ số tối đa thuộc lớp.
- **Lưu ý:** `PUT /api/rooms/{id}/equipment` thay toàn bộ danh sách. Giao diện đọc lại phòng trước khi gửi và từ chối ghi nếu danh sách đã đổi; đây không phải khóa đồng thời phía server.
- **Sửa sau review độc lập (05/12), nền `178555d`:** đổi trạng thái môn/phòng đọc chi tiết mới nhất rồi chỉ thay `status`; đọc lỗi thì không gửi `PUT`; đã đúng trạng thái đích thì không ghi; ghi lỗi thì tải lại danh sách. Form sửa môn/phòng mở từ chi tiết mới nhất, đọc lại trước khi lưu và **không ghi** nếu nội dung đã đổi; trạng thái đổi ở nơi khác được giữ. `G07` bốn cột từ `1440px`, ảnh hỏng có khung thay thế ở thẻ và chi tiết.
- **Sửa sau review cuối (05/12):** form sửa `G08` (thiết bị) và `G09` (khóa học) áp cùng cơ chế: mở từ chi tiết mới nhất, đọc lại trước khi lưu, so mọi trường sửa được và **không ghi** nếu đã khác; trạng thái khóa không nằm trong `PUT` nên được giữ. Thao tác hoàn tất muộn chỉ đóng đúng biểu mẫu đã khởi tạo nó (`G06`–`G09`), không làm mất nội dung đang nhập ở biểu mẫu mở sau.
- **Dialog chi tiết phòng (05/12):** mỗi lần mở có định danh riêng; lưu thiết bị bị đóng cưỡng bức không còn chặn các lần mở sau, và tạo phòng hoàn tất muộn không thay dialog chi tiết hay biểu mẫu đang dùng.
- **Trùng key dialog phòng (05/12):** biểu mẫu và dialog chi tiết dùng key có tiền tố riêng (`form-`, `detail-`), nên tạo, sửa và “Quay lại” đóng đúng biểu mẫu kể cả sau một lần đóng cưỡng bức.
- **Nợ của component dùng chung (hoãn):** bấm Escape liên tiếp có thể đóng `ManagementDialog` khi request đang chạy; request vẫn tiếp tục, và lỗi (K1) hoặc cảnh báo xung đột (K2) của lần lưu đó không hiển thị cho người dùng.
- **Hạn chế giao diện dialog phòng còn lại (không chặn):**
  - P1: sau một lần đóng cưỡng bức bằng Escape, dialog ẩn vẫn được tính là đang giữ, nên phòng mới tạo sau đó không tự mở chi tiết (UC21 bước 4).
  - P2: chi tiết phòng mới tạo có thể mở đè lên hộp xác nhận đổi trạng thái đang hiển thị; hộp xác nhận vẫn còn nguyên.
  - Sau khi lưu thiết bị, phần thông tin phòng trong dialog không được đọc lại.
  - Đọc danh mục thiết bị bị lỗi thì cả chi tiết phòng và lịch chặn không hiển thị.
  - Thông báo lưu thiết bị thành công nằm dưới lớp nền của dialog nên bị mờ.
- **Hạn chế nhỏ khác (không chặn):** `G09` ngừng mở/xóa thất bại không tải lại danh sách; xem đề cương dùng dữ liệu của hàng danh sách; ô nhập vẫn gõ được khi đang lưu.
- **Giới hạn đồng thời còn lại:** API không có phiên bản/ETag/`If-Match`. Thay đổi do người khác lưu **giữa lần GET kiểm tra và lần PUT** vẫn bị ghi đè (người ghi sau thắng); áp dụng cho `G06`–`G09` và thiết bị của phòng. Đây là phát hiện bản cũ phía client, không phải khóa đồng thời nguyên tử; muốn chặn triệt để cần Backend kiểm tra phiên bản.
- **Phụ thuộc Backend đã gỡ (`#75`, `4d0ec26`):** `audit_logs` cho toàn bộ thao tác ghi danh mục (`UC20`–`UC22`), `POST /api/courses/{id}/reopen`, `POST /api/uploads/images` và API 2 bước `UC25`/`UC26` đã merge lên `dev` (`SCMS-70` → `Done`).
- **Kiểm chứng (05/12):** `oxlint`, `tsc -b && vite build` pass; kiểm tra khắc phục 21/21 (trước khi sửa 1/21); kiểm tra `G08`/`G09` và hoàn tất muộn 34/34 (trước khi sửa 4/34); hồi quy danh mục 37/37 bước Chromium trên API thật và PostgreSQL 17 cách ly, mock off (chạy trước khi sửa hai dòng key dialog phòng, không chạy lại sau đó). Sau khi sửa key, trên cả bản dev và bản build production: ca trùng key 5/5, tạo/sửa/“Quay lại” 3/3, dialog phòng 6/6, hai ca vòng đời dialog (D1, D2) đạt. Giới hạn: chỉ Chromium headless, Escape giả lập. Một số bước thay phản hồi (500, 404, 409, 403, mất mạng, tải chậm) nên chỉ chứng minh hành vi giao diện.

**Đã merge PR `#75` (`4d0ec26`, `SCMS-70` → `Done`) lên `dev` (06/12/2026) — mở khóa `G13`/`G14`, `UC22` mở lại khóa, `FR-4.11` & Upload ảnh:**

- **Chốt phương án 1A (`UC25`/`UC26`):** Backend đã sửa xong lỗi `BR-15` (thiếu `Course` trên `RoomClosureRepository`) và kiểm tra ngày lễ/phòng/sức chứa/12h khẩn cấp; hỗ trợ đầy đủ luồng 2 bước (lưu chặn/lễ trước với `sessionActions` rỗng, truy vấn hàng đợi `GET /api/{room,holiday}-closures/{id}/affected-sessions`, sửa `PUT /api/{room,holiday}-closures/{id}`, dời 1 buổi xuống cuối khóa `POST /api/holiday-closures/{id}/sessions/{sessionId}/push-to-end`, đổi phòng/đổi giờ/hủy buổi tái dùng `UC30`) và ghi `audit_logs`. **`G13`/`G14` đã được mở khóa cho FE triển khai.**
- **Chốt phương án 2A (`FR-4.11`):** Quản lý chỉ xem (không sửa) kế hoạch tập, nhận xét tiến độ và tin nhắn HLV; giữ nguyên quyền xem và ghi đè điểm danh/kết quả sau giờ chốt (`FR-4.1`/`FR-4.6`).
- **Chốt phương án 3A (`UC22`):** Đã bổ sung `POST /api/courses/{id}/reopen` + `audit_logs` toàn bộ CRUD danh mục/lớp/đăng ký hộ.
- **Chốt phương án 4A (Upload ảnh):** Đã bổ sung `POST /api/uploads/images` (kiểm tra magic bytes JPG/PNG/WEBP, giới hạn 5 MB, phân quyền theo `category`, phục vụ tĩnh tại `/uploads/...`) dùng chung cho `M02`, `C08`, `G06`, `G07`.

---

## 3e. SCMS-78: Cổng HLV `C03`–`C09` và kế hoạch tập (07/12/2026)

Nhánh `fix/coach-training-workflow` (PR `#85` vào `dev`, đang chờ merge), nối API Backend `v1.3` thật. **SCMS-78 chưa hoàn tất:** còn các mục ở "Chưa làm / bị chặn" (đặc biệt `AC2`: nội dung kế hoạch vẫn là văn bản thuần). Sau review độc lập, các lỗi FE đã sửa gồm: `C05` ghi đè khoảng hiệu lực, `C06` bản nháp nhận xét chuyển sang học viên khác, cổng E2E có thể bỏ qua im lặng, nhãn hạn chốt 23:59 cứng, ngày theo múi giờ trình duyệt, điểm đánh giá dưới ngưỡng, lời hứa gửi email.

### Đã triển khai
- **`C04`:** xóa mềm có hộp xác nhận (chỉ Coach, lớp chưa `FINISHED`/`CANCELLED`; Manager chỉ đọc); tab Tất cả/Cả lớp/Cá nhân kèm số đếm (API không phân trang), hai khu vực, lọc học viên (đặt lại khi đổi lớp); giữ `effectiveTo` khi sửa; mục tiêu và chấn thương của học viên khi tạo kế hoạch cá nhân (từ danh sách lớp); bộ đếm ký tự `150`/`10.000`; tải lỗi có thử lại; chống phản hồi cũ khi đổi lớp nhanh hoặc sau tạo/sửa/xóa. Đã bỏ ô "Ghi chú thay đổi" vì backend không lưu.
- **`C03`/`R09`:** giữ `null` là "Chưa điểm danh"; "Tất cả có mặt" chỉ điền các dòng chưa đánh dấu; xác nhận khi lưu thiếu; chỉ gửi kết quả cho `PRESENT`/`LATE`; lưu kết quả không còn tải lại điểm danh (không mất lựa chọn chưa lưu); không còn giờ chốt cố định: văn bản lấy từ `isEditable`/trạng thái khóa; ghi chú đã nhập cho học viên có mặt nhưng chưa chấm điểm **không bị mất** khi lưu kết quả của người khác (giữ nguyên bản nháp, hiện cảnh báo "Chưa lưu: …", không tự bịa điểm vì backend bắt buộc mức 1–5); điểm đánh giá xem mục `C08` bên dưới. Vòng 3 (NEW-8): dữ liệu đã tải gắn với định danh buổi (`loadedSessionId`); khi đổi buổi, hàng điểm danh/kết quả, cờ sửa được và lý do ghi đè bị xóa ngay trong cùng lượt cập nhật và mọi phản hồi cũ bị bỏ; dữ liệu của buổi mới chỉ được áp dụng nguyên khối (điểm danh + kết quả) khi tải xong; nút Lưu bị khóa **và** từng hàm lưu tự từ chối nếu dữ liệu không thuộc buổi đang chọn; ngữ cảnh lưu (mã buổi, hàng, cờ) lấy từ cùng một bộ dữ liệu lúc bấm; phản hồi lưu muộn không chạm giao diện buổi khác; tải lỗi thì không còn gì sửa được và có nút Thử lại. R09 dùng cùng trang nên cùng cách xử lý. Gửi tin/BTVN (`C07`) chỉ dành cho Coach (Manager và Lễ tân vẫn giữ quyền điểm danh/kết quả hợp lệ của mình); hạn nộp BTVN hiển thị `dd/mm/yyyy`.
- **`C05`:** áp dụng vào kế hoạch có sẵn đọc lại kế hoạch từ máy chủ và gửi nguyên khoảng hiệu lực đã lưu; chỉ kế hoạch mới dùng ngày mặc định; đã áp dụng thì khóa nút (không áp dụng lại từ UI) và hiện `appliedPlanId`/`appliedAt`; lỗi tải đầu có thử lại; lọc/phân trang lịch sử phía máy chủ. Vòng 2: phản hồi áp dụng đến muộn chỉ cập nhật gợi ý/lớp/kế hoạch đã gửi (không hiện banner "đã áp dụng" trên gợi ý khác; trong lúc một gợi ý đang lưu, gợi ý khác bị khóa nút kèm thông báo); ngay trước khi gửi, đọc lại kế hoạch đích và so `versionNo`/`effectiveDate`/`effectiveTo` với lúc chọn — nếu đã bị nơi khác đổi thì **không gửi**, giữ bản nháp, hiện khoảng hiệu lực mới và yêu cầu xác nhận lại; lịch sử phân biệt "kế hoạch đã bị xóa" (danh sách tải xong và không còn kế hoạch, kể cả khi đó là kế hoạch cuối của lớp) với "chưa kiểm tra được" (tải lỗi, có nút thử lại và không làm mất lịch sử/hạn mức). Vòng 3 (NEW-7): lịch sử là một bộ dữ liệu duy nhất (bản ghi + tổng + con trỏ trang); làm mới (sau áp dụng/polling/gửi yêu cầu) thay bằng trang 1 và đặt lại con trỏ về 1, "Tải thêm" luôn hỏi `con trỏ + 1`; phản hồi cũ (trang hoặc làm mới) không được nối vào danh sách/bộ lọc khác (token theo từng lần đọc); không trùng bản ghi; "Tải thêm" lỗi giữ nguyên các trang đã tải và không tăng con trỏ. `FR-4.11`: chỉ Coach thấy form yêu cầu AI và phần "đưa vào kế hoạch" (các hàm xử lý cũng tự từ chối vai trò khác); Manager chỉ xem lịch sử và chi tiết.
- **`C06`:** đủ 14 chỉ số; nháp nhận xét/số đo theo từng (lớp, học viên); phản hồi muộn không chạm học viên khác; lỗi tải có thử lại; 9 câu PAR-Q+; Sửa/Xóa nhận xét chỉ tác giả trong 24 giờ. `FR-4.11`: Manager chỉ xem — ẩn Gửi tin (`C07`), form nhận xét, form số đo và nút sửa/xóa số đo.
- **`C07`:** xác nhận hai bước, giới hạn `150`/`2.000`, hạn không ở quá khứ theo ngày Việt Nam; **không còn gửi email** (ô bị khóa, luôn `sendEmail=false`) vì backend chưa gửi email.
- **`C08`:** thẻ nền đặc. Điểm trung bình (`C03` và `C08`, `features/training/utils/coachRating.ts`) chỉ hiện khi backend **trả `anonymousComments`** — tín hiệu duy nhất cho thấy đã đủ ngưỡng cấu hình `training.coach_rating_min_reviews` (HLV không đọc được cấu hình; ngưỡng có thể là 5 chứ không phải 3). Ngược lại hiện trạng thái "chưa có xác nhận đủ lượt đánh giá", **không** hiện điểm, số lượt hay ngưỡng giả định. Tác động: HLV đủ ngưỡng nhưng người đánh giá không viết nhận xét sẽ chưa thấy điểm. Cần backend thêm cờ (ví dụ `ratingVisible`/`minReviews`) vào `GET /api/coaches/me/reviews/summary`; FE không ngăn được việc gọi API trực tiếp lấy điểm dưới ngưỡng.
- **`C09`:** nút "Báo hỏng thiết bị" trên sidebar HLV theo `ticket.facility`; giới hạn `150`/`2.000`.
- **Ngày giờ:** `src/utils/date.ts` khóa múi giờ `Asia/Ho_Chi_Minh` (`todayIso`, `formatDateVn`, `formatDateTimeVn` `dd/mm/yyyy HH:mm` không giây, `formatTimeVn`, `addDaysIso`, hằng `VIETNAM_TIME_ZONE`); bỏ các bản sao cục bộ trong `C03`/`C04`/`C05`/`C06` (giờ nhận xét `C06` cũng dùng bản chung). **Khi merge PR `#84`:** `date.ts` của `#84` cũng export `VIETNAM_TIME_ZONE`, `formatTimeVn`, `formatDateVn` nhận giá trị rỗng (`—`) và `todayIso()` không tham số; bản ở nhánh này tương thích lời gọi đó (thêm tham số tùy chọn `now`), nên khi xung đột giữ **một** bản (khuyến nghị bản `#84` + giữ `formatDateTimeVn` giờ-phút và quy tắc "chuỗi `YYYY-MM-DD` không bị lệch múi giờ"). Các nơi khác còn tự định dạng giờ (`AuditLogsPage`, `ManagerReviewsPage`, `NotificationsPage`, `ReceptionOrdersReceiptsPage`, `MemberProfileDialog`, `RoomDetailDialog`, `ManagerReportsPage`…) thuộc module khác, chưa sửa.
- **Responsive/chạm:** `CoachPortalLayout`, ô chọn lớp/buổi `C03`, chân modal `C07` không tràn ở 390/768/1280/1440; nút Sửa/Xóa, điểm danh và chip gợi ý cao tối thiểu 36px.

### Chưa làm / bị chặn
- **`TrainingPlanContent`** (`AC2`, `C04` & `M08`): PR `#83` chưa merge, parser của `#83` làm sai văn bản (ví dụ "ván 4x25m"), chưa có thu gọn/mở rộng, và vị trí khác yêu cầu Jira. Khi `#83` được merge cần phối hợp với My để dùng `TrainingPlanContent` ở `C04`/`M08` và kiểm tra lại các ví dụ định dạng trên.
- Bộ chung `SCMS-75` chưa có (`DataTable`, `Modal`, `DateField`, `TimeField`, nút `danger`, token `bg-card`/`bg-table`): bảng, ô ngày (`mm/dd/yyyy` gốc của trình duyệt) và hộp thoại vẫn là bản hiện có; `ManagementDialog` dùng `showModal()`.
- Tab Điểm danh/Kết quả của `C06` và màn "Phiếu báo hỏng của tôi": Figma không có. Form/biểu đồ dùng chung với `M13`: chờ `#83`.
- **Backend (ngoài phạm vi FE):** email `C07` chưa gửi và `message.email` chưa ép quyền; áp dụng gợi ý AI không chặn trùng/song song và `appliedPlanId` bị ghi đè; Manager vẫn tạo được số đo; backend thay toàn bộ nội dung kế hoạch khi áp dụng AI (SRS `UC49` nói chèn); API trả điểm TB dù dưới ngưỡng; hạn chốt cấu hình `training.attendance_cutoff_time` không có API đọc cho HLV (SRS ghi cố định 23:59).
- **Mâu thuẫn cần leader chốt:** `changeNote` (SRS/DB không có, API-SPEC và Figma có); `effectiveTo` bắt buộc (bảng dữ liệu `UC44`) hay tùy chọn (backend); áp dụng lại cùng một gợi ý AI; thẻ mờ xanh của Figma `C08` và ô nhập Figma so với chuẩn UI; ô Tiêu đề `C09` có trong `UC17` nhưng không có trong Figma.
- Mã màn hình/`UC`/`FR` còn hiện trên giao diện và nhãn thô (`MALE`, `TRAINING_PLANS`): thuộc `#84`.

### Kiến trúc E2E hiện hành — 13/12/2026

- E2E là một npm project độc lập tại gốc repository: `e2e/` (có `package.json`/`package-lock.json` riêng; cài bằng `cd e2e && npm ci`). `frontend/` chỉ giữ dependency của ứng dụng.
- Runner: `e2e/runner.mjs`.
- Playwright config: `e2e/playwright.config.ts`; Vite config dùng cho harness/runner: `e2e/vite.config.mjs`.
- Database test: PostgreSQL 17, schema v1.5, disposable database.
- Các npm script chính thức:
  - `npm test` (trong `e2e/`)
  - `npm run test:all`
  - `npm run test:integration`
  - `npm run test:infra`
  - `npm run test:infra:db`
  - `npm run typecheck`
- Runner sử dụng dynamic fixture IDs và fail-fast time-boundary guard.
- Hướng dẫn hiện hành: [E2E README](../e2e/README.md).
- Full E2E sau migration chưa được kiểm chứng.

### Lịch sử — Chạy E2E của SCMS-78

> Nội dung bên dưới được giữ để lưu vết lịch sử.
> Đường dẫn, lệnh, schema và kết quả kiểm thử cũ
> không đại diện cho kiến trúc E2E hiện hành.

- `npm run test:e2e` chỉ chạy các spec dùng chung (`smoke`, `sidebar-layout`, …) trên stack cục bộ như trước và **không bao giờ** tạo/xóa/đổi dữ liệu. Chọn riêng `smoke.spec.ts` hay `sidebar-layout.spec.ts` không kích hoạt bước chuẩn bị của SCMS-78.
- `npm run test:e2e:scms78` chạy các spec trong `frontend/e2e/scms78/`. Script `frontend/scripts/e2e-scms78.mjs` **tự dựng và sở hữu** một container PostgreSQL 17 dùng một lần, nạp schema `v1.3` + `seed-dev.sql` vào một DB mới kèm bảng đánh dấu sở hữu, tự khởi động backend thử (chỉ nối DB đó) và Vite, rồi mới chạy Playwright với `SCMS78_E2E=1`. Trước khi sửa bất kỳ dòng nào, preflight chứng minh backend đang dùng đúng DB của lần chạy (user thăm dò ghi vào DB sở hữu phải đăng nhập được qua backend), mọi câu SQL fixture đều có chốt từ chối nếu DB không có dấu sở hữu mới (< 6 giờ). DB có sẵn (kể cả tên `scms_dev`) không bao giờ bị sửa; chỉ dọn tài nguyên do chính lần chạy tạo. Nối tiếp bắt buộc (`workers: 1`); `--workers>1`/`--fully-parallel` bị từ chối rõ ràng. Fixture dựng lại xác định (kế hoạch lớp 1, buổi học 1–3 đầu ngày hôm nay theo giờ Việt Nam, giờ chốt 23:59, quota AI, Manager) nên chạy lại liên tiếp vẫn đạt; không có hạn chế theo giờ trong ngày (runner chỉ chờ sang ngày sau khi còn dưới 12 phút trước giờ chốt).
- Phân loại spec theo thư mục thật của `playwright.config.ts` (không theo regex trên đường dẫn tuyệt đối) nên tên thư mục checkout như `scms-coach-fix` không ảnh hưởng. Chi tiết, cờ `--with-shared`/`--shared-only` và đối chứng âm: `frontend/e2e/README.md`. Vòng 3: `npm run test:e2e:all` = `--with-shared` (cả hai bộ trên **một** stack runner sở hữu, nên cần cổng 5012/5173 trống và không dùng được cùng stack của người vận hành; không thay đổi `test:e2e`); runner trả mã khác 0 nếu có test bị skip/flaky dù Playwright thoát 0; SIGINT/SIGTERM gửi thẳng vào runner dọn cả Playwright, worker và Chromium con (chỉ cây hậu duệ của runner); README phân biệt ba lớp kiểm tra an toàn (runner / guard SQL do TS thêm / file `.sql` đứng riêng, không bao giờ chạy tay) và nêu điều kiện Manager đổi mật khẩu của bộ dùng chung. **Quyết định cần leader duyệt:** đổi ý nghĩa của `npm run test:e2e` (không còn gồm bộ SCMS-78) và câu "Mandatory Playwright E2E verification" trong `frontend/AGENTS.md` chưa được sửa; đề xuất ghi thêm `npm run test:e2e:scms78` cho thay đổi thuộc Coach/đào tạo.
- Giới hạn đồng thời của backend (không sửa được ở FE): không có `version`/`If-Match` cho kế hoạch tập nên giữa lúc FE đọc lại kế hoạch và lúc gửi áp dụng vẫn có khoảng hở nhỏ; FE chỉ làm hẹp khoảng đó, không phải bảo vệ nguyên tử phía máy chủ.

## 4. Cấu trúc thư mục và cách sinh tài liệu

```
docs/
├── HANDOFF.md                       ← file này (trạng thái & quy ước dùng chung cho cả nhóm)
├── TECH-STACK.md                    ← hướng dẫn công nghệ cho cả nhóm
├── decisions/<agent>/               ← [GIT-IGNORED] log thảo luận/ghi chú cục bộ trên từng máy
├── design/
│   ├── API-SPEC.md                  ← đặc tả 164 REST API endpoint cho 50 use case và 55 màn hình
│   ├── DESIGN.md                    ← quyết định kiến trúc & quy ước DB đã chốt
│   └── diagrams/                    ← biểu đồ C4, ERD xuất PNG, biểu đồ hoạt động/trạng thái
├── requirements/
│   ├── SRS-SCMS-VI.md               ← SRS bản ghép (SINH TỰ ĐỘNG, không sửa tay)
│   ├── SRS-SCMS-VI.docx             ← SRS dạng Word (SINH TỰ ĐỘNG)
│   ├── screens.md                   ← danh sách 55 màn hình theo vai trò
│   └── src-vi/                      ← NGUỒN SRS, sửa ở đây
│       ├── 00-front.md … 04-phu-luc.md
│       └── uc/
│           ├── UC01.yaml … UC50.yaml
│           └── _NOTES-A.md          ← giả định thiết kế → tự đưa vào Phụ lục E
├── db/
│   ├── CHANGELOG.md                 ← lịch sử thay đổi các phiên bản DB kèm lý do
│   ├── migrations/                  ← script SQL nâng cấp DB không mất dữ liệu (VD: `001_v1.1_to_v1.2_email_auth.sql`)
│   ├── seed-dev.sql                 ← dữ liệu mẫu cho môi trường dev
│   ├── v1.0-2026-11-30/             ← bản sao lưu gốc (43 bảng, không chỉnh sửa)
│   ├── v1.1-2026-12-02/             ← bản sao lưu trước khi bỏ SMS (42 bảng, không chỉnh sửa)
│   ├── v1.2-2026-12-02/             ← bản sao lưu Email auth (42 bảng, không chỉnh sửa)
│   └── v1.3-2026-12-06/             ← BẢN HIỆN HÀNH (42 bảng, 7 module, xóa mềm plan/equipment + AI applied)
│       ├── scms.dbml                ← ERD GỐC, sửa ở đây
│       ├── schema.sql               ← SQL đầy đủ PostgreSQL 17 (nạp trực tiếp cho máy mới)
│       ├── modules/0-overview.dbml, 1-identity … 7-support_system.dbml   (SINH TỰ ĐỘNG)
│       └── README.md                ← hướng dẫn dbdiagram + từ điển dữ liệu (SINH TỰ ĐỘNG)
└── tools/
    ├── build.py                     ← ghép SRS, đánh số, kiểm tra mọi mã FR/BR/NFR/UC
    ├── uc_render.py                 ← sinh bảng HTML đặc tả UC từ YAML (khuôn đã chốt)
    ├── build_docx.js                ← Markdown đã ghép → Word (A4, Times New Roman 13)
    ├── split_dbml.js                ← tách ERD theo module (mặc định lấy thư mục v* mới nhất)
    ├── gen_db_readme.js             ← sinh db/<version>/README.md
    └── package.json                 ← docx, mammoth, @dbml/core (cài bằng: cd docs/tools && npm install)
```

### Lệnh thường dùng

```bash
cd docs
python3 tools/build.py vi                                        # ghép SRS, phải báo "Không có lỗi tham chiếu"
node tools/build_docx.js vi                                      # xuất Word (nếu cần bỏ folder rỗng: zip -d requirements/SRS-SCMS-VI.docx '*/')
node tools/split_dbml.js && node tools/gen_db_readme.js          # sau khi sửa db/<latest>/scms.dbml
```

### Lưu ý kỹ thuật

- **YAML của UC:** chuỗi có dấu hai chấm, dấu phẩy trong mảng `[...]`, bắt đầu bằng `%` hay toàn số thì đặt trong ngoặc kép. Ô rỗng trong mảng dữ liệu ghi `""`. Mỗi dòng `data` đúng 5 cột. Trường `from` của nhánh phải trỏ tới bước có thật (dùng để sắp thứ tự và kiểm tra, không hiển thị).
- **Tham chiếu mục:** dùng `{{REF:id}}` với id đặt ở đề mục `{#id}`. Hình, bảng: `{{HINH:…}}`, `{{BANG:…}}`. Không viết số mục, số bảng bằng tay.
- **Mã yêu cầu ổn định:** đã đánh số lại một lần khi bỏ hàng chờ (UC29–UC50 → UC28–UC49, FR-2.14–2.26 → FR-2.12–2.24). UC50 hiện tại là "Ghi nhận chỉ số cơ thể" (thêm sau).
- **File Word:** khi mở `SRS-SCMS-VI.docx` bằng Microsoft Word sẽ hiện hỏi cập nhật trường; chọn Yes để mục lục tự cập nhật số trang.

## 5. Quyết định nghiệp vụ chính

Chi tiết đầy đủ trong SRS. Tóm tắt:

- **Một trung tâm.** Không có: nhiều chi nhánh, PT 1-1, Flow 6, ví, hóa đơn điện tử, **hàng chờ** (đã bỏ), lộ trình và trình độ từng người, tự lấy ngày lễ, xóa dữ liệu theo yêu cầu, quản lý tài sản đầy đủ, đặt lớp theo từng buổi, tập thử.
- **Tài khoản:** Email là định danh duy nhất (không phân biệt hoa thường), OTP qua Email (bỏ SMS); SĐT là thông tin liên hệ tùy chọn. Có tác nhân Khách (chưa đăng nhập). Lễ tân đăng ký hộ bằng Email, khách tự kích hoạt. Đăng nhập sai 5 lần thì tạm khóa 15 phút. Quản lý tạo nhân sự, không ai tự khóa mình. Không khóa được Huấn luyện viên còn buổi chưa dạy.
- **Phân quyền:** quyền chi tiết theo vai trò, **35 quyền**. Quản lý có toàn quyền và bị khóa. Quyền của Học viên cố định. Quản lý bật tắt quyền cho Huấn luyện viên và Lễ tân. Có quyền lõi luôn bật, quyền phụ thuộc, khôi phục mặc định.
- **Gói thành viên:** theo thời hạn, mua nối tiếp, tổng thời hạn còn lại khi mua ≤ 180 ngày. Có cộng bù ngày (được vượt trần). Lượt vào chỉ ghi nhận, không chặn.
- **Khóa học → Lớp → Buổi:** Quản lý soạn khóa (đề cương, số buổi chuẩn, sĩ số tối thiểu, giá gợi ý). Lớp mở từ khóa, sinh buổi đủ số buổi chuẩn, bỏ ngày nghỉ. Chống trùng phòng và trùng Huấn luyện viên ở cơ sở dữ liệu. Sĩ số không vượt sức chứa, phòng phải phù hợp môn. Có dạy thay, đổi Huấn luyện viên, cảnh báo thiếu sĩ số. **Quản lý tự chọn phòng** khi tạo lớp và khi đổi phòng; hệ thống chỉ lọc phòng hợp lệ và kiểm tra xung đột, không tự xếp hay gợi ý phòng.
- **Đăng ký lớp:** theo cả khóa. Lớp đầy thì hiện "Đã đầy", không có hàng chờ. Cùng môn chỉ một lớp mỗi lúc, không trùng giờ. Học viên hủy được trước buổi đầu, không hoàn tiền.
- **Thanh toán:** VietQR qua webhook và tiền mặt. Đơn hạn 15 phút, không làm mới. Khoản tiền bất thường (FR-3.6): tiền về trễ thì tự hoàn tất nếu còn chỗ; lớp hết chỗ, đơn đã hủy hoặc lệch tiền thì chuyển "Cần xử lý"; trả trùng thì đánh dấu. Nhân viên xử lý bằng chấp nhận, chuyển lớp hoặc hoàn tiền ngoài hệ thống. Gọi là **biên nhận thanh toán**, không phải hóa đơn.
- **Không hoàn tiền** khi lỗi do khách. Chỉ hoàn khi trung tâm hủy lớp hoặc khi đơn ở trạng thái Cần xử lý.
- **Đào tạo:** điểm danh và kết quả chốt lúc 23:59 ngày học. Kế hoạch tập có phiên bản. Nhận xét tự do. Huấn luyện viên gửi thông báo, bài tập về nhà. Học viên đánh giá lớp và Huấn luyện viên sau khi kết thúc. Quản lý xem được mọi hoạt động đào tạo.
- **Sức khỏe:** chỉ số cơ thể theo ngày (4 nhóm, 15 chỉ số, đều không bắt buộc) và khai báo sức khỏe 9 câu dựa trên PAR-Q+. Chỉ Học viên, Huấn luyện viên phụ trách, Quản lý xem; Lễ tân không xem. AI chỉ dùng chỉ số cơ thể, không dùng khai báo và sinh hiệu.
- **AI:** tích hợp **Gemini API (`gemini-3.5-flash-lite`, `thinking_level: "minimal"`) + File Search** ràng buộc trên 10 giáo trình PDF chính thống (8 môn + khung an toàn HHS, lọc metadata theo môn), tự fallback về `MockAiClient` khi chưa có API key. Huấn luyện viên duyệt rồi mới lưu. Dữ liệu ẩn danh (`store: false`), cần Học viên đồng ý. 20 lượt mỗi Huấn luyện viên mỗi ngày.
- **Phòng và thiết bị:** phòng có ảnh, môn phù hợp, trạng thái. Thiết bị theo phòng (tổng, đang hỏng), báo hỏng qua phiếu hỗ trợ.

## 6. Kiến trúc và tech stack BE (chi tiết ở `docs/design/DESIGN.md`)

- 3-layer `Api → Business → Data` + project `Domain`. Mẫu Controller → Service → Repository: repository riêng theo nghiệp vụ (không dùng `IRepository<T>` chung), repository không gọi `SaveChanges`, service gọi `IUnitOfWork.SaveChangesAsync()` đúng một lần cuối mỗi nghiệp vụ. `AppDbContext` chính là Unit of Work. Code dùng chung để trong thư mục `Common`. Business chia thư mục theo 10 nghiệp vụ.
- ASP.NET Core 10, EF Core + Npgsql (**DB-First**: viết `schema.sql` → chạy lên PostgreSQL 17 → `dotnet ef dbcontext scaffold`), PostgreSQL 17, Hangfire (storage PostgreSQL, kiêm hàng đợi retry Email nên đã bỏ bảng `notification_deliveries`), JWT + refresh token, FluentValidation, Serilog, Swagger, ClosedXML, QuestPDF, xUnit, Docker Compose. Không Redis.
- Tích hợp ngoài qua interface: `IEmailSender`, `IAiClient`, đều có bản giả lập (không dùng SMS).
- UC35 giới hạn mỗi tài khoản Học viên tự thanh toán ở 3 mã VietQR mới trong 15 phút gần nhất. Hủy đơn vẫn tính lượt. Khi vượt hạn mức, màn VietQR hiển thị thời gian chờ do API trả về. Bộ đếm dùng dữ liệu đơn hàng PostgreSQL từ lúc triển khai.
- `GET /api/transactions` trả lịch sử giao dịch VietQR, tiền mặt và trạng thái mã chưa thanh toán. Manager xem toàn bộ, Member xem lịch sử của mình. Chi tiết trường dữ liệu và phân trang nằm trong mục Thanh toán của `docs/design/API-SPEC.md`.
- Quầy Lễ tân tại `/reception/counter` hỗ trợ tạo, tra cứu học viên và mở đơn gói hoặc lớp bằng VietQR; chọn mã đơn ở R07 để xem lại. Lễ tân có quyền tương ứng được tiếp nhận đơn khi giao ca.
- Menu **Lịch sử giao dịch** ở hai cổng mở `/manager/transactions` và `/member/transactions`. Hai màn dùng chung API và phân trang theo phiên đăng nhập.
- Phân quyền động dự kiến bằng `[RequirePermission("payment.cash")]` + `IAuthorizationPolicyProvider` tùy biến, bảng `role_permissions` đọc từ DB và cache (hiện đã gắn sẵn `[Authorize]` + `[Authorize(Roles = ...)]` trên toàn bộ Controller).
- Quy ước DB `v1.3-2026-12-06`: ID phân tầng (`smallint` cho `roles`/`permissions`, `int` cho 35 bảng nghiệp vụ, `bigint` cho 5 bảng log/tần suất cao); văn bản tự do lưu `text` + validate độ dài bằng FluentValidation; enum lưu `varchar(30)` quản lý ở C# (không native enum); xóa mềm `deleted_at`; `days_of_week` theo ISO 8601 (`1=T2..7=CN`); RowVersion bằng `xmin` cho `classes`, `orders`, `payments`, `system_settings`, `enrollments`, `memberships`, `support_tickets`, `rooms`; `btree_gist` trên `sessions` (`WHERE status IN ('SCHEDULED', 'COMPLETED')`) và `holiday_closures`; unique `LOWER(TRIM(name))` kèm `WHERE deleted_at IS NULL`; partial unique trên `enrollments`, `orders`, `invoices`; `payments.provider_txn_id` unique; trigger chặn sửa/xóa `invoices` và `audit_logs`.
- Nhà cung cấp: VietQR (ưu tiên payOS: hủy được QR, có API tra cứu); Email (Gmail SMTP App Password hoặc Resend/Brevo free tier; mặc định dev dùng Pickup mode); LLM (Gemini API `gemini-3.5-flash-lite` + File Search, có `MockAiClient` dự phòng).

## 6b. Repo, Git và công cụ (đã dựng)

- **Nhánh:** làm trên nhánh `<type>/<mô-tả>` tách từ `dev`, PR vào `dev` bằng **Create a merge commit** (giữ nguyên commit gốc của từng thành viên). Phát hành: PR `dev` → `main` bằng **Create a merge commit**, rồi admin chạy `git fetch && git push origin origin/main:dev` để hai nhánh bằng nhau. Nhánh mặc định là `dev`, tự xóa nhánh sau khi merge.
- **Ruleset GitHub:** `protect-main` (PR bắt buộc, chỉ merge commit, cấm force-push và xóa), `protect-dev` (PR bắt buộc, admin được bỏ qua), `protect-dev-history` (cấm force-push và xóa, không ai bỏ qua).
- **lefthook** (`lefthook.yml`, `scripts/hooks/`): kiểm tra commit message, tên nhánh, `tools/build.py vi` và file sinh, `dotnet format`, oxlint + `tsc -b` cho frontend.
- **Quy tắc cho agent:** `AGENTS.md` ở gốc (bảng định tuyến đọc, checklist trước khi push, quy tắc báo leader khi thiếu spec, log cục bộ `docs/decisions/<agent>/`), `backend/AGENTS.md`, `frontend/AGENTS.md`; mỗi `CLAUDE.md` chỉ chứa `@AGENTS.md`.
- **Khác:** `.gitattributes` ép LF, `.github/pull_request_template.md`, `compose.yaml` (PostgreSQL 17, `/health/ready` kiểm tra DB), `appsettings.Local.json` riêng từng máy (git-ignored).

## SCMS-90: Sửa luồng Học viên và trang công khai (14/12/2026)

Nhánh `feat/scms-90-member-public-workflows`, cơ sở `7026304` (PR `#122`). **Chưa commit, chưa push, chưa mở PR.** Chỉ sửa frontend và `e2e/`; không đổi backend, schema, SRS. Độc lập với PR nháp `#123` (SCMS-88) và `#124` (SCMS-89): không merge, không cherry-pick.

- **`M10` Chọn phương án lớp bị hủy:** khóa cả hai lựa chọn khi đang gửi (không gửi lặp, không đổi sang lựa chọn kia, mở lại sau lỗi); nếu đã được máy chủ nhận mà làm mới dữ liệu lỗi thì không gửi lại, chỉ hiện cảnh báo và nút "Thử lại" (chỉ đọc). Số tiền, tên lớp, môn lấy từ API (`paidAmountVnd`, `className`, `sportName`); thiếu số tiền thì không cho chọn. Hạn chọn lấy từ `deadline` của API (cấu hình `class.cancel_choice_deadline_days`, mặc định 7), không tự tính. Câu BR-6 dùng "Quá hạn chọn mà chưa chọn, Quản lý sẽ quyết định phương án xử lý" và **không ghi cứng "7 ngày"** vì số ngày cấu hình được. Lý do hủy, hạn chọn và lỗi gửi nay hiện cố định trong trang (trước đây chỉ là toast tự tắt). Kết quả của một lần đăng nhập không hiện cho tài khoản khác.
- **Hành vi trùng lặp của backend:** gửi lần hai cho cùng đăng ký trả `400` (`BUSINESS_RULE_VIOLATION`, "không còn chờ chọn") vì trạng thái đã rời `AWAITING_CHOICE`; đây là khóa theo trạng thái, không phải khóa idempotency.
- **`P03` Chi tiết lớp:** lớp không tồn tại hiện 404 thật kèm nút về danh sách; không lấy lớp khác làm thay. Phân biệt đang tải, 404, lỗi máy chủ, lỗi mạng; hai loại lỗi sau có "Thử lại".
- **`P02` Danh mục lớp:** lọc môn, khóa, cấp độ, ngày khai giảng và phân trang do máy chủ làm; đổi bộ lọc về trang 1, bỏ kết quả của truy vấn cũ, `totalCount` lấy từ máy chủ, có trạng thái lỗi/rỗng/thử lại.
- **Thiếu hợp đồng API (cần Leader/BE quyết định, chưa tự bịa):** `GET /api/public/classes` chưa có tham số tìm theo tên (`q`) và lọc tình trạng chỗ (`availability`). Theo quyết định đã chọn, FE bỏ ô tìm kiếm/lọc trạng thái không được hỗ trợ thay vì lọc giả trên một trang. Chưa có endpoint công khai liệt kê khóa học nên danh sách khóa lấy từ các lớp đã tải. DTO việc cần làm của lớp hủy chưa trả khóa học.
- **Lỗi và bản địa hóa:** `MemberPortalProvider`, `CoachesPage`, `CoachDetailPage`, `QrPaymentPage`, `MyClassDetailPage`, `MySchedulePage` không còn bắt lỗi rồi trả rỗng; có trạng thái lỗi tiếng Việt và "Thử lại" chỉ đọc lại (không lặp thao tác ghi). "VỀ TRANG CHỦ MEMBER" thành "Về trang chủ"; "Coach {tên}" thành "HLV {tên}". Nút "Lớp của tôi" ở lịch học mở `ROUTES.MEMBER.MY_CLASS_DETAIL` đúng mã lớp (đã kiểm qua giao diện). `MemberHomePage` còn một chỗ "Coach {tên}" ngoài phạm vi.
- **Hạ tầng test (đề xuất commit riêng):** `e2e/helpers/integration/db.ts` trỏ `FIXTURE_DIR` sai thư mục; sửa thành `'..', '..', 'fixtures'`. PR `#124` có đúng dòng này.
- **Test mới (`e2e/specs/integration/`):** `member-cancelled-choice.spec.ts`, `public-catalog-class-detail.spec.ts`, `member-public-read-errors.spec.ts`, dữ liệu ở `helpers/integration/member-public-data.ts` (chỉ ghi vào DB dùng một lần của runner).
- **Khắc phục an toàn sau rà soát độc lập (14/12/2026):**
  - **`M10` kết quả không xác định (bản cuối, 14/12/2026):** Chỉ một từ chối nghiệp vụ có mã lỗi hợp đồng của backend mới được coi là đã xác nhận (`400` `BUSINESS_RULE_VIOLATION`/`VALIDATION_ERROR`/`BAD_REQUEST`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`); `409 CONCURRENCY_CONFLICT`, `4xx` không có mã backend (proxy, thân không phải JSON), `401`, `408`, `429`, mọi `5xx`, mất kết nối và timeout đều là **kết quả không xác định**. HTTP 200 chỉ được coi là thành công khi thân phản hồi khớp `EnrollmentResultDto`: hoàn tiền phải có `enrollmentId` đúng thông báo và `status = AWAITING_REFUND`; chuyển lớp miễn phí phải `ENROLLED`, đúng `classId` đích, có `transferredToEnrollmentId`, không có đơn; chuyển lớp trả phí phải `PENDING_PAYMENT` với `orderId`, `orderCode`, `amount` > 0 bằng `priceDiff`, `expiresAt` hợp lệ. Thân rỗng, bị cắt, thiếu trường hoặc sai trạng thái chuyển vào luồng không xác định, không bịa mã đơn, trạng thái hay kết quả thanh toán. Trạng thái chưa giải quyết được **lưu bền vững** trong `localStorage` (`scms.m10.choiceLedger.v1`), theo tài khoản (`user.id`, không theo phiên đăng nhập) và mã thông báo, chỉ gồm trạng thái, loại lựa chọn, tên lớp đích và thời điểm; không lưu token, email hay số tiền. Mục được ghi **trước khi** gửi POST, nên tải lại trang giữa chừng vẫn khóa cả hai lựa chọn. Không bao giờ tự gửi lại.
  - **Xác thực dữ liệu đối chiếu:** thân dashboard chỉ được tin khi có đủ `todoItems` và `pendingOrders` là mảng và từng phần tử đúng hình dạng; mảng rỗng hợp lệ khác với thiếu trường. Thân `{}` hoặc thiếu trường là lỗi đọc: không đóng thông báo, không tuyên bố "không còn chờ chọn", giữ khóa. Việc nạp dữ liệu chung của cổng Học viên cũng dùng cùng phép kiểm.
  - **Khi nào mới mở khóa:** (1) thông báo biến mất khỏi dashboard đầy đủ thì đóng; (2) chuyển lớp trả phí có đúng một đơn chênh lệch cho lớp đích cùng tên được ghi nhận là "đã thấy đơn", đơn này được tiếp tục thanh toán, và chỉ khi một lần đọc đầy đủ sau đó không còn đơn mà thông báo vẫn chờ chọn thì mục được xóa. Việc không thấy đơn mới **không** mở khóa. Nếu thông báo vẫn chờ chọn và không có đơn tương ứng, hệ thống giữ trạng thái chưa giải quyết và nói rõ không có thông tin nào cho biết yêu cầu đã được xử lý hay chưa.
  - **Hạn chế khóa theo cả học viên (thiếu `sourceEnrollmentId`):** `MemberPendingOrderDto` và `OrderDto` không trả `sourceEnrollmentId`, nên mọi đơn chênh lệch đang chờ khóa lựa chọn của mọi thông báo của học viên đó. Việc ghép đơn với lựa chọn chỉ dựa vào tên lớp đích (`TargetName`), không phải khóa chính; hai lớp trùng tên có thể ghép nhầm. **Hợp đồng backend cần có:** `sourceEnrollmentId` trong hai DTO, và một mã thao tác (`Idempotency-Key`/request id) kèm cách truy vấn kết quả (ví dụ `GET .../cancelled-class-choice/{requestId}` hoặc trạng thái thao tác cuối trong DTO thông báo). Khi chưa có, một yêu cầu bị mất và thông báo vẫn chờ chọn thì khóa không thể tự mở.
  - **Lưu trữ phía trình duyệt không giải quyết race backend:** khóa bền vững chỉ bảo vệ cùng trình duyệt và cùng tài khoản. Hai tab dùng chung `localStorage` thấy cùng khóa sau khi ghi, nhưng vẫn có khoảng trống giữa hai lần bấm sát nhau; hai thiết bị hoặc hai trình duyệt không chia sẻ gì. Blocker HIGH của backend (hai lựa chọn đồng thời cùng trả 200) vẫn mở.
  - **Đơn chênh lệch đang chờ:** dashboard trả `pendingOrders`; đơn có loại chứa `DIFF` (`CLASS_DIFFERENCE`) khóa mọi lựa chọn của thông báo, hiện "Bạn đang có đơn chênh lệch chuyển lớp chờ thanh toán" với "Tiếp tục thanh toán" mở lại đúng `orderId` có sẵn (không tạo đơn mới, không suy ra đã thanh toán). **Chặn hợp đồng:** `MemberPendingOrderDto` (`OrderId, OrderCode, OrderType, Amount, ExpiresAt, TargetName`) và `OrderDto` không có `sourceEnrollmentId` dù `Order.SourceEnrollmentId` có trong DB, nên không gán chắc đơn nào thuộc thông báo nào. Xử lý thận trọng: bất kỳ đơn chênh lệch đang chờ nào cũng khóa mọi thông báo chờ chọn của học viên đó. Đề xuất BE thêm `sourceEnrollmentId` vào hai DTO.
  - **BLOCKER BE mức CAO, chưa sửa, FE không giải quyết được:** `POST /api/enrollments/{id}/cancelled-class-choice` nhận đồng thời `REFUND` và `TRANSFER` (lớp trả phí cao hơn) cho cùng một đăng ký đều trả `200` (tái hiện trong rà soát độc lập trên stack riêng, nền `7026304`; tôi chưa tự tái hiện). Kết quả lưu: một đơn `CLASS_DIFFERENCE` chờ thanh toán **và** đăng ký nguồn ở `AWAITING_REFUND` (nghĩa vụ hoàn tiền). Nguyên nhân: `EnrollmentService.cs` nạp đăng ký nguồn và đơn chờ trước khi lấy advisory lock của học viên; nhánh chuyển lớp trả phí không sửa dòng đăng ký nguồn nên không có xung đột phiên bản. Đề xuất (không sửa BE ở nhánh này): nạp và kiểm tra lại đăng ký nguồn trong khóa hoặc giao dịch `SERIALIZABLE`; chuyển trạng thái nguyên tử (`UPDATE ... WHERE status='AWAITING_CHOICE'` kiểm tra số dòng ảnh hưởng, hoặc token phiên bản dòng); chỉ mục duy nhất một phần cho đơn `CLASS_DIFFERENCE` đang chờ theo `source_enrollment_id`; thêm `Idempotency-Key` hoặc request id cho POST. Khóa FE (một lần gửi mỗi thông báo, khóa nút, đọc lại) không chống được hai tab hoặc hai thiết bị. Hiệu ứng phụ audit chưa được xác minh nên không ghi.
  - **Hình ảnh `qa-ui-gaps.spec.ts:129`: phân loại là kiểm tra nhạy về thời điểm, không phải hồi quy của SCMS-90.** Ca test chụp `img.complete`/`naturalWidth` ngay khi 3 thẻ HLV xuất hiện, không chờ ảnh tải xong (dòng 161 và 186). Đối chiếu độc lập của Codex trên cùng một phiên bản: nhánh này đạt 1/3 (lỗi 3 và 9 ảnh), baseline `7026304` cũng đạt 1/3 (lỗi 1 ảnh ở dòng 161 và một lần ở dòng 186). Probe sẵn sàng của Codex và của tôi thấy mọi ảnh tải được. Nhánh không đổi `LandingPage.tsx`, `coachAvatar.ts`, tài nguyên ảnh. Không sửa mã ảnh sản phẩm, không nới lỏng assertion. Việc cần làm (PR riêng): giữ `broken === 0` nhưng dùng khẳng định có thử lại chờ ảnh tải xong.
  - **P02 và BR-6 (giữ nguyên):** chỉ FE, bỏ ô tìm kiếm và lọc tình trạng. **Việc Jira mở, chưa đạt nghiệm thu:** `GET /api/public/classes` cần `q` và `availability`; chưa có endpoint công khai liệt kê khóa học nên bộ lọc khóa lấy từ các lớp đã tải. Câu BR-6 dùng hạn từ API, thời lượng cấu hình được, không ghi "hoàn 100% tự động".
  - **Kiểm chứng lượt cuối:** `frontend` lint + build sạch; `e2e` lint, typecheck sạch, `test:infra` 161/161. Stack riêng của runner (ngân sách 10 phút theo biến `SCMS_E2E_RUN_BUDGET_MINUTES` có tài liệu, chạy khi còn trong cửa sổ): `member-cancelled-choice.spec.ts` 23/23 đạt (22 ca `M10` + preflight) ở lần chạy 9; lần chạy 8 đạt 18/23 và lộ một lỗi thật (bảng "chưa xác định" che biểu mẫu khi yêu cầu còn đang gửi), đã sửa. Bao gồm: tải lại giữa chừng, mất phản hồi sau khi máy chủ đã ghi nhận, HTTP 200 sai/thiếu/cắt cụt, dashboard thiếu trường, đối chiếu hợp lệ, đổi tài khoản/đăng nhập lại, tiếp tục đơn chênh lệch không gửi POST thứ hai. **CHƯA CHẠY:** `member-public-read-errors`, `public-catalog-class-detail`, `qa-ui-gaps` và các bộ shared trong lượt này (không đổi mã liên quan).
  - **Các mục còn mở từ rà soát (không bị đóng âm thầm; chưa sửa, ngoài phạm vi lượt này).** Đánh giá: không mục nào là lỗi nghiêm trọng do SCMS-90 gây ra làm sai tiền hoặc trạng thái đăng ký; đây là đánh giá đọc mã/rà soát, chưa chạy lại từng mục. Có sẵn từ trước SCMS-90: P03 cắt còn 6 buổi (bộ chuyển đổi công khai), M07 hủy tự phục vụ bỏ qua `AWAITING_REFUND` (chồng với `#123`/SCMS-88), QR chỉ thử lại bằng GET, lỗi siêu dữ liệu lớp của tôi bị đổi thành `null`. Do SCMS-90 để lại và chỉ gây sai lệch hiển thị hoặc thiếu thử lại: M10 đọc lớp đích thất bại (chọn hoàn tiền vẫn dùng được, chuyển lớp bị vô hiệu), thông báo làm mới sau chuyển lớp miễn phí gộp lỗi 5 lần đọc, mốc quá hạn lấy lúc mở trang (máy chủ vẫn từ chối `4xx` có mã hợp đồng nên là từ chối đã xác nhận), giá trị lọc khóa của P02 chưa khám phá được, toast thành công dùng số tự tính và 15 phút cố định thay cho giá trị máy chủ. Nên xử lý trong lượt riêng trước khi mở PR.
- **Xung đột dự kiến khi gộp với `#123`/`#124`:** `MemberPortalProvider.tsx`, `memberPortalContext.ts`, `MySchedulePage.tsx`, `MyClassDetailPage.tsx` (khối `SIGN_IN_CHANGED` giống nhau; `scheduleStatus` của `#123` tương ứng `portalReadStatus.schedule` ở đây). Chi tiết trong nhật ký quyết định cục bộ.

## 7. Việc tiếp theo (gợi ý thứ tự)

1. **DB-First `v1.2-2026-12-02` (Đã xong):** đã hoàn thiện `docs/db/v1.2-2026-12-02/schema.sql`, nạp sạch PostgreSQL 17, scaffold 41 entity chia 7 module + `AppDbContext.cs` + `GlobalExceptionMiddleware`.
2. **Backend (.NET 10):** phần của Bảo (#38–#42, #51, #52, #54, #64, #65, #69, #70 và **#75** `4d0ec26`: `UC25`/`UC26` 2 bước, `UC22` mở lại khóa, `FR-4.11` Quản lý chỉ xem kế hoạch/nhận xét/tin nhắn HLV, `POST /api/uploads/images`, `audit_logs` danh mục/lớp/đăng ký hộ + `seed-dev.sql` mật khẩu demo `Kinetra@2026`), Auth Email OTP của Đạt (#37) và khóa JWT/Role trên toàn bộ Controller (#44) đã hoàn thiện (**276/276 tests pass** trên PostgreSQL 17). PR #71 đã sửa xử lý đơn chênh lệch, đang chờ duyệt. Phần BE còn lại thuộc mảng Đạt: Quản lý Member/Staff & phân quyền động 35 quyền (`UC08`–`UC13`), Nhật ký & Cấu hình (`UC40`–`UC41`), nối các chỗ `// TODO:` (`[RequirePermission]`, `IPaymentGateway`, `IEmailSender`) và các tác vụ định kỳ Hangfire. Viết code đơn giản cho người mới học C# (xem `backend/AGENTS.md`).
3. **Frontend (React + TypeScript):**
   - **Đã xong trên `dev`:** nền tảng `SCMS-13` & `SCMS-14` (`InternalPortalLayout`, `portalAccess.ts`, `X02` — #57), Auth (`A01`–`A05`), Website công khai (`P01`–`P06`, đã củng cố `P04` — #43, #55, #72), Cổng Học viên (`M01`–`M13`, đã củng cố `M02`/`M03` & PAR-Q+ chuẩn `FR-1.24` — #53, #63; củng cố `M04`/`M05` & `M12` chuẩn `UC17` — #72) & `X01` Thông báo (#53), Cổng HLV (`C03`, `C04` full, `C05` AI, `C06`, `C07`, `C08` hồ sơ HLV, `C09` modal báo hỏng — #45, #59, #62, #68), Lễ tân (`R06`–`R09`, `R10` chỉ đọc, `R11` — #58, #59, #68), và Quản lý (`G01`, `G02`–`G05`, `G06`–`G09`, `G15`–`G18` — #46, #50, #59, #68, #73).
   - **C08 (`#62`) còn lại:** BE đã có `POST /api/uploads/images` (`#75`, FE tích hợp ở `SCMS-72`); còn thiếu thực thi quyền động `coach_profile.edit_own` (`SCMS-18`) và điểm đánh giá trung bình + số lượt trong DTO hồ sơ.
   - **SCMS-27, R03:** Tạo tài khoản Chưa kích hoạt và gửi hướng dẫn UC02 qua email. Nhân viên có thể bán gói hoặc ghi danh ngay tại quầy.
   - **SCMS-33 (tiếp theo sau `#68`, `#72`):** R01 chờ tìm thành viên (`SCMS-21/29`); R02 chờ chi tiết, sửa, khóa/mở khóa (`SCMS-21`) và OTP đổi Email tại quầy (`SCMS-20`); R04 chờ chọn thành viên, VietQR, đọc đơn và xác nhận thu tiền mặt (`SCMS-49/51/52`). Phần `UC17` đã xong ở BE (`#69`) và `M12` (`#72`), còn đồng bộ `C09`/`R10` (tiêu đề nhập tay `1–150`, nội dung/phản hồi `1–2.000`, nút mở `C09` ở sidebar Cổng HLV theo `ticket.facility`, luồng 1 chiều `NEW → IN_PROGRESS → DONE` khóa phiếu `DONE`); tạo phiếu hộ & quyền động trên `R10` chờ `SCMS-18`/`SCMS-21`.
   - **Các màn & task FE còn lại (theo dõi trên Jira, tạm hoãn giao diện sáng):**
     - Quầy lễ tân: `R05` đã làm trên nhánh `SCMS-48`, chờ PR.
     - Cổng HLV: `C01`, `C02` (`SCMS-84`, đã merge `#102` vào `dev` — cần chốt hướng `UC34` / `schedule.view_all` xem lịch toàn trung tâm: mở `GET /api/sessions` ở BE hay sửa `UC34` bỏ nút, xem `docs/design/SCMS-84-BACKEND-GAPS.md`).
     - `SCMS-90` (`M10`, `P02`, `P03`): cần Leader/BE chốt có thêm `q` và `availability` cho `GET /api/public/classes` hay bỏ hẳn yêu cầu tìm kiếm/lọc trạng thái, sửa race `cancelled-class-choice` ở BE và thêm `sourceEnrollmentId` vào DTO đơn chờ; sau đó gộp với `#123`/`#124` theo ghi chú xung đột ở mục SCMS-90.
     - Cổng Quản lý: `G10`–`G12` đã làm trên nhánh `SCMS-48` (chờ PR); `G13`–`G14` đã merge ở `#98`.
     - Các task FE củng cố & tích hợp mới tạo (06/12/2026):
       - **`SCMS-71`:** sửa lỗi tích hợp trên `dev` (route `M10` hủy lớp, điểm mở `M09`, ẩn CTA Staff trang công khai, tràn Sidebar & Chuông `X01` trong `InternalPortalLayout`).
       - **`SCMS-72`:** tích hợp upload ảnh thật `POST /api/uploads/images` (`M02`, `C08`, `G06`, `G07`), thêm nút "Mở lại" khóa học trên `G09` (`POST /api/courses/{id}/reopen`), dọn adapter phòng trùng lặp & bổ sung `React.lazy()`.
       - **`SCMS-73`:** áp đủ 35 quyền RBAC động trên menu/route/nút hành động (gồm ẩn `C05` theo `ai.recommend`), ẩn nút ghi Flow 4 cho Manager (`FR-4.11`), và chuyển `403 → X02` ở cổng Học viên.
       - **`SCMS-54` / `SCMS-74`** — Duyệt nhánh `feat/audit-manager-api` để đưa API và hai màn hình đã tích hợp vào `dev`.
     - Hoàn thiện kết nối BE mảng Đạt: `G02`–`G03` (`SCMS-21`), `G04` (`SCMS-18`). Bản sửa sau PR #71 đã mở lại mua gói ở `M05` khi dùng API thanh toán thật. PR #71 đã tích hợp API cho `M06`, `M11`, `R06`–`R08`, `R11`, `G01` và `G15`.
   - **`SCMS-24` còn lại (mục 3b):** nối M03 khi `SCMS-20` xong; phối hợp router/auth cho thông báo sau đổi Email và chuyển hướng bổ sung người liên hệ khẩn cấp; tích hợp upload ảnh đại diện ở `SCMS-72`.
4. **Tài liệu & Báo cáo:** vẽ bổ sung 14 biểu đồ còn trống trong SRS, duyệt dần Phụ lục E khi hoàn thiện từng UC, và xuất bản SRS tiếng Anh nếu cần (`tools/build.py en`).

---

## 9. Chốt nghiệp vụ & Hardening BE/SRS — 14/12/2026

Các quyết định đã được Leader chốt và triển khai trên nhánh `feat/be-refund-policy-and-hardening` (không đổi DB schema `v1.5`, không đụng `frontend/` — phần UI tách thành checklist bàn giao riêng cho My/Hải):

- **D04 (`UC34`):** HLV luôn chỉ xem lịch dạy của chính mình (bỏ quyền xem lịch toàn trung tâm của HLV để tránh lộ thông tin lớp/học viên khác); `schedule.view_all` chỉ áp dụng cho Lễ tân/Quản lý.
- **D05 (`UC50`):** Quản lý chỉ đọc chỉ số cơ thể (khóa `POST`/`PUT`/`DELETE` đối với Manager); ai tạo bản ghi người đó sửa trong cửa sổ 24 giờ.
- **D06 (`UC49`):** Áp dụng gợi ý AI tạo kế hoạch mới hoặc cập nhật kế hoạch đích thành phiên bản mới có lưu lịch sử (`UC44`).
- **D07 (`UC17`):** Cho phép chuyển phiếu hỗ trợ `NEW → DONE` trực tiếp khi đã có ≥ 1 phản hồi.
- **D16 (`UC46`):** Gỡ tùy chọn gửi email ở tin nhắn/BTVN lớp học (`C07`), chỉ giữ thông báo trong ứng dụng.
- **D13 (`NFR-23`):** Đồng bộ SRS sang `.NET 10` + PostgreSQL 17 + React 19.
- **Hoàn tiền khi hủy lớp trước khai giảng (`BR-5`, `UC28`):** Thêm cấu hình `policy.member_cancel_refund_hours` (mặc định `24` giờ). Đăng ký đã thanh toán hủy trước mốc giờ này (tự hủy hoặc nhân sự hủy hộ) chuyển `AWAITING_REFUND` để hoàn 100% thủ công qua Cần xử lý; hủy sát giờ hơn hoặc lớp 0đ chuyển `CANCELLED` (0% hoàn). Bổ sung API **`GET /api/refunds`** (`fromDate`, `toDate`, `sourceType`, `page`, `pageSize`) để truy vết lịch sử hoàn tiền.
- **Sửa lỗi BE & hạ tầng test:** `CenterRecurringJobsHostedService` chạy async + retry tránh crash khi Postgres warmup; kiểm tra scheme `AvatarUrl` (`/uploads/` hoặc `https://`, ≤ 500 ký tự) trên `PUT /api/members/{id}`; bổ sung đầy đủ trường cho `R11` (`CashSummaryItemDto`), `G15` (`SportName`, `CoachName`, biên 366 ngày, `DeletedAt == null`), `G01` (`CountNeedsReviewAsync` gồm cả đơn trùng & chờ hoàn, `membership.expiry_reminder_days`); `PaymentService` đọc `payment.order_expiry_minutes`; `GET /api/coaches/me/profile` mở chỉ đọc cho HLV; sửa `ReportFileRenderer` không vẽ bar chart cột ID & tên file báo cáo theo giờ VN; sửa race `CREATE EXTENSION` (`D19`) bằng `pg_advisory_lock` trong `AuthPostgresFixture` (**378/378 tests PASS song song**).

## 9b. SCMS-88: Chính sách hoàn tiền và lịch sử hoàn tiền (14/12/2026)

Phần UI của mục 9, nhánh `feat/scms-88-refund-workflows` (chỉ `frontend/`, `e2e/`, `docs/`; không đổi backend, schema hay SRS).

- **`M07` / `M08`:** hộp thoại hủy nêu điều kiện hoàn tiền theo thời hạn trung tâm cấu hình ("mặc định 24 giờ", không cố định số giờ vì học viên không có API đọc cấu hình). Kết quả lấy từ `EnrollmentResultDto.status`: `AWAITING_REFUND` hiện "Chờ hoàn tiền", `CANCELLED` hiện "Đã hủy" kèm "không phát sinh hoàn tiền". Sau khi hủy, lịch được tải lại. Không cho hủy đăng ký đã khai giảng.
- **`R08` / `G15`:** thành phần dùng chung `features/payments/components/RefundHistoryPanel.tsx` đọc `GET /api/refunds?fromDate&toDate&sourceType&page&pageSize`. Hàng đợi chờ hoàn tiền (`needs-action`) và lịch sử đã ghi nhận là hai danh sách riêng. Lịch sử tải lại sau khi ghi nhận hoàn tiền ở `R08`.
- **`G16` / `G17`:** `utils/systemSettingLabels.ts` là nguồn nhãn duy nhất cho khóa cấu hình.
- **E2E:** chạy bằng `cd e2e && npm run test:integration -- --shared-only refund-workflows.spec.ts settings-audit-labels.spec.ts` (ngăn xếp tạm do runner sở hữu). Bốn ca của `audit-settings-prep.spec.ts` và `member-portal-polish.spec.ts` (`G16` JSON mock, `M07` chú giải, `M11`/`M12`, `M13`) đã lỗi sẵn ở `3e02c97`, không thuộc SCMS-88.
- **Remediation sau review (14/12/2026):** đã sửa lỗi M07 khi POST hủy thành công nhưng tải lại lịch lỗi, `G15` giữ bộ lọc/trang lịch sử khi báo cáo tải lại, `M08` suy ra "Chưa khai giảng" từ dữ liệu hiện hành, `G17` báo thiếu cấu hình `policy.member_cancel_refund_hours` thay vì giả lập. Sửa `FIXTURE_DIR` kèm `e2e/lib/fixture-dir.test.mjs`.
- **Phạm vi bổ sung từ rà soát SRS v0.8 (14/12/2026):** `P01` giờ mở cửa thật (`GET /api/public/opening-hours`), `R01` cộng bù theo gói cuối chuỗi (lý do 5–500 ký tự), `G17` công tắc cho cấu hình kiểu bool, `G16` lọc theo mã audit AI, quyền động ở trang chủ Lễ tân/HLV.

---

## 10. Chốt nghiệp vụ & Hardening BE/SRS — 15/12/2026

Các quyết định nghiệp vụ đã được Leader chốt và triển khai trên `dev` (`#127`, `#128` — chỉ BE + SRS, không đụng `frontend/`):

- **Thanh toán đơn giữ chỗ khi lớp vừa khai giảng (`I01`, `FR-2.16`):** Đơn `PENDING` còn hạn của suất `PENDING_PAYMENT` đã giữ trước khai giảng vẫn được thanh toán (tiền mặt & VietQR) sau khi lớp chuyển `ONGOING`; vẫn giữ chỉ lớp `OPEN` mới được mở lại suất `EXPIRED` hoặc đăng ký mới.
- **Nhất quán xử lý webhook quá hạn (`J01`, `UC35`):** Đánh giá hết hạn trực tiếp theo `order.ExpiresAt <= incoming.ReceivedAt` thay vì phụ thuộc job nền đã kịp quét `EXPIRED` hay chưa; đồng thời khóa tuần tự chuỗi gói (`P01`: `membership:member:{id}`) và khóa lớp → học viên (`P02`: `enrollment:class:{id}` → `enrollment:member:{id}`) khi ghi nhận tiền mặt/webhook.
- **Chọn phương án lớp hủy (`P03`, `P04`, `UC33`):** Xóa tracking & nạp lại trạng thái sau khi giữ khóa ở `ChooseCancelledClassOptionAsync` để chặn chọn 2 phương án đồng thời; khi tiền muộn của đơn chuyển lớp B hoàn tất, tự động hủy đơn chênh lệch `PENDING` khác (lớp C) và nhả ghế C trong cùng transaction; chặn cấp QR cho đơn chênh lệch nếu đăng ký gốc không còn chờ chuyển.
- **Chặn hủy buổi hoạt động cuối cùng & đồng bộ lịch (`I03`, `K01`, `L01–L05`, `M01–M03`, `N01`, `N02`):** Áp thống nhất trên cả 3 luồng `UC30`, `UC25` (Chặn phòng), `UC26` (Ngày nghỉ lễ):
  - Khóa `class-sessions:{classId}` + xóa EF tracking trước khi nạp lại để chặn hủy đồng thời/tuần tự buổi hoạt động cuối cùng của lớp (bắt buộc dùng `UC32` Hủy cả lớp); dời buổi cuối vẫn được bình thường.
  - Mọi thao tác dời buổi (gồm cả `push-to-end` trong `UC26`) kiểm tra giờ mở cửa trung tâm (`FR-2.9`); `UC26` dời sang ngày khác bắt buộc giữ nguyên thời lượng buổi gốc; đẩy cuối khóa dùng khung giờ lặp mặc định của lớp.
  - Tự động tính lại `Class.StartDate` / `EndDate` theo các buổi chưa hủy còn lại sau mọi thao tác hủy/dời/đẩy cuối khóa.
  - Đặt lại `ReminderSentAt = null` khi buổi được dời sang thời điểm khác còn cách quá cấu hình `class.session_reminder_hours` (mặc định 2 giờ, `M07`).
  - Phòng thủ bước thanh toán: lớp không còn buổi hoạt động bị chặn tạo QR (`409`), chặn thu tiền mặt (`409`), và webhook đẩy về `NEEDS_REVIEW`.
- **Quyền xem điểm đánh giá & hồ sơ/biên nhận (`H10`, `M04–M06`, `M08`):**
  - `ReportService.GetClassesAsync` (cả JSON lẫn xuất Excel/PDF) ẩn `AverageClassRating`/`AverageCoachRating` (`null`) đối với HLV khi số lượt đánh giá dưới ngưỡng `training.coach_rating_min_reviews` (mặc định 3); Quản lý vẫn xem đầy đủ.
  - Áp quy tắc họ tên chuẩn (`2–100` ký tự chữ cái và khoảng trắng) cho `UC07` (hồ sơ thành viên & người liên hệ khẩn cấp) và `UC38` (tên người nộp tiền khi điều chỉnh biên nhận).
  - Bổ sung trường Lý do bắt buộc vào `UC31.yaml` và sửa lỗi chuỗi YAML ở `UC37.yaml` dòng 76.
- **Chốt giữ hành vi BE & đồng bộ SRS (`H04`, `H05`, `H09`):**
  - **H04 (`UC21`):** Giữ BE chặn (`409`) gỡ môn khỏi phòng hoặc ngừng sử dụng phòng khi còn buổi học sắp tới (yêu cầu xử lý lịch trước qua `UC30`).
  - **H05 (`UC17`):** Giữ BE cho phép Lễ tân/Quản lý nhận phiếu sang `IN_PROGRESS` trước khi gửi phản hồi; chuyển sang `DONE` bắt buộc có ≥ 1 phản hồi.
  - **H09 (`UC48`, `FR-4.12`):** Giữ BE cho phép mọi học viên có đăng ký hợp lệ (`ENROLLED`), kể cả lớp miễn phí 0đ, được đánh giá lớp sau khi kết thúc.
- **Đồng bộ 6 mục nhỏ BE (`N03`, `P05–P07`, `G05`, `I04`):**
  - **N03 (`UC25`/`UC26`):** Cờ khẩn cấp (`IsEmergency`) cho phép vượt `BR-14`/`BR-15` (sức chứa & môn phòng) giống `UC30`.
  - **P05 & P06 (`UC46`/`UC47`):** Học viên chỉ thấy tin nhắn có tên trong danh sách người nhận tại thời điểm gửi (hết lỗi 404 khi đánh dấu đã xem); `CoachMessageDto` bổ sung `readCount`, `totalRecipients`, `recipientNames`; phạm vi `MEMBER` chỉ nhận đúng 1 học viên.
  - **P07 (`UC44`):** Bắt buộc truyền `EffectiveTo` khi tạo và cập nhật kế hoạch tập luyện.
  - **G05 (`UC39`):** Báo cáo lớp lọc số buổi thiếu kết quả theo đúng khoảng `fromDate..toDate`.
  - **I04 (`UC29`):** Link thông báo nhắc buổi học gắn `?sessionId={id}` (`/member/schedule?sessionId={id}`).

### Rà soát tích hợp độc lập cuối cùng — SCMS-91

- SCMS-91: 55/55 ca đạt, gồm 4 ca live backend.
- Priority B: 65/65 ca đạt.
- Priority C: 39/39 ca đạt, gồm preflight.
- Infrastructure: 168/168 ca đạt.
- Refund workflows: kết quả tổng hợp cuối cùng là 11/13 ca đạt,
  2 ca thất bại. Số liệu này thay thế mọi tổng kết trước đó.
- M07: HTTP 409 do trùng lịch HLV trong dữ liệu thiết lập test.
- G15: assertion tìm nút "Áp dụng" không còn tồn tại.
- Hai lỗi được đối chiếu với source upstream nhưng chưa được
  chạy tái hiện trên cây fbff364 nguyên bản.
- Refund được xác nhận qua reconciliation chưa tự refresh
  RefundHistoryPanel. Probe xác nhận chỉ có một refund POST.
- Backend và SRS khớp chính xác với upstream fbff364.
- Đủ điều kiện tạo Draft PR; chưa đủ điều kiện Ready for Review
  hoặc production release.
