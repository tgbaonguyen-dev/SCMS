# 03 · Test Suites

Suite dùng các domain nghiệp vụ và mã thật từ SRS. Tiền tố ca chỉ là ID nội bộ của bộ SQA. Các ca nhiều domain có một suite chủ trì. Bảng sau đây dùng để chọn đợt chạy và tra [Test Cases](04-TEST-CASES.md), [RTM](05-REQUIREMENTS-TRACEABILITY-MATRIX.md) và [Automation Backlog](06-AUTOMATION-COVERAGE-AND-BACKLOG.md).

| Suite | SRS / use case đại diện | Hành vi ưu tiên | API-SPEC | Ca |
|---|---|---|---|---|
| Authentication & Identity | UC01–UC06, UC08, UC09, UC12, UC18 | Đăng ký/OTP, phiên, đổi email, nhân sự và hồ sơ HLV | Auth, Identity, Public (§1–3) | [IDN-01](04-TEST-CASES.md#idn-01), [IDN-02](04-TEST-CASES.md#idn-02), [IDN-03](04-TEST-CASES.md#idn-03), [IDN-04](04-TEST-CASES.md#idn-04), [IDN-05](04-TEST-CASES.md#idn-05), [IDN-06](04-TEST-CASES.md#idn-06) |
| RBAC & Permissions | UC13, FR-1.8, NFR-16 | Quyền lõi, quyền phụ thuộc, bật/tắt tức thời và kiểm tra server | Identity (§3) | [RBAC-01](04-TEST-CASES.md#rbac-01) |
| Member Management | UC07, UC10, UC11, BR-13 | Hồ sơ, tra cứu, khóa và ghi lượt vào | Identity, Membership (§3–4) | [MEM-01](04-TEST-CASES.md#mem-01), [MEM-02](04-TEST-CASES.md#mem-02), [MEM-03](04-TEST-CASES.md#mem-03) |
| Membership Packages | UC14–UC16, FR-1.13, BR-10 | Gói đang bán, trần, hết hạn, gói nối tiếp và điều chỉnh | Membership (§4) | [MSP-01](04-TEST-CASES.md#msp-01), [MSP-02](04-TEST-CASES.md#msp-02), [MSP-03](04-TEST-CASES.md#msp-03), [MSP-04](04-TEST-CASES.md#msp-04) |
| Courses, Classes & Public Catalog | UC19, UC20, UC22–UC24 | Danh mục môn, khóa, lớp và lịch sử | Public, Catalog, Scheduling (§1, §5–6) | [CAT-01](04-TEST-CASES.md#cat-01), [CAT-02](04-TEST-CASES.md#cat-02) |
| Scheduling | UC23–UC26, UC29, UC30, UC32, BR-14, BR-15 | Lịch lặp, chặn phòng, lễ, giờ quy định và tranh chấp tài nguyên | Catalog, Scheduling (§5–6) | [SCHED-01](04-TEST-CASES.md#sched-01), [SCHED-02](04-TEST-CASES.md#sched-02), [SCHED-03](04-TEST-CASES.md#sched-03), [SCHED-04](04-TEST-CASES.md#sched-04) |
| Coach Assignment | UC31, UC34 | Đổi HLV, dạy thay, lịch và phạm vi dữ liệu | Scheduling (§6) | [COACH-01](04-TEST-CASES.md#coach-01), [COACH-02](04-TEST-CASES.md#coach-02) |
| Enrollment | UC27–UC29, UC32, UC33, BR-1–BR-7, BR-9 | Chiếm ghế, hủy, độc lập với gói và phương án khi hủy lớp | Scheduling, Enrollment (§6) | [ENR-01](04-TEST-CASES.md#enr-01), [ENR-02](04-TEST-CASES.md#enr-02), [ENR-03](04-TEST-CASES.md#enr-03) |
| Attendance & Session Results | UC42, UC43, BR-12 | Điểm danh, kết quả, chốt và đổi buổi | Training (§9) | [ATT-01](04-TEST-CASES.md#att-01), [ATT-02](04-TEST-CASES.md#att-02) |
| Training Plans, Progress & Reviews | UC44, UC45, UC47, UC48 | Kế hoạch, phiên bản, nhận xét và đánh giá | Training (§9) | [TRN-01](04-TEST-CASES.md#trn-01), [TRN-02](04-TEST-CASES.md#trn-02) |
| Body Metrics & Health | UC07, UC45, UC50, FR-4.8, NFR-21, NFR-22 | Chỉ số, PAR-Q+, quyền đọc/ghi và ranh giới 24 giờ | Training & Health (§9) | [HLT-01](04-TEST-CASES.md#hlt-01), [HLT-02](04-TEST-CASES.md#hlt-02), [HLT-03](04-TEST-CASES.md#hlt-03) |
| AI Recommendations | UC49, FR-5.1–FR-5.8, NFR-4 | Consent, payload, quota, trạng thái và áp dụng | AI (§10) | [AI-01](04-TEST-CASES.md#ai-01), [AI-02](04-TEST-CASES.md#ai-02), [AI-03](04-TEST-CASES.md#ai-03) |
| Payments & VietQR | UC35–UC37, BR-3, BR-4, BR-11 | QR, webhooks, đối soát, tiền mặt và tranh chấp | Billing (§7) | [PAY-01](04-TEST-CASES.md#pay-01), [PAY-02](04-TEST-CASES.md#pay-02), [PAY-03](04-TEST-CASES.md#pay-03), [PAY-04](04-TEST-CASES.md#pay-04), [PAY-05](04-TEST-CASES.md#pay-05), [PAY-06](04-TEST-CASES.md#pay-06) |
| Invoices & Adjustments | UC38, FR-3.7, FR-3.8, BR-8 | PDF, quyền, hủy/điều chỉnh và bất biến | Billing (§7) | [INV-01](04-TEST-CASES.md#inv-01) |
| Facilities & Equipment | UC21, FR-2.24, BR-14, BR-15 | Sức chứa, môn phù hợp và thiết bị theo phòng | Catalog (§5) | [FAC-01](04-TEST-CASES.md#fac-01) |
| Support Tickets | UC17, FR-1.14 | Vòng đời phiếu, phản hồi, phạm vi chủ và thiết bị | Support (§4) | [SUP-01](04-TEST-CASES.md#sup-01), [SUP-02](04-TEST-CASES.md#sup-02) |
| Notifications | UC29, UC46, FR-1.13, FR-2.17, NFR-18 | Inbox X01, lịch nhắc, kênh gửi và riêng tư | System, Training (§8–9) | [NTF-01](04-TEST-CASES.md#ntf-01), [NTF-02](04-TEST-CASES.md#ntf-02) |
| Reporting | UC39, FR-3.11 | Doanh thu, lớp, thành viên, điểm danh và xuất dữ liệu | Reporting (§8) | [REP-01](04-TEST-CASES.md#rep-01) |
| Audit | UC40, FR-3.12, NFR-3 | Tra cứu và nhật ký chỉ thêm | Audit (§8) | [AUD-01](04-TEST-CASES.md#aud-01) |
| System Settings | UC41, FR-2.9, NFR-6 | Cấu hình, rowVersion và giờ mở cửa | System (§8) | [SYS-01](04-TEST-CASES.md#sys-01) |
| Yêu cầu phi chức năng liên miền | NFR-8–NFR-13, NFR-19, NFR-20, NFR-24, NFR-25 | UI, khả năng tương thích, hiệu năng và môi trường demo | Quy ước API (§0) và SRS chương 3 | [NFR-01](04-TEST-CASES.md#nfr-01), [NFR-02](04-TEST-CASES.md#nfr-02), [NFR-03](04-TEST-CASES.md#nfr-03), [NFR-04](04-TEST-CASES.md#nfr-04) |

Các suite nghiệp vụ là nhóm thiết kế. Khi có automation browser, shared spec nằm trong `e2e/specs/` và suite Coach tích hợp nằm trong `e2e/specs/integration/`. Đọc mức kiểm tra và phạm vi assertion ở từng ca. [Cấu hình Playwright](../../e2e/playwright.config.ts)

## Đợt theo luồng

- **Nền tảng** · IDN, RBAC, MEM, AUD, SYS. Kiểm tra quyền phiên cũ trước khi phụ thuộc vào thao tác portal.
- **Bán hàng và lịch** · MSP, CAT, SCHED, COACH, ENR, PAY, INV, FAC. Chạy integration tranh chấp trước các hành trình browser ghi dữ liệu.
- **Vận hành và đào tạo** · ATT, TRN, HLT, AI, SUP, NTF, REP. Cô lập fixture theo ngày, trạng thái lớp và quyền đọc dữ liệu.
- **Phi chức năng** · NFR và các ca nhạy cảm của RBAC, HLT, PAY, AUD. Báo cáo riêng theo profile browser, năng lực môi trường, và từng nhà cung cấp.
