# 01 · Test Strategy

Áp dụng cho baseline nghiệp vụ `cddf7fb` và mã test `523be28`. Mục tiêu là bảo toàn sức chứa, quyền truy cập và sổ giao dịch, đồng thời xác minh các hành trình mà Học viên và nhân sự dùng hằng ngày. Các ngưỡng bên dưới lấy từ SRS hoặc được đánh dấu là cổng QA đề xuất. [Mốc nguồn](00-SQA-INDEX.md)

## Mục tiêu và ưu tiên

| Ưu tiên | Rủi ro và tiêu chí kiểm định | Ca đại diện |
|---|---|---|
| P0 | Phân quyền ở server, thu hồi phiên, dữ liệu sức khỏe/AI chỉ tới đúng đối tượng và payload đã ẩn danh | [RBAC-01](04-TEST-CASES.md#rbac-01), [IDN-02](04-TEST-CASES.md#idn-02), [HLT-01](04-TEST-CASES.md#hlt-01), [AI-01](04-TEST-CASES.md#ai-01) |
| P0 | PostgreSQL giữ đúng giới hạn ghế, lịch, gói và chuyển trạng thái dưới cạnh tranh | [ENR-01](04-TEST-CASES.md#enr-01), [SCHED-02](04-TEST-CASES.md#sched-02), [MSP-02](04-TEST-CASES.md#msp-02), [MSP-04](04-TEST-CASES.md#msp-04) |
| P0 | Chỉ một ghi nhận kinh tế cho mỗi khoản được công nhận. Hàng chờ xử lý và chứng từ giải thích được từng chuyển tiếp | [PAY-01](04-TEST-CASES.md#pay-01), [PAY-03](04-TEST-CASES.md#pay-03), [PAY-06](04-TEST-CASES.md#pay-06), [INV-01](04-TEST-CASES.md#inv-01) |
| P0/P1 | Giờ Việt Nam, ngưỡng hết hạn, cutoff điểm danh và dữ liệu báo cáo thống nhất ở API, UI và DB | [MSP-03](04-TEST-CASES.md#msp-03), [ATT-01](04-TEST-CASES.md#att-01), [REP-01](04-TEST-CASES.md#rep-01) |
| P1/P2 | Thao tác chính thực hiện được ở thiết bị áp dụng. Dùng NFR-19/20 cho p95 dưới 2 giây ở 50 người dùng và đơn cập nhật trong 10 giây từ lúc nhận webhook | [NFR-01](04-TEST-CASES.md#nfr-01), [NFR-02](04-TEST-CASES.md#nfr-02), [NFR-04](04-TEST-CASES.md#nfr-04) |

Chọn kiểm tra dương, âm, phân lớp tương đương, biên và chuyển trạng thái. Với phát sinh đồng thời, cần xác nhận cả HTTP và bản ghi đã commit, bao gồm số đơn, số ghế, side effects và giao dịch thua. Dùng hai request scope/kết nối riêng, tín hiệu đồng bộ tại điểm tranh chấp, rồi đọc kết quả bằng kết nối thứ ba.

## Tầng và cách thực hiện

| Tầng | Phạm vi | Ví dụ SCMS |
|---|---|---|
| Unit | Logic hoặc lớp dịch vụ dùng fake dependency, chạy nhanh và xác định | Validator, ISO lịch lặp, BMI/WHR, quota/mapping, thuật toán helper. |
| Component | Một component hoặc một phần ứng dụng dưới harness/TestServer. I/O ngoài phạm vi được stub | Browser harness Select/DatePicker trong `e2e/specs/helpers.spec.ts` dùng cấu hình Vite dành cho E2E. Browser với API bị intercept trong `member-qr.spec.ts` thuộc nhóm UI với mock. |
| Integration | Biên giữa module/adapter hoặc HTTP API và PostgreSQL thật. Test SQL fixture/guard là integration hạ tầng | Auth, Payment, Reporting, job, settings, constraint và concurrency. |
| E2E | Hành trình user qua browser, frontend, API và DB. Dịch vụ ngoại vi có thể dùng mock cô lập đã khai báo | Project Playwright `integration` kế thừa bộ Coach SCMS-78, chạy trên stack sở hữu. Shared spec có thể nối backend thật. Ghi rõ các đoạn dùng interception. |
| System/acceptance | Quan sát từ bên ngoài trên môi trường đại diện, hoặc kiểm thủ công cần thiết bị/PO | Hiệu năng, cross-browser, cấu hình HTTPS, QR sandbox, UX/bản in và xác nhận expected outcome. |

Automate ca lặp lại có oracle rõ và dữ liệu kiểm soát được. Dùng kiểm thủ công cho thiết bị/ngân hàng, đánh giá bố cục, nội dung PDF/email và quyết định nghiệp vụ. Regression theo thay đổi gồm unit và integration của module, smoke theo vai trò, rồi suite E2E theo rủi ro. Kiểm privacy qua response server ngay cả khi UI đã ẩn nút. [Test Cases](04-TEST-CASES.md)

## Môi trường, dữ liệu và isolation

Backend dùng .NET 10 và PostgreSQL 17 có `btree_gist`, schema v1.5. Browser dùng Chromium do Playwright quản lý trong npm project `e2e/`. Ứng dụng Vite dùng dependency của `frontend/`. Dùng schema riêng theo fixture cho backend integration và stack sở hữu theo run cho browser ghi dữ liệu. Dữ liệu giả, ID tra theo email/tên fixture, thời gian chốt theo `Asia/Ho_Chi_Minh`, số tiền VND nguyên, snapshot trước/sau. Tạo namespace/run ID riêng cho mail, upload, DB và queue. [Kế hoạch môi trường](02-TEST-PLAN.md)

Mỗi đợt chạy phải xác nhận revision, schema, dependency, URL loopback, DB marker và quyền sở hữu tiến trình trước mutation. Cấu hình gateway giả, Email Pickup, AI mock và tắt các job mặc định trong browser run. Bật job cần đo trên fixture chuyên biệt. Ẩn token, OTP và dữ liệu sức khỏe khỏi log bàn giao. Kiểm staging/sandbox nhà cung cấp khi có phê duyệt và không dùng dữ liệu thật.

## Quản lý lỗi và hồi quy

Mỗi lỗi ghi ca, revision, role/permission, fixture, expected/actual, artifact, severity, loại lỗi và owner đề xuất. Mức **Cao** gồm rò sức khỏe/quyền, sai sổ tiền hoặc phá tính toàn vẹn. Mức **Trung bình** gồm luồng chính hoặc môi trường kiểm thử bị chặn. Mức **Thấp** gồm sai chuẩn hiển thị hoặc vấn đề cục bộ. Chạy lại đúng ca xác nhận rồi mở rộng kiểm các nhánh cùng invariant. Với Oracle đang tranh luận, giữ bước tái hiện và chuyển PO/Leader chốt trước khi đổi kỳ vọng. [Defect Register](07-DEFECT-REGISTER.md)

## Entry, exit và CI

- **Entry** · đã pin revision ứng dụng và mã test, xác nhận API/schema/fixture, preflight đạt, actor/permission và mốc thời gian của ca có thể tái lập. Ca cần nhà cung cấp thật hoặc quyết định nghiệp vụ có approval/oracle riêng.
- **Exit đề xuất** · P0 trong phạm vi có bằng chứng PASS ở tầng yêu cầu hoặc quyết định miễn trừ ghi rõ rủi ro và người duyệt. Không còn lỗi Cao mở trong phạm vi phát hành. Skip, fail, blocked và kết quả thiếu bằng chứng phải được triage. Các mục NFR-19/20 và sandbox cần kết quả riêng hoặc phạm vi nghiệm thu được duyệt.
- CI hiện tại gồm backend format/build/test với PostgreSQL, frontend lint/build và kiểm docs. Hook pre-push dành cho thay đổi `e2e/**` gọi script lint và typecheck E2E. Trạng thái thực thi full E2E và rủi ro backend parallel nằm ở [Execution Report](08-TEST-EXECUTION-REPORT.md). Cổng đề xuất ở [Automation Backlog](06-AUTOMATION-COVERAGE-AND-BACKLOG.md).

## Vai trò

QA lập fixture, ghi bằng chứng và triage. Nguyễn Trần Gia Bảo phụ trách backend nghiệp vụ, DB và phối hợp SCMS-81. Nguyễn Huỳnh Đạt phụ trách backend auth/RBAC, jobs, thanh toán, báo cáo, audit/settings. Trương Đặng Thảo My phụ trách UI công khai/auth/Học viên. Lê Quang Hải phụ trách UI Lễ tân/HLV/Quản lý. Leader/PO duyệt oracle còn mở, phạm vi ngoại lệ và quyết định nghiệm thu. [HANDOFF](../HANDOFF.md)
