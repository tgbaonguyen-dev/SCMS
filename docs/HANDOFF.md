# HANDOFF – Sports Center Management System (SCMS)

Tài liệu tổng quan và bàn giao dùng chung cho cả nhóm 4 thành viên (và mọi phiên làm việc mới). Đọc file này trước khi bắt đầu. Tài liệu dự án nằm trong `docs/` của repo `tgbaonguyen-dev/SCMS` (không push thẳng lên `dev` hoặc `main`, xem mục Git rules trong `AGENTS.md`). Code .NET nằm ở `backend/`, frontend ở `frontend/`.

Cập nhật: 03/12/2026. Phiên bản SRS: 0.7 (bản nháp, chưa review xong). Phiên bản DB: `v1.2-2026-12-02`.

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

| Hạng mục | Trạng thái |
|---|---|
| Nghiệp vụ | **Đã chốt** toàn bộ, kể cả phân quyền |
| SRS tiếng Việt v0.7 | **Xong**, theo chuẩn IEEE 830 của trường, 50 use case đặc tả đầy đủ, xuất được Word (`SRS-SCMS-VI.docx`) |
| ERD | **Xong v1.2** (`docs/db/v1.2-2026-12-02/`, 42 bảng, chuyển định danh & OTP sang Email, bỏ SMS; sao lưu `v1.0` & `v1.1`, có `CHANGELOG.md`) |
| Danh sách màn hình | **Xong**, 55 màn hình (`docs/requirements/screens.md`) |
| Biểu đồ (use case, hoạt động, trạng thái) | **Chưa vẽ**. 14 chỗ trống trong SRS để nhóm bổ sung |
| Trang bìa SRS, cột "Người viết" của UC | Để trống cho nhóm điền trước khi nộp |
| Phụ lục E (179+ giả định thiết kế) | **Duyệt dần** khi code tới từng UC (theo `_NOTES-A.md` & Figma/FE hiện tại: UC04 đăng xuất không có bước xác nhận) |
| SRS tiếng Anh | **Chưa làm** (khuôn sẵn sàng: `tools/build.py en`, `uc_render.py` có nhãn EN) |
| `schema.sql` đầy đủ | **Xong v1.2** (`docs/db/v1.2-2026-12-02/schema.sql`, 42 bảng PostgreSQL 17, định danh & OTP bằng Email, `btree_gist`, partial unique, append-only trigger, seed data, đã test chạy sạch trên Docker) |
| Tên tác nhân | **Đã thống nhất tiếng Việt** trong SRS (PR #18): Khách, Học viên, Lễ tân, Huấn luyện viên, Quản lý. Bảng tác nhân giữ tên gốc tiếng Anh trong ngoặc. Code giữ tên tiếng Anh (`MemberProfile`, `coach_id`) |
| Repo và Git | **Xong**: nhánh `dev`/`main`, ruleset, lefthook, README tiếng Anh, mẫu PR, bảng định tuyến agent (mục 6b) |
| Thiết kế & API Contract | `docs/design/DESIGN.md` và `docs/design/API-SPEC.md` mô tả 156 REST endpoint cho 50 use case và 55 màn hình. Ghi chú thảo luận cục bộ lưu ở `docs/decisions/<agent>/` (git-ignored) |
| Figma | **Đã đồng bộ Email OTP** toàn bộ 8 trang (`01`–`08`, 118 node) trên file `FziBGmOrq3YtS5V4p2qse0` |
| Jira (`SCMS`) | **Đã dựng backlog** trên `camellya.atlassian.net` (8 Epics + 59 Tasks = 67 workitems, gắn bảng REST API chi tiết, đã đồng bộ 100% Email auth) |
| Code .NET | **Đã merge lên `dev`:** toàn bộ 5 PR nghiệp vụ Backend của Bảo (#38–#42: Catalog, Scheduling, Memberships/CheckIns/Support/Public/Profiles/Notifications, Training Flow 4 & Health Metrics, AI Gemini 4 File Search + `docs/db/seed-dev.sql`), PR #37 của Đạt (Email OTP UC01–UC06, JWT thu hồi phiên, MailKit SMTP + Hangfire retry mã hóa OTP, Swagger UI `/swagger`), PR #44 (gắn chặt `[Authorize]` / `[Authorize(Roles = ...)]` trên toàn bộ Controller nghiệp vụ, bỏ fallback `X-Dev-User-Id`), và đợt hoàn thiện Đào tạo/AI (#51 hồ sơ học viên trong lớp kèm `trainingGoal` & 9 câu PAR-Q+ cho HLV; #52 siết chặt phạm vi dữ liệu & quy tắc nghiệp vụ Đào tạo/Lịch học/AI, `AsNoTracking`, FluentValidation, `UC47` chỉ trả bản hiện hành, retry Gemini 503; #54 bổ sung `aiConsent` trên roster, `skippedUnconsentedCount` + kiểm tra `extraPrompt ≤ 500`, `updatedAt` cho kế hoạch tập — **235/235 tests pass** gồm PostgreSQL 17 Auth & 4-role matrix). Còn lại (mảng Đạt): phân quyền động 35 quyền (`UC13` + `[RequirePermission]`), quản lý Member/Staff (`UC08`–`UC12`), Thanh toán (`UC35`–`UC38`), Báo cáo (`UC39`), Nhật ký/Cấu hình (`UC40`–`UC41`) và các job Hangfire |
| Frontend | **Đã merge lên `dev` (PR #31, #33, #35, #43, #45, #46, #50, #53, #55, #57, #58, #59):** `oxlint` 0 lỗi (142 files), `tsc -b && vite build` pass. Gồm: nền tảng `SCMS-13` (auto-refresh JWT multi-tab bằng Web Locks) và `SCMS-14` (`InternalPortalLayout`, `portalAccess.ts`, trang lỗi `X02`, `PageErrorBoundary`); Auth (`A01`–`A05`); Website Công khai (`P01`–`P06`); Cổng Học viên (`M01`–`M13`, tạm giữ `useMockPayments` cho `M06`/`M11` đến khi BE xong Flow 3) & `X01` Thông báo nối BE thật; Cổng HLV (`C03`, `C04` đủ tạo/sửa/phiên bản, `C05` AI, `C06`, `C07` — nối 100% API thật); Quầy Lễ tân (`R09` nối API thật; `R06`–`R08`, `R11` có 404 fallback chờ BE Flow 3); Cổng Quản lý (`G02`–`G04`; `G18` nối API thật; `G01`, `G15`–`G17` có 404 fallback chờ BE Báo cáo/Audit/Cấu hình). **Các màn FE còn trống ngoài SCMS-27:** Lễ tân `R01`–`R02`, `R04`–`R05`, `R10`; HLV `C01`, `C02`, `C09`; Quản lý `G05`–`G14`; giao diện sáng (chờ token Figma), áp `403 → X02` cho cổng Học viên, và chuyển `X01` nhân sự sang `InternalPortalLayout` |
| SCMS-27 | **C08 đã triển khai và kiểm chứng trên nhánh `feat/identity-reception-coach-profiles` (baseline `e6a6b01`).** Route `/coach/profile` dùng GET `/api/coaches/me/profile` và PUT `/api/coaches/{id}/profile`. HLV xem được hồ sơ và chỉ sửa khi `/api/auth/me` xác nhận quyền `coach_profile.edit_own`. **R03 bị chặn, chưa triển khai.** Thiếu API đăng ký hộ và API chi tiết thành viên để bàn giao sang R02. |

## 4. Cấu trúc thư mục và cách sinh tài liệu

```
docs/
├── HANDOFF.md                       ← file này (trạng thái & quy ước dùng chung cho cả nhóm)
├── TECH-STACK.md                    ← hướng dẫn công nghệ cho cả nhóm
├── decisions/<agent>/               ← [GIT-IGNORED] log thảo luận/ghi chú cục bộ trên từng máy
├── design/
│   ├── API-SPEC.md                  ← đặc tả 156 REST API endpoint cho 50 use case và 55 màn hình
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
│   └── v1.2-2026-12-02/             ← BẢN HIỆN HÀNH (42 bảng, 7 module, Email auth)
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
- **AI:** tích hợp **Gemini API (`gemini-4-hydrogen`) + File Search** ràng buộc trên 10 giáo trình PDF chính thống (8 môn + khung an toàn HHS, lọc metadata theo môn), tự fallback về `MockAiClient` khi chưa có API key. Huấn luyện viên duyệt rồi mới lưu. Dữ liệu ẩn danh (`store: false`), cần Học viên đồng ý. 20 lượt mỗi Huấn luyện viên mỗi ngày.
- **Phòng và thiết bị:** phòng có ảnh, môn phù hợp, trạng thái. Thiết bị theo phòng (tổng, đang hỏng), báo hỏng qua phiếu hỗ trợ.

## 6. Kiến trúc và tech stack BE (chi tiết ở `docs/design/DESIGN.md`)

- 3-layer `Api → Business → Data` + project `Domain`. Mẫu Controller → Service → Repository: repository riêng theo nghiệp vụ (không dùng `IRepository<T>` chung), repository không gọi `SaveChanges`, service gọi `IUnitOfWork.SaveChangesAsync()` đúng một lần cuối mỗi nghiệp vụ. `AppDbContext` chính là Unit of Work. Code dùng chung để trong thư mục `Common`. Business chia thư mục theo 10 nghiệp vụ.
- ASP.NET Core 10, EF Core + Npgsql (**DB-First**: viết `schema.sql` → chạy lên PostgreSQL 17 → `dotnet ef dbcontext scaffold`), PostgreSQL 17, Hangfire (storage PostgreSQL, kiêm hàng đợi retry Email nên đã bỏ bảng `notification_deliveries`), JWT + refresh token, FluentValidation, Serilog, Swagger, ClosedXML, QuestPDF, xUnit, Docker Compose. Không Redis.
- Tích hợp ngoài qua interface: `IPaymentGateway`, `IEmailSender`, `IAiClient`, đều có bản giả lập (không dùng SMS).
- Phân quyền động dự kiến bằng `[RequirePermission("payment.cash")]` + `IAuthorizationPolicyProvider` tùy biến, bảng `role_permissions` đọc từ DB và cache (hiện đã gắn sẵn `[Authorize]` + `[Authorize(Roles = ...)]` trên toàn bộ Controller).
- Quy ước DB `v1.2-2026-12-02`: ID phân tầng (`smallint` cho `roles`/`permissions`, `int` cho 35 bảng nghiệp vụ, `bigint` cho 5 bảng log/tần suất cao); văn bản tự do lưu `text` + validate độ dài bằng FluentValidation; enum lưu `varchar(30)` quản lý ở C# (không native enum); xóa mềm `deleted_at`; `days_of_week` theo ISO 8601 (`1=T2..7=CN`); RowVersion bằng `xmin` cho `classes`, `orders`, `payments`, `system_settings`; `btree_gist` trên `sessions` (`WHERE status IN ('SCHEDULED', 'COMPLETED')`) và `holiday_closures`; unique `LOWER(TRIM(name))` kèm `WHERE deleted_at IS NULL`; partial unique trên `enrollments`, `orders`, `invoices`; `payments.provider_txn_id` unique; trigger chặn sửa/xóa `invoices` và `audit_logs`.
- Nhà cung cấp: VietQR (ưu tiên payOS: hủy được QR, có API tra cứu); Email (Gmail SMTP App Password hoặc Resend/Brevo free tier; mặc định dev dùng Pickup mode); LLM (Gemini API `gemini-4-hydrogen` + File Search, có `MockAiClient` dự phòng).

## 6b. Repo, Git và công cụ (đã dựng)

- **Nhánh:** làm trên nhánh `<type>/<mô-tả>` tách từ `dev`, PR vào `dev` bằng **Squash and merge**. Phát hành: PR `dev` → `main` bằng **Create a merge commit**, rồi admin chạy `git fetch && git push origin origin/main:dev` để hai nhánh bằng nhau. Nhánh mặc định là `dev`, tự xóa nhánh sau khi merge, tiêu đề commit lấy theo tiêu đề PR.
- **Ruleset GitHub:** `protect-main` (PR bắt buộc, chỉ merge commit, cấm force-push và xóa), `protect-dev` (PR bắt buộc, admin được bỏ qua), `protect-dev-history` (cấm force-push và xóa, không ai bỏ qua).
- **lefthook** (`lefthook.yml`, `scripts/hooks/`): kiểm tra commit message, tên nhánh, `tools/build.py vi` và file sinh, `dotnet format`, oxlint + `tsc -b` cho frontend.
- **Quy tắc cho agent:** `AGENTS.md` ở gốc (bảng định tuyến đọc, checklist trước khi push, quy tắc báo leader khi thiếu spec, log cục bộ `docs/decisions/<agent>/`), `backend/AGENTS.md`, `frontend/AGENTS.md`; mỗi `CLAUDE.md` chỉ chứa `@AGENTS.md`.
- **Khác:** `.gitattributes` ép LF, `.github/pull_request_template.md`, `compose.yaml` (PostgreSQL 17, `/health/ready` kiểm tra DB), `appsettings.Local.json` riêng từng máy (git-ignored).

## 7. Việc tiếp theo (gợi ý thứ tự)

1. **DB-First `v1.2-2026-12-02` (Đã xong):** đã hoàn thiện `docs/db/v1.2-2026-12-02/schema.sql`, nạp sạch PostgreSQL 17, scaffold 41 entity chia 7 module + `AppDbContext.cs` + `GlobalExceptionMiddleware`.
2. **Backend (.NET 10):** phần của Bảo (#38–#42, #51, #52, #54), Auth Email OTP của Đạt (#37) và khóa JWT/Role trên toàn bộ Controller (#44) đã merge vào `dev` (**235/235 tests pass**). Đạt tiếp tục hoàn thiện Quản lý Member/Staff & phân quyền động 35 quyền (`UC08`–`UC13`), Thanh toán (`UC35`–`UC38`), Báo cáo (`UC39`), Nhật ký & Cấu hình (`UC40`–`UC41`), rồi nối các chỗ `// TODO:` (`[RequirePermission]`, `IPaymentGateway`, `IEmailSender`, `audit_logs`) và các tác vụ định kỳ Hangfire. Viết code đơn giản cho người mới học C# (xem `backend/AGENTS.md`).
3. **Frontend (React + TypeScript):**
   - **Đã xong trên `dev`:** nền tảng `SCMS-13` & `SCMS-14` (`InternalPortalLayout`, `portalAccess.ts`, `X02` — #57), Auth (`A01`–`A05`), Website công khai (`P01`–`P06` — #43, #55), Cổng Học viên (`M01`–`M13`) & `X01` Thông báo (#53), Cổng HLV (`C03`, `C04` full, `C05` AI, `C06`, `C07` — #45, #59), Lễ tân (`R06`–`R09`, `R11` — #58, #59), và Quản lý (`G01`, `G02`–`G04`, `G15`–`G18` — #46, #50, #59).
   - **SCMS-27, C08:** Playwright chạy với Backend thật và PostgreSQL 17 cách ly. Đã kiểm tra menu và URL trực tiếp, phản hồi 401/403, chặn HLV ghi hồ sơ người khác, hủy bản nháp, kiểm tra kinh nghiệm/chứng chỉ và lưu dữ liệu qua lần tải lại. Thu hồi quyền khi đang sửa đưa màn về chỉ đọc và chặn PUT. Lint, TypeScript và build đã đạt trong đợt triển khai.
   - **C08 còn phụ thuộc Backend:** PUT hiện kiểm tra vai trò và chủ hồ sơ, còn thiếu thực thi quyền động `coach_profile.edit_own`. C08 hiển thị và giữ `avatarUrl` có sẵn trong lúc chờ hợp đồng tải ảnh và phối hợp SCMS-38. DTO hồ sơ chưa trả điểm trung bình và số lượt đánh giá. Cần đồng bộ giới hạn validator với UC18 và chốt cách xử lý dữ liệu đã lưu.
   - **SCMS-27, R03 bị chặn, chưa triển khai:** SCMS-17 cần cung cấp POST `/api/members/register-on-behalf` và xác nhận kết quả gửi thư hướng dẫn. Phản hồi thành công cần định danh dùng chung với GET `/api/members/{id}` (SCMS-21) và route R02 (SCMS-33) để mở hồ sơ `PENDING_ACTIVATION`. Cả hai endpoint vắng trong OpenAPI của baseline và trả 404 khi gọi bằng phiên Lễ tân.
   - **Các màn còn trống (thành viên FE tự do chọn task, miễn nhận trên Jira/báo nhóm trước để không làm trùng):**
     - Quầy lễ tân: `R01`, `R02`, `R04`, `R05`, `R10`.
     - Cổng HLV: `C01`, `C02`, `C09`.
     - Cổng Quản lý: `G05`–`G14`.
     - Hoàn thiện & tích hợp: đăng ký mọi màn nội bộ mới vào `portalAccess.ts` + `InternalPortalRoute` (không tạo `<DashboardLayout>` lồng thêm); chuyển `X01` cho nhân sự sang `InternalPortalLayout`; ẩn menu `C05` theo `ai.recommend` khi bật RBAC (`UC49` ngoại lệ 5); nối API thật cho `G02`–`G03` (khi có `SCMS-21`), `G04` (khi có `SCMS-18`), `M06`/`M11`/`R06`–`R08`/`R11` (khi có BE Flow 3) và `G01`/`G15`–`G17` (khi có BE Báo cáo/Audit/Cấu hình).
4. **Tài liệu & Báo cáo:** vẽ bổ sung 14 biểu đồ còn trống trong SRS, duyệt dần Phụ lục E khi hoàn thiện từng UC, và xuất bản SRS tiếng Anh nếu cần (`tools/build.py en`).
