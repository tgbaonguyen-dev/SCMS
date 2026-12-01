# HANDOFF – Sports Center Management System (SCMS)

Tài liệu bàn giao để tiếp tục dự án ở phiên làm việc khác. Đọc file này trước. Tài liệu dự án nằm trong `docs/` của repo `/home/camellya/Repositories/Class/SWP391` (GitHub: tgbaonguyen-dev/SCMS; không push thẳng lên main, xem mục Git rules trong AGENTS.md). Code .NET nằm ở `backend/`, frontend ở `frontend/`.

Cập nhật: 02/12/2026. Phiên bản SRS: 0.7. Phiên bản DB: `v1.1-2026-12-02`.

---

## 1. Bối cảnh

- **Dự án:** Hệ thống Quản lý Trung tâm Thể thao. Đồ án môn học.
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
| ERD | **Xong v1.1** (`docs/db/v1.1-2026-12-02/`, 42 bảng, bỏ `notification_deliveries`, sao lưu `v1.0-2026-11-30/`, có `CHANGELOG.md`) |
| Danh sách màn hình | **Xong**, 55 màn hình (`docs/requirements/screens.md`) |
| Biểu đồ (use case, hoạt động, trạng thái) | **Chưa vẽ**. 14 chỗ trống trong SRS, người dùng tự vẽ |
| Trang bìa SRS, cột "Người viết" của UC | Để trống cho người dùng tự điền |
| Phụ lục E (179+ giả định thiết kế) | **Tạm hoãn duyệt dần** khi code tới từng UC (đã chốt UC04 có hộp xác nhận đăng xuất) |
| SRS tiếng Anh | **Chưa làm** (khuôn sẵn sàng: `tools/build.py en`, `uc_render.py` có nhãn EN) |
| C4 (C1, C2, C3) | **Đã vẽ** |
| Thiết kế & Quyết định | Đã có `docs/design/DESIGN.md`; ghi chú thảo luận cục bộ lưu ở `docs/decisions/<agent>/` (git-ignored) |
| Code .NET | Đã dựng khung solution trong `backend/` (.NET 10, 4 project + test), `AppDbContext` làm Unit of Work, PostgreSQL chạy bằng `docker compose up -d`, chưa có entity và tính năng |
| Frontend | Mới dựng khung `frontend/` (Vite + React + TS + Tailwind), chưa có màn hình |

## 4. Cấu trúc thư mục và cách sinh tài liệu

