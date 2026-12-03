# HANDOFF – Sports Center Management System (SCMS)

Tài liệu bàn giao để tiếp tục dự án ở phiên làm việc khác. Đọc file này trước. Tài liệu dự án nằm trong `docs/` của repo `/home/camellya/Repositories/Class/SWP391` (GitHub: tgbaonguyen-dev/SCMS; không push thẳng lên main, xem mục Git rules trong AGENTS.md). Code .NET nằm ở `backend/`, frontend ở `frontend/`.

Cập nhật: 03/12/2026. Phiên bản SRS: 0.7 (bản nháp, chưa review xong). Phiên bản DB: `v1.2-2026-12-02`.

---

## 1. Bối cảnh

- **Dự án:** Hệ thống Quản lý Trung tâm Thể thao. Đồ án môn học SWP391, thời gian làm **3 tuần**. Tên sản phẩm: **Kinetra** (Kinetic + Central, "trung tâm của vận động"); tên đồ án: SCMS.
- **Nhóm 4 người:**

  | Người | Mảng | Phụ trách |
  |---|---|---|
  | Nguyễn Trần Gia Bảo (SE183271), **người dùng** | Backend | Figma (sáng và tối, đã xong), database, nghiệp vụ chính: khóa học, phòng, lớp, sinh lịch, đăng ký lớp, gói thành viên |
  | Nguyễn Huỳnh Đạt | Backend | Đăng nhập JWT, OTP, phân quyền, nhật ký; toàn bộ thanh toán (VietQR, webhook, tiền mặt, biên nhận PDF), báo cáo |
  | Trương Đặng Thảo My | Frontend | Trang giới thiệu, đăng ký, đăng nhập, OTP; cổng học viên |
  | Lê Quang Hải | Frontend | Quầy lễ tân, cổng huấn luyện viên, cổng quản lý |

  Flow 4–5 ai xong phần chính trước thì nhận. Người dùng **không** làm Auth và thanh toán.
- **Figma:** file "Sports Center Web — Hyperfit Aesthetic" (key `FziBGmOrq3YtS5V4p2qse0`), trang 01 Design System có bộ nhận diện (logo Ki, pattern 4×4, 5 biến thể màu theo vai trò), các trang 02–08 là màn hình theo vai trò — **đã cập nhật toàn bộ 8 trang (118 node) sang Email & Email OTP**.
- **Người dùng phụ trách Backend (.NET).** Frontend do người khác làm, nằm ở `frontend/`: React + TypeScript, Vite, Tailwind CSS v4, oxlint. Không đề xuất stack FE khác.
- **Ngôn ngữ làm việc:** tiếng Việt.
- **Quy ước bắt buộc (CLAUDE.md của người dùng):** mỗi câu trả lời cuối kết thúc bằng hai dòng `[Model: …]` và `[Skill Used: …]`, chỉ liệt kê skill thực sự đã gọi.
- **Đề bài:** 4 vai trò Center Manager (Quản lý), Coach (Huấn luyện viên), Member (Học viên), Receptionist (Lễ tân). Flow 1–3 bắt buộc, Flow 4–6 tùy chọn. Đề bài gốc người dùng đã dán trong hội thoại, tóm tắt ở Phụ lục A của SRS (ma trận truy vết 32 dòng).
- **Template SRS của trường:** `~/Downloads/SRS.pdf` (chuẩn IEEE 830, có trang bìa, mục lục, use case, biểu đồ hoạt động, đặc tả UC dạng bảng).

## 2. Cách người dùng làm việc

