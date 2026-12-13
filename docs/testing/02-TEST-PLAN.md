# 02 · Test Plan

Kế hoạch thực thi cho 54 ca tại [Test Cases](04-TEST-CASES.md). Nguồn kỳ vọng là SRS, UC YAML, Business Rules, API-SPEC và ERD v1.5 tại `cddf7fb`. Test hiện hữu được đối chiếu trên `523be28`. Các lượt thực thi dùng revision được ghi trong từng run.

## Phạm vi

- **Trong phạm vi** · Public và bốn cổng. Xác thực/OTP, quyền, hồ sơ, gói/lượt vào, danh mục/lịch/phòng/HLV, đăng ký, thanh toán/biên nhận, đào tạo/sức khỏe/AI, hỗ trợ, thông báo, báo cáo, audit/settings. Danh mục và ca cụ thể ở [Test Suites](03-TEST-SUITES.md).
- **Ngoài phạm vi** · Flow 6 chatbot Học viên, đa trung tâm, tiền tệ khác VND, ví/số dư, chuyển tiền hoàn thật trong ứng dụng, chứng nhận bảo mật bên ngoài. Bài test vendor thật, HTTPS demo và tải thuộc đợt nghiệm thu riêng có môi trường và phê duyệt. Phiên soạn thảo không có đợt thực thi.

## Môi trường và fixture

| Profile | Điều kiện, fixture và bằng chứng |
|---|---|
| Unit/component | .NET SDK theo `backend/global.json`. Fake repositories cho logic backend. Harness dùng Chromium, cấu hình Vite E2E và Node 22.18 trở lên để nạp cấu hình TypeScript của frontend. Cài riêng dependency ứng dụng và bộ test. |
| Integration | PostgreSQL 17 riêng, `btree_gist` trong `public`, nạp schema v1.5 hoặc fixture tương đương tại revision đã pin. `SCMS_TEST_POSTGRES` chỉ trỏ DB test. Testcontainers/CI service hoặc container dùng một lần, role app tách role nạp schema. |
| Browser ghi dữ liệu | `e2e/runner.mjs` sở hữu API 5012, Vite 5173, DB disposable và manifest. Cổng trống, preflight đúng ownership, Chromium `vi-VN`, `Asia/Ho_Chi_Minh`. Tạo user/lớp/đơn riêng theo hành vi. Lượt có integration tuân thủ guard thời gian Việt Nam và ngân sách chạy. |
| Job và biên giờ | Clock/fixture điều khiển được trước/sau 00:00 VN, 23:59 cutoff, 48h/12h, 15 phút, 7/14 ngày và 180/181 ngày. Chỉ bật hoặc gọi job trong fixture chuyên biệt, xác minh replay và trạng thái DB. |
| Demo/NFR | Chrome, Edge, Firefox, Safari theo NFR-24 tại lúc nghiệm thu. Viewport đại diện 360/390, 768 và 1440. SCMS-81 chốt ma trận chính thức. Demo HTTPS và provider sandbox cần kế hoạch riêng, giao dịch giả và ngân sách được duyệt. |

Data pack dùng bốn vai trò (Manager, Receptionist, Coach, Member) và Guest, thêm Member thứ hai, HLV ngoài phạm vi, HLV dạy thay đúng/sai ngày, tài khoản đang khóa/chờ kích hoạt, các biến thể quyền cha/con. Có hai gói nối tiếp, lớp có phí và miễn phí, lớp còn một ghế, phòng/HLV tranh slot, đơn đã hủy/hết hạn và gia hạn bằng gói mới độc lập với luồng QR. PHI/PII đều giả. Lưu fixture key, thời gian, schema/run ID và các trạng thái DB tối thiểu trước/sau, rồi dọn tài nguyên do lượt chạy tạo.

### Entry points của E2E

Chạy các lệnh trong bảng từ `e2e/`. Cài dependency ứng dụng riêng bằng `npm ci` trong `frontend/`. Runner đối chiếu cả hai lockfile trước khi cấp phát tài nguyên. [Package scripts](../../e2e/package.json) · [Runner và điều kiện thực thi](../../e2e/README.md)

| Lệnh | Phạm vi |
|---|---|
| `npm ci` | Cài dependency của npm project E2E từ lockfile riêng |
| `npm test` | Chạy shared theo Playwright config. Spec ghi dữ liệu nghiệp vụ chỉ có trong owned run |
| `npm run test:all` | Chạy shared và integration trên cùng stack do runner sở hữu |
| `npm run test:integration` | Chạy integration và preflight trên stack do runner sở hữu |
| `npm run test:infra` | Hồi quy hạ tầng Node, không cần Docker |
| `npm run test:infra:db` | Hồi quy fixture PostgreSQL disposable, cần Docker |
| `npm run typecheck` | Kiểm kiểu trong npm project E2E |
| `npm run lint` | Lint npm project E2E |