```
docs/
├── HANDOFF.md                       ← file này (trạng thái & cách làm việc)
├── TECH-STACK.md                    ← hướng dẫn công nghệ cho cả nhóm
├── decisions/<agent>/               ← [GIT-IGNORED] log thảo luận/quyết định cục bộ theo từng agent
├── design/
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
│   ├── v1.0-2026-11-30/             ← bản sao lưu gốc (43 bảng, không chỉnh sửa)
│   └── v1.1-2026-12-02/             ← BẢN HIỆN HÀNH (42 bảng, 7 module)
│       ├── scms.dbml                ← ERD GỐC, sửa ở đây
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

- **Một trung tâm.** Không có: nhiều chi nhánh, PT 1-1, Flow 6, LLM thật, ví, hóa đơn điện tử, **hàng chờ** (đã bỏ), lộ trình và trình độ từng người, tự lấy ngày lễ, xóa dữ liệu theo yêu cầu, quản lý tài sản đầy đủ, đặt lớp theo từng buổi, tập thử.
- **Tài khoản:** SĐT là định danh, OTP qua SMS. Có tác nhân Khách (chưa đăng nhập). Lễ tân đăng ký hộ, khách tự kích hoạt. Đăng nhập sai 5 lần thì tạm khóa 15 phút. Quản lý tạo nhân sự, không ai tự khóa mình. Không khóa được Huấn luyện viên còn buổi chưa dạy.
- **Phân quyền:** quyền chi tiết theo vai trò, **35 quyền**. Quản lý có toàn quyền và bị khóa. Quyền của Học viên cố định. Quản lý bật tắt quyền cho Huấn luyện viên và Lễ tân. Có quyền lõi luôn bật, quyền phụ thuộc, khôi phục mặc định.
- **Gói thành viên:** theo thời hạn, mua nối tiếp, tổng thời hạn còn lại khi mua ≤ 180 ngày. Có cộng bù ngày (được vượt trần). Lượt vào chỉ ghi nhận, không chặn.
- **Khóa học → Lớp → Buổi:** Quản lý soạn khóa (đề cương, số buổi chuẩn, sĩ số tối thiểu, giá gợi ý). Lớp mở từ khóa, sinh buổi đủ số buổi chuẩn, bỏ ngày nghỉ. Chống trùng phòng và trùng Huấn luyện viên ở cơ sở dữ liệu. Sĩ số không vượt sức chứa, phòng phải phù hợp môn. Có dạy thay, đổi Huấn luyện viên, cảnh báo thiếu sĩ số. **Quản lý tự chọn phòng** khi tạo lớp và khi đổi phòng; hệ thống chỉ lọc phòng hợp lệ và kiểm tra xung đột, không tự xếp hay gợi ý phòng (chốt Q65).
- **Đăng ký lớp:** theo cả khóa. Lớp đầy thì hiện "Đã đầy", không có hàng chờ. Cùng môn chỉ một lớp mỗi lúc, không trùng giờ. Học viên hủy được trước buổi đầu, không hoàn tiền.
- **Thanh toán:** VietQR qua webhook và tiền mặt. Đơn hạn 15 phút, không làm mới. Khoản tiền bất thường (FR-3.6): tiền về trễ thì tự hoàn tất nếu còn chỗ; lớp hết chỗ, đơn đã hủy hoặc lệch tiền thì chuyển "Cần xử lý"; trả trùng thì đánh dấu. Nhân viên xử lý bằng chấp nhận, chuyển lớp hoặc hoàn tiền ngoài hệ thống. Gọi là **biên nhận thanh toán**, không phải hóa đơn.
- **Không hoàn tiền** khi lỗi do khách. Chỉ hoàn khi trung tâm hủy lớp hoặc khi đơn ở trạng thái Cần xử lý.
- **Đào tạo:** điểm danh và kết quả chốt lúc 23:59 ngày học. Kế hoạch tập có phiên bản. Nhận xét tự do. Huấn luyện viên gửi thông báo, bài tập về nhà. Học viên đánh giá lớp và Huấn luyện viên sau khi kết thúc. Quản lý xem được mọi hoạt động đào tạo.
- **Sức khỏe (mới):** chỉ số cơ thể theo ngày (4 nhóm, 15 chỉ số, đều không bắt buộc) và khai báo sức khỏe 9 câu dựa trên PAR-Q+. Chỉ Học viên, Huấn luyện viên phụ trách, Quản lý xem; Lễ tân không xem. AI chỉ dùng chỉ số cơ thể, không dùng khai báo và sinh hiệu.
- **AI:** chỉ bản giả lập. Huấn luyện viên duyệt rồi mới lưu. Dữ liệu ẩn danh, cần Học viên đồng ý. 20 lượt mỗi Huấn luyện viên mỗi ngày.
- **Phòng và thiết bị:** phòng có ảnh, môn phù hợp, trạng thái. Thiết bị theo phòng (tổng, đang hỏng), báo hỏng qua phiếu hỗ trợ.

## 6. Kiến trúc và tech stack BE (đã chốt chi tiết ở `docs/design/DESIGN.md`)

- 3-layer `Api → Business → Data` + project `Domain`. Mẫu Controller → Service → Repository: repository riêng theo nghiệp vụ (không dùng `IRepository<T>` chung), repository không gọi `SaveChanges`, service gọi `IUnitOfWork.SaveChangesAsync()` đúng một lần cuối mỗi nghiệp vụ. `AppDbContext` chính là Unit of Work. Code dùng chung để trong thư mục `Common`. Business chia thư mục theo 10 nghiệp vụ.
- ASP.NET Core 10, EF Core + Npgsql (Code-First), PostgreSQL 17, Hangfire (storage PostgreSQL, kiêm hàng đợi retry SMS/Email nên đã bỏ bảng `notification_deliveries`), JWT + refresh token, FluentValidation, Serilog, Swagger, ClosedXML, QuestPDF, xUnit + Testcontainers, Docker Compose. Không Redis.
- Tích hợp ngoài qua interface: `IPaymentGateway`, `ISmsSender`, `IEmailSender`, `IAiClient`, đều có bản giả lập.
- Phân quyền bằng `[RequirePermission("payment.cash")]` + `IAuthorizationPolicyProvider` tùy biến, bảng `role_permissions` đọc từ DB và cache.
- Quy ước DB `v1.1-2026-12-02`: ID phân tầng (`smallint` cho `roles`/`permissions`, `int` cho 35 bảng nghiệp vụ, `bigint` cho 5 bảng log/tần suất cao); văn bản tự do lưu `text` + validate độ dài bằng FluentValidation; enum lưu `varchar(30)` quản lý ở C# (không native enum); xóa mềm `deleted_at`; `days_of_week` theo ISO 8601 (`1=T2..7=CN`); RowVersion bằng `xmin` cho `classes`, `orders`, `payments`, `system_settings`; `btree_gist` trên `sessions` (`WHERE status IN ('SCHEDULED', 'COMPLETED')`) và `holiday_closures`; unique `LOWER(TRIM(name))` kèm `WHERE deleted_at IS NULL`; partial unique trên `enrollments`, `orders`, `invoices`; `payments.provider_txn_id` unique; trigger chặn sửa/xóa `invoices` và `audit_logs`.
- Nhà cung cấp chưa chọn: VietQR (ưu tiên payOS: hủy được QR, có API tra cứu); SMS (đề xuất eSMS có Sandbox, SpeedSMS dự phòng); LLM.

## 7. Việc tiếp theo (gợi ý thứ tự)

1. **Dựng EF Core Code-First theo DB `v1.1-2026-12-02`** (Entities `SCMS.Domain` + Fluent API Configurations `SCMS.Data` + Initial Migration đầy đủ `btree_gist`, partial/functional unique, trigger, seed data roles/35 permissions/system_settings/Quản lý đầu tiên). Skill: `entity-framework-core`.
2. **Code Backend theo thứ tự:** Nền tảng (Identity, OTP, JWT, phân quyền, audit) → Flow 1 → 2 → 3 → 4 → 5 (giả lập).
3. **Duyệt dần Phụ lục E** khi code tới từng UC (đã chốt trước: UC04 Đăng xuất có hộp xác nhận).
4. **SRS tiếng Anh (khi cần):** tạo `docs/requirements/src-en/`, chạy `tools/build.py en` và `tools/build_docx.js en`.

## 8. File cũ ngoài thư mục

- `/home/camellya/HANDOFF.md` và `/home/camellya/SRS-Sports-Center.md` (v0.6), `/home/camellya/SRS-Sports-Center.v0.1.md`: bản cũ, chỉ để đối chiếu. Nguồn chuẩn bây giờ là `docs/` trong repo này. Thư mục `/home/camellya/SRS-SCMS/` là bản sao trước khi đưa vào repo.
- Bản Claude Docs viết dở (2 mục đầu) trên claude.ai đã bỏ, có thể xóa.