- Muốn câu trả lời ngắn, đề xuất cụ thể kèm lý do. Câu hỏi viết sao cho trả lời "ok" là đồng ý đề xuất. Người dùng trả lời theo số câu (Q1, Q2…), hay đổi ý giữa chừng.
- Câu nào chưa trả lời thì **không tự coi là đã chốt**, hỏi lại hoặc ghi rõ đang tạm làm theo đề xuất.
- Rất nhạy với phạm vi phình to ("rộng quá rồi"). Đề xuất mức tối thiểu đủ dùng, phần mở rộng đưa vào "ngoài phạm vi".
- Khi người dùng hỏi "bình thường người ta làm sao", giải thích cách làm thực tế trước rồi mới đề xuất.
- Khi đề xuất lệch đề bài, trích đúng dòng trong đề bài.
- Muốn tài liệu sửa tiếp được (Markdown, Word), không chỉ PDF.
- **Khuôn đặc tả use case đã chốt** (sau nhiều lần sửa, đừng đổi):
  - Mỗi UC là **một bảng** gồm: thông tin chung → Luồng cơ bản (Basic Flow) → Luồng thay thế (Alternative Flow) → Luồng ngoại lệ (Exception Flow) → Quy tắc nghiệp vụ. Bảng dữ liệu đầu vào để riêng bên dưới.
  - Luồng thay thế và ngoại lệ **đánh số 1, 2, 3 từ trên xuống, không ghi rẽ từ bước nào**. Mỗi dòng tự mô tả đủ tình huống ("Khi …, …"), kết thúc bằng "Quay lại bước N của luồng cơ bản" hoặc "Use case kết thúc".
  - Người dùng đã bác: cột "Rẽ từ bước", tiền tố "Ở bước N:", nhánh chèn ngay dưới bước.

## 3. Trạng thái hiện tại