**Harness Select/DatePicker** cần `e2e/vite.config.mjs`. Runner và Playwright `webServer` dùng cấu hình này. Nếu tự khởi động Vite cho shared, chạy `npx vite --config ../e2e/vite.config.mjs` từ `frontend/`. Vite khởi động bằng cấu hình ứng dụng mặc định trả 403 khi tải harness. Cấu hình E2E chỉ bổ sung quyền đọc `frontend/` và `e2e/helpers/harness/`, đồng thời dùng một bản React/React DOM chung. [Vite config](../../e2e/vite.config.mjs)

## Các đợt thực thi

1. **Preflight và smoke** · QA kiểm revision, dependencies, DB/marker, gateway/email/AI mock và quyền sở hữu. Chạy integration nền và smoke Public/Auth/bốn cổng trong đợt được phép. Nếu một lớp fixture không dựng được, đánh dấu chặn cho ca phụ thuộc.
2. **API và DB rủi ro cao** · Chủ module phối hợp QA chạy theo thứ tự identity/RBAC, gói/lịch/đăng ký, payment/invoice rồi Training/Health/AI. Dùng barrier cho race, kiểm commit, số bản ghi, audit và inbox. Các mục thiếu implementation dùng ca thiết kế làm acceptance specification.
3. **Browser regression** · Đi các luồng liên vai trò bằng stack sở hữu, tách lỗi UI, test và preflight. Giữ lại P0 tích hợp cần nhiều vai trò, chạy các suite thay đổi và ghi rõ spec bị loại hoặc serial cascading. Tổ chức shared suite cùng chủ SCMS-81.
4. **Nghiệm thu chuyên biệt** · Kiểm viewport/browsers, PDF/mail, p95 và webhook latency. Chạy kỳ vọng chưa thống nhất sau khi có quyết định, ghi bản chụp phạm vi và số đo demo riêng.

| Phụ thuộc/rủi ro | Chủ đề xuất và xử lý |
|---|---|
| Bootstrap, quyền ownership, lockfile, thời gian fixture | Chủ hạ tầng test + QA. Pin commit/seed, kiểm dependency, dùng marker và cửa sổ ngày VN. Giữ run directory và cleanup receipt. |
| Dữ liệu bền vững và tác động dịch vụ ngoài | QA + backend. Dùng DB sở hữu, email Pickup, mock gateway/AI, hạn chế egress. Kiểm diff fixture trước và sau, bỏ run nếu thấy cấu hình trỏ sang môi trường khác. |
| Shared Phase 3 có 42 fail và 9 không chạy | Bảo/SCMS-81 + FE phụ trách portal. Dùng helper hiện hữu và giữ lỗi sản phẩm, lỗi sidebar 390 px cùng các kỳ vọng đang tranh luận để triage. |
| Backend PostgreSQL fixture chạy song song | Chủ hạ tầng backend. Phase 3 tái hiện tranh chấp `CREATE EXTENSION`, kết quả 371/371 chỉ áp dụng cho lượt tuần tự. Theo dõi D19 trước khi dùng chạy song song làm cổng ổn định. |
| Race và privacy thiếu bằng chứng | Backend module + QA. Đóng ca P0 trong [Automation Backlog](06-AUTOMATION-COVERAGE-AND-BACKLOG.md). |
| Oracle và tiêu chí nghiệm thu chưa chốt | Leader/PO. Xác nhận D04–D07, D13/D14 và phạm vi R04 dưới 3 click. Ghi rõ bước bắt đầu, kết thúc và thao tác được tính nếu nghiệm thu tiêu chí này. |
| Vendor và tải | Đạt + QA + Leader. Chốt môi trường, workload mix, danh sách browser, ngân sách/thông tin sandbox và khung thời gian. |

## Nghiệm thu và báo cáo

- Áp dụng exit criteria của [Test Strategy](01-TEST-STRATEGY.md). Chấp nhận một ca khi đã chạy biến thể bắt buộc, expected đủ rõ, có artifact và target revision. Với regression trên hai tầng, ghi kết quả ở từng tầng.
- Mỗi run báo revision app/test, UTC+7, runner/fixture, trigger, pass/fail/skip/not run/flaky, chỉ số hoặc lỗi, nguyên nhân đã biết, tình trạng cleanup và người review. Giữ TRX/JSON/trace/screenshot/log trong kênh lưu trữ kiểm thử riêng. Hồ sơ công bố chỉ chứa số liệu tổng hợp đã làm sạch. Một ca bị chặn do môi trường hay chuỗi serial giữ nguyên trạng thái và nêu nguyên nhân.
- Deliverables gồm index, strategy, plan, suites, cases, RTM, automation backlog, defect register và execution report. Cập nhật ca/RTM khi assertion thay đổi, ghi mọi lượt mới vào [Execution Report](08-TEST-EXECUTION-REPORT.md).