| Hạng mục | Trạng thái |
|---|---|
| Nghiệp vụ | **Đã chốt** toàn bộ, kể cả phân quyền |
| SRS tiếng Việt v0.7 | **Xong**, theo template trường, 50 use case đặc tả đầy đủ, xuất được Word |
| ERD | **Xong v1.2** (`docs/db/v1.2-2026-12-02/`, 42 bảng, chuyển định danh & OTP sang Email, bỏ SMS; sao lưu `v1.0` & `v1.1`, có `CHANGELOG.md`) |
| Danh sách màn hình | **Xong**, 55 màn hình (`docs/requirements/screens.md`) |
| Biểu đồ (use case, hoạt động, trạng thái) | **Chưa vẽ**. 14 chỗ trống trong SRS, người dùng tự vẽ |
| Trang bìa SRS, cột "Người viết" của UC | Để trống cho người dùng tự điền |
| Phụ lục E (179+ giả định thiết kế) | **Tạm hoãn duyệt dần** khi code tới từng UC (theo `_NOTES-A.md` & Figma/FE hiện tại: UC04 đăng xuất không có bước xác nhận) |
| SRS tiếng Anh | **Chưa làm** (khuôn sẵn sàng: `tools/build.py en`, `uc_render.py` có nhãn EN) |
| C4 (C1–C4) và lưu đồ Flow 1–3 | **Đã vẽ** trong phụ lục bộ slide thuyết trình (mục 9), chưa đưa vào SRS. Còn lỗi phải sửa, xem mục 9 |
| `schema.sql` đầy đủ | **Xong v1.2** (`docs/db/v1.2-2026-12-02/schema.sql`, 42 bảng PostgreSQL 17, định danh & OTP bằng Email, `btree_gist`, partial unique, append-only trigger, seed data, đã test chạy sạch trên Docker) |
| Tên tác nhân | **Đã thống nhất tiếng Việt** trong SRS (PR #18): Khách, Học viên, Lễ tân, Huấn luyện viên, Quản lý. Bảng tác nhân giữ tên gốc tiếng Anh trong ngoặc. Code giữ tên tiếng Anh (`MemberProfile`, `coach_id`) |
| Repo và Git | **Xong**: nhánh `dev`/`main`, ruleset, lefthook, README tiếng Anh, mẫu PR, bảng định tuyến agent (mục 6b) |
| Thiết kế & API Contract | `docs/design/DESIGN.md` và `docs/design/API-SPEC.md` mô tả 156 REST endpoint cho 50 use case và 55 màn hình. Ghi chú thảo luận cục bộ lưu ở `docs/decisions/<agent>/` (git-ignored) |
| Figma | **Đã đồng bộ Email OTP** toàn bộ 8 trang (`01`–`08`, 118 node) trên file `FziBGmOrq3YtS5V4p2qse0` |
| Jira (`SCMS`) | **Đã dựng backlog** trên `camellya.atlassian.net` (8 Epics + 59 Tasks = 67 workitems, gắn bảng REST API chi tiết, đã đồng bộ 100% Email auth; `SCMS-10`, `SCMS-11` đã `Done`) |
| Code .NET | Đã hoàn thành và merge vào `dev` toàn bộ 5 PR Backend của Bảo (#38–#42: Catalog, Scheduling, Memberships/CheckIns/Support/Public/Profiles/Notifications, Training Flow 4 & Health Metrics, AI Gemini 4 File Search + `docs/db/seed-dev.sql`), PR #37 của Đạt (Email OTP UC01–UC06, JWT thu hồi phiên, MailKit SMTP + Hangfire retry mã hóa OTP, Swagger UI `/swagger`), và PR gắn chặt `[Authorize]` / `[Authorize(Roles = ...)]` + bỏ fallback `X-Dev-User-Id` ở `HttpCurrentUserAccessor` + siết phạm vi vai trò/sở hữu trong Service (124/124 tests pass gồm PostgreSQL 17 Auth & 4-role RBAC matrix). Bước tiếp: Đạt làm phân quyền động 35 quyền (`UC13` + `[RequirePermission]`), quản lý Member/Staff (`UC08`–`UC12`), Thanh toán (`UC35`–`UC38`), Báo cáo (`UC39`), Nhật ký/Cấu hình (`UC40`–`UC41`) và Hangfire jobs; nối FE với contract Auth mới ở `API-SPEC.md` |
| Frontend | **Đã merge PR #31 & PR #33 vào `dev`**: có `frontend/ARCHITECTURE.md`, toàn bộ cụm Auth (`A01`–`A05`, `UC04` — đã chuyển sang Email + Email OTP), công khai (`P02`, `P03`) và cổng Học viên (`M01`, `M04`–`M07`, `M10`–`M12`) chạy với mock API |
| SCMS-25 · G02–G04 | Giao diện Quản lý có route, bộ lọc, bảng và trạng thái chờ API. G02 gọi API lớp. Hai API lượt vào và chỉ số cơ thể chỉ được gọi khi chọn bản ghi có mã thành viên thật từ danh sách quản trị. SCMS-26 còn phụ trách danh sách/hồ sơ thành viên, nhân sự và ma trận quyền. R02 và các điểm đến UC08, UC09, UC16, UC18, UC31 thuộc phạm vi riêng. PR #35 đã đưa mapping Auth vào dev. Kiểm thử SCMS-25 với JWT và dữ liệu thật vẫn cần môi trường tương ứng |

## 4. Cấu trúc thư mục và cách sinh tài liệu

```
docs/
├── HANDOFF.md                       ← file này (trạng thái & cách làm việc)
├── TECH-STACK.md                    ← hướng dẫn công nghệ cho cả nhóm
├── decisions/<agent>/               ← [GIT-IGNORED] log thảo luận/quyết định cục bộ theo từng agent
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
node tools/build_docx.js vi && zip -d requirements/SRS-SCMS-VI.docx '*/'  # xuất Word
node tools/split_dbml.js && node tools/gen_db_readme.js          # sau khi sửa db/<latest>/scms.dbml
```

### Lưu ý kỹ thuật

- **YAML của UC:** chuỗi có dấu hai chấm, dấu phẩy trong mảng `[...]`, bắt đầu bằng `%` hay toàn số thì đặt trong ngoặc kép. Ô rỗng trong mảng dữ liệu ghi `""`. Mỗi dòng `data` đúng 5 cột. Trường `from` của nhánh phải trỏ tới bước có thật (dùng để sắp thứ tự và kiểm tra, không hiển thị).
- **Tham chiếu mục:** dùng `{{REF:id}}` với id đặt ở đề mục `{#id}`. Hình, bảng: `{{HINH:…}}`, `{{BANG:…}}`. Không viết số mục, số bảng bằng tay.
- **Mã yêu cầu ổn định:** đã đánh số lại một lần khi bỏ hàng chờ (UC29–UC50 → UC28–UC49, FR-2.14–2.26 → FR-2.12–2.24). UC50 hiện tại là "Ghi nhận chỉ số cơ thể" (thêm sau).
- **Máy không có** pandoc, LibreOffice, Word. Xem trước bảng HTML bằng Playwright (Chromium ở `~/.cache/ms-playwright`). Kiểm tra Word bằng `validate.py` của skill docx (cần venv có `defusedxml`, `lxml`) và chuyển sang HTML bằng mammoth.
- File Word mở bằng Word sẽ hỏi cập nhật trường; chọn Yes để mục lục có số trang.

## 5. Quyết định nghiệp vụ chính

Chi tiết đầy đủ trong SRS. Tóm tắt:

- **Một trung tâm.** Không có: nhiều chi nhánh, PT 1-1, Flow 6, ví, hóa đơn điện tử, **hàng chờ** (đã bỏ), lộ trình và trình độ từng người, tự lấy ngày lễ, xóa dữ liệu theo yêu cầu, quản lý tài sản đầy đủ, đặt lớp theo từng buổi, tập thử.
- **Tài khoản:** Email là định danh duy nhất (không phân biệt hoa thường), OTP qua Email (bỏ SMS); SĐT là thông tin liên hệ tùy chọn. Có tác nhân Khách (chưa đăng nhập). Lễ tân đăng ký hộ bằng Email, khách tự kích hoạt. Đăng nhập sai 5 lần thì tạm khóa 15 phút. Quản lý tạo nhân sự, không ai tự khóa mình. Không khóa được Huấn luyện viên còn buổi chưa dạy.
- **Phân quyền:** quyền chi tiết theo vai trò, **35 quyền**. Quản lý có toàn quyền và bị khóa. Quyền của Học viên cố định. Quản lý bật tắt quyền cho Huấn luyện viên và Lễ tân. Có quyền lõi luôn bật, quyền phụ thuộc, khôi phục mặc định.
- **Gói thành viên:** theo thời hạn, mua nối tiếp, tổng thời hạn còn lại khi mua ≤ 180 ngày. Có cộng bù ngày (được vượt trần). Lượt vào chỉ ghi nhận, không chặn.
- **Khóa học → Lớp → Buổi:** Quản lý soạn khóa (đề cương, số buổi chuẩn, sĩ số tối thiểu, giá gợi ý). Lớp mở từ khóa, sinh buổi đủ số buổi chuẩn, bỏ ngày nghỉ. Chống trùng phòng và trùng Huấn luyện viên ở cơ sở dữ liệu. Sĩ số không vượt sức chứa, phòng phải phù hợp môn. Có dạy thay, đổi Huấn luyện viên, cảnh báo thiếu sĩ số. **Quản lý tự chọn phòng** khi tạo lớp và khi đổi phòng; hệ thống chỉ lọc phòng hợp lệ và kiểm tra xung đột, không tự xếp hay gợi ý phòng (chốt Q65).
- **Đăng ký lớp:** theo cả khóa. Lớp đầy thì hiện "Đã đầy", không có hàng chờ. Cùng môn chỉ một lớp mỗi lúc, không trùng giờ. Học viên hủy được trước buổi đầu, không hoàn tiền.
- **Thanh toán:** VietQR qua webhook và tiền mặt. Đơn hạn 15 phút, không làm mới. Khoản tiền bất thường (FR-3.6): tiền về trễ thì tự hoàn tất nếu còn chỗ; lớp hết chỗ, đơn đã hủy hoặc lệch tiền thì chuyển "Cần xử lý"; trả trùng thì đánh dấu. Nhân viên xử lý bằng chấp nhận, chuyển lớp hoặc hoàn tiền ngoài hệ thống. Gọi là **biên nhận thanh toán**, không phải hóa đơn.
- **Không hoàn tiền** khi lỗi do khách. Chỉ hoàn khi trung tâm hủy lớp hoặc khi đơn ở trạng thái Cần xử lý.
- **Đào tạo:** điểm danh và kết quả chốt lúc 23:59 ngày học. Kế hoạch tập có phiên bản. Nhận xét tự do. Huấn luyện viên gửi thông báo, bài tập về nhà. Học viên đánh giá lớp và Huấn luyện viên sau khi kết thúc. Quản lý xem được mọi hoạt động đào tạo.
- **Sức khỏe (mới):** chỉ số cơ thể theo ngày (4 nhóm, 15 chỉ số, đều không bắt buộc) và khai báo sức khỏe 9 câu dựa trên PAR-Q+. Chỉ Học viên, Huấn luyện viên phụ trách, Quản lý xem; Lễ tân không xem. AI chỉ dùng chỉ số cơ thể, không dùng khai báo và sinh hiệu.
- **AI:** tích hợp **Gemini API (`gemini-4-hydrogen`) + File Search** ràng buộc trên 10 giáo trình PDF chính thống (8 môn + khung an toàn HHS, lọc metadata theo môn), tự fallback về `MockAiClient` khi chưa có API key. Huấn luyện viên duyệt rồi mới lưu. Dữ liệu ẩn danh (`store: false`), cần Học viên đồng ý. 20 lượt mỗi Huấn luyện viên mỗi ngày.
- **Phòng và thiết bị:** phòng có ảnh, môn phù hợp, trạng thái. Thiết bị theo phòng (tổng, đang hỏng), báo hỏng qua phiếu hỗ trợ.

## 6. Kiến trúc và tech stack BE (đã chốt chi tiết ở `docs/design/DESIGN.md`)

- 3-layer `Api → Business → Data` + project `Domain`. Mẫu Controller → Service → Repository: repository riêng theo nghiệp vụ (không dùng `IRepository<T>` chung), repository không gọi `SaveChanges`, service gọi `IUnitOfWork.SaveChangesAsync()` đúng một lần cuối mỗi nghiệp vụ. `AppDbContext` chính là Unit of Work. Code dùng chung để trong thư mục `Common`. Business chia thư mục theo 10 nghiệp vụ.
- ASP.NET Core 10, EF Core + Npgsql (**DB-First**: viết `schema.sql` → chạy lên PostgreSQL 17 → `dotnet ef dbcontext scaffold`), PostgreSQL 17, Hangfire (storage PostgreSQL, kiêm hàng đợi retry Email nên đã bỏ bảng `notification_deliveries`), JWT + refresh token, FluentValidation, Serilog, Swagger, ClosedXML, QuestPDF, xUnit + Testcontainers, Docker Compose. Không Redis.
- Tích hợp ngoài qua interface: `IPaymentGateway`, `IEmailSender`, `IAiClient`, đều có bản giả lập (không dùng SMS).
- Phân quyền bằng `[RequirePermission("payment.cash")]` + `IAuthorizationPolicyProvider` tùy biến, bảng `role_permissions` đọc từ DB và cache.
- Quy ước DB `v1.2-2026-12-02`: ID phân tầng (`smallint` cho `roles`/`permissions`, `int` cho 35 bảng nghiệp vụ, `bigint` cho 5 bảng log/tần suất cao); văn bản tự do lưu `text` + validate độ dài bằng FluentValidation; enum lưu `varchar(30)` quản lý ở C# (không native enum); xóa mềm `deleted_at`; `days_of_week` theo ISO 8601 (`1=T2..7=CN`); RowVersion bằng `xmin` cho `classes`, `orders`, `payments`, `system_settings`; `btree_gist` trên `sessions` (`WHERE status IN ('SCHEDULED', 'COMPLETED')`) và `holiday_closures`; unique `LOWER(TRIM(name))` kèm `WHERE deleted_at IS NULL`; partial unique trên `enrollments`, `orders`, `invoices`; `payments.provider_txn_id` unique; trigger chặn sửa/xóa `invoices` và `audit_logs`.
- Nhà cung cấp: VietQR (ưu tiên payOS: hủy được QR, có API tra cứu); Email (Gmail SMTP App Password hoặc Resend/Brevo free tier); LLM (Gemini API `gemini-4-hydrogen` + File Search, có `MockAiClient` dự phòng).

## 6b. Repo, Git và công cụ (đã dựng)

- **Nhánh:** làm trên nhánh `<type>/<mô-tả>` tách từ `dev`, PR vào `dev` bằng **Squash and merge**. Phát hành: PR `dev` → `main` bằng **Create a merge commit**, rồi admin chạy `git fetch && git push origin origin/main:dev` để hai nhánh bằng nhau. Nhánh mặc định là `dev`, tự xóa nhánh sau khi merge, tiêu đề commit lấy theo tiêu đề PR.
- **Ruleset GitHub:** `protect-main` (PR bắt buộc, chỉ merge commit, cấm force-push và xóa), `protect-dev` (PR bắt buộc, admin được bỏ qua), `protect-dev-history` (cấm force-push và xóa, không ai bỏ qua). Không cần review.
- **lefthook** (`lefthook.yml`, `scripts/hooks/`): kiểm tra commit message, tên nhánh, `tools/build.py vi` và file sinh, `dotnet format`, oxlint + `tsc -b` cho frontend. lefthook 2 bỏ qua pre-push khi không có file đổi, nên `HEAD:main` chỉ bị ruleset chặn.
- **Quy tắc cho agent:** `AGENTS.md` ở gốc (có bảng định tuyến đọc, checklist trước khi push, quy tắc báo leader khi thiếu spec, log cục bộ `docs/decisions/<agent>/`), `backend/AGENTS.md` (10 quy tắc C# cho newbie, đặt tên, REST API), `frontend/AGENTS.md`; mỗi `CLAUDE.md` chỉ chứa `@AGENTS.md`.
- **Khác:** `.gitattributes` ép LF, `.github/pull_request_template.md`, `compose.yaml` (PostgreSQL 17, `/health/ready` kiểm tra DB), `appsettings.Local.json` riêng từng máy (git-ignored). Đã gỡ CodeRabbit và tránh Copilot review vì tự tạo PR kèm co-author.

## 7. Việc tiếp theo (gợi ý thứ tự)

1. **DB-First `v1.2-2026-12-02` (Đã xong):** đã hoàn thiện `docs/db/v1.2-2026-12-02/schema.sql` (chuyển định danh & OTP sang Email, bỏ SMS), nạp sạch PostgreSQL 17, scaffold 41 entity chia 7 module + `AppDbContext.cs` + `GlobalExceptionMiddleware` + 26 unit tests pass.
2. **Code .NET theo phân công:** phần Backend của Bảo (Catalog, Scheduling, Membership, Support, Portal, Profiles, Notifications, Training Flow 4, AI Gemini 4 File Search) đã merge xong vào `dev` (PR #38–#42); PR #37 (`feat/identity-email-otp`, Đạt) bổ sung UC01–UC06 Email OTP, JWT, MailKit SMTP + Hangfire và Swagger UI. Tiếp tục hoàn thiện RBAC/Quản lý Member-Staff, Payments, Reports, Audit, Settings; sau khi merge sẽ nối các chỗ `// TODO:` (`[RequirePermission]`, `IPaymentGateway`, `IEmailSender`, `audit_logs`) và dựng các tác vụ định kỳ Hangfire. Viết code đơn giản cho người mới học C# (xem `backend/AGENTS.md`).
3. **Sửa slide thuyết trình** theo danh sách ở mục 9, rồi đưa C4 và lưu đồ vào SRS nếu cần.
4. **Duyệt dần Phụ lục E** khi code tới từng UC (theo `_NOTES-A.md` & Figma/FE hiện tại: UC04 Đăng xuất không có bước xác nhận).
5. **Tích hợp G02–G04:** Khi SCMS-26 đưa API và DTO quản trị vào dev, nối loader, kiểm thử với JWT Quản lý và thành viên thật, xác nhận phạm vi truy cập UC50 cho Huấn luyện viên, biểu diễn ID lượt vào int64 và contract ghi quyền nhiều vai trò.
6. **SRS tiếng Anh (khi cần):** tạo `docs/requirements/src-en/`, chạy `tools/build.py en` và `tools/build_docx.js en`.

## 8. File cũ ngoài thư mục

- `/home/camellya/HANDOFF.md` và `/home/camellya/SRS-Sports-Center.md` (v0.6), `/home/camellya/SRS-Sports-Center.v0.1.md`: bản cũ, chỉ để đối chiếu. Nguồn chuẩn bây giờ là `docs/` trong repo này. Thư mục `/home/camellya/SRS-SCMS/` là bản sao trước khi đưa vào repo.
- Bản Claude Docs viết dở (2 mục đầu) trên claude.ai đã bỏ, có thể xóa.

## 9. Bộ slide thuyết trình (01/12/2026)

- **Link:** https://claude.ai/artifact/SEKeGPjrU3jx2dY33nqhEq (Slides artifact, riêng tư). Nguồn làm việc: thư mục scratchpad của phiên trước, không nằm trong repo; muốn sửa thì `read` artifact rồi publish lại. Phụ lục C1–C4 và Flow 1–3 sinh bằng script Python ở scratchpad (`gen/dg.py`), có thể mất khi dọn máy.
- **22 slide:** 15 slide trình bày (khoảng 12–13 phút, có ghi chú lời nói) và 7 slide phụ lục (C4 mức 1–4, lưu đồ swimlane Flow 1–3). Giao diện nền đen, cam `#FF7A1A`, font Chakra Petch + Be Vietnam Pro, theo Figma.
- Người dùng đã **bác**: card dày đặc, vật thể giả giao diện (điện thoại, biên nhận), pattern Ki làm nền. Giữ phong cách gọn, chữ trang trọng như tiêu đề "Phạm vi dự án".
- **Còn phải sửa** (người dùng tự sửa trên slide, đã có câu chữ đề xuất trong hội thoại):
  - Tên vai trò trên slide và sơ đồ còn Member, Coach, Manager, "Hội viên" → đổi sang Học viên, Huấn luyện viên, Quản lý.
  - Tiêu đề: "Tác nhân hệ thống", "Tài liệu đặc tả", "Chức năng hệ thống", "Thực trạng", "Luồng nghiệp vụ chính", "Quy trình làm việc", "Phân công công việc"; phụ lục "Sơ đồ ngữ cảnh hệ thống", "Sơ đồ container", "Sơ đồ thành phần API", "Sơ đồ lớp thanh toán", "Luồng đăng ký và mua gói", "Luồng mở lớp và đăng ký lớp", "Luồng thanh toán".
  - Slide tài liệu: ghi "bản nháp 0.7, đang chờ góp ý"; ô "170 mã yêu cầu" đếm trùng 50 UC, nên đổi thành 120 (80 FR, 25 NFR, 15 BR).
  - Slide rủi ro: đề xuất thay bằng "Tiêu chí hoàn thành".
  - Lưu đồ: Flow 1 thêm "Đặt mật khẩu"; Flow 3 đổi "Ghi danh" thành "Kích hoạt gói hoặc ghi danh"; Flow 3 "Hợp lệ?" ghi rõ tiền về trễ còn chỗ vẫn tự hoàn tất (FR-3.6).
  - Slide 12–13 (kế hoạch, chia việc) phải khớp phân công ở mục 1; điền MSSV còn thiếu; dán logo vào 18 ô ở slide công nghệ.
