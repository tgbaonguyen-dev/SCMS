# 06 · Automation Coverage and Backlog

Inventory nguồn tại `523be28`. Phase 3 và bước tách npm project có số liệu độc lập. Lượt chạy và phạm vi đã đo ở [Execution Report](08-TEST-EXECUTION-REPORT.md). Các con số đếm tệp dùng để tìm vị trí triển khai.

## Inventory theo tầng

| Tầng | Inventory nguồn | Bằng chứng và phạm vi |
|---|---|---|
| Backend Unit | Trong 37 tệp `*Tests.cs` của project xUnit `backend/tests/SCMS.Tests`. Nhóm service dùng fake, validator, utility và model/config tests | `EnrollmentServiceTests`, `ClassServiceTests`, `TrainingCoreServiceTests`, `TrainingExtendedServiceTests`, `AppDbContextModelTests`, `PaymentGatewayTests`. Mock/fake chứng minh nhánh logic. |
| Component/HTTP không DB | Auth endpoint, middleware và health có test API mức host, tùy fixture. `e2e/specs/helpers.spec.ts` là browser harness của component Select/DatePicker (17 ca) và cần `e2e/vite.config.mjs`. `member-qr.spec.ts`, `vietqr-frame.spec.ts` và `audit-settings-prep.spec.ts` có response stub | Đọc fixture và `page.route` trước khi dùng làm bằng chứng. Không tìm thấy suite Vitest/RTL riêng trong inventory. `e2e/specs/integration/coach-date-utils.spec.ts` kiểm utility trong Playwright. |
| Integration backend | 13 tệp `*Tests.cs` có `PostgresFact`, gồm Auth/Identity, ControllerAuthorization, hardening, Payment/Exception/Maintenance/Settlement, Reporting, ScheduledOperations, ManagerAuditApi, SrsAlignmentAndUploads | Fixture kết nối DB test và schema tách riêng. Baseline báo 61 ca đánh dấu PostgresFact thực chạy. Có test PostgreSQL cho thu hồi phiên, webhook trùng, tiền bất thường, hết hạn gói, report và settings cạnh tranh. |
| E2E trình duyệt | 21 shared spec trong `e2e/specs/` và 16 spec trong `e2e/specs/integration/`, thêm `preflight.setup.ts`. Số file gồm utility/harness/stub đã nêu | `e2e/playwright.config.ts` có project `chromium`, cùng `integration` và `integration-preflight` trong owned run. Các spec browser live có API/DB thật, một số dùng interception để điều khiển lỗi hoặc độ trễ. Ma trận chuẩn hiện diện bằng các ca shared và suite Coach. |
| Hạ tầng automation | 10 tệp `*.test.mjs` dưới `e2e/lib/`. 9 tệp Node non-DB và 1 tệp SQL integration `e2e/lib/db/fixture-sql.test.mjs` | Phủ preflight, ngày VN, generator fixture, listener, ownership/cache, stack identity, phân loại spec và helper. `npm run test:infra` ghi 161/161 và `npm run test:infra:db` ghi 17/17 ở bước tách project. |

`e2e/helpers/write-specs.ts` khai báo **11 readOnly / 7 writes / 3 mixed** tại `523be28`. “ReadOnly” theo runner áp dụng cho dữ liệu nghiệp vụ, login vẫn có thể tạo refresh token. Writes bị loại khi chạy ngoài owned run, mixed dùng gate cho phần ghi. `npm run test:all` từ `e2e/` kết hợp shared và integration trên một stack sở hữu. Khi nghiệm thu đủ shared writes của SCMS-81, cần đối chiếu output của lượt chạy owned với số spec được discovery ở chế độ thường.

Cấu trúc runner, config, lockfile, fixture và mã hỗ trợ được mô tả trong [E2E README](../../e2e/README.md). Discovery tại bước tách project liệt kê 230 ca owned. Full E2E và integration runtime tại mốc `523be28` chưa chạy.

## Backlog theo thứ tự triển khai

| Ưu tiên | Hạng mục | Bằng chứng hiện có | Điều kiện hoàn thành đề xuất | Chủ đề xuất |
|---|---|---|---|---|
| P0 | [ENR-01](04-TEST-CASES.md#enr-01) last seat | Unit tạo enrollment free/paid, job nhả chỗ và test settlement đã có | Hai transaction bắt đầu trên cùng biên, với free/paid. Một winner, không ghi rác, không oversell ở DB. | Bảo |
| P0 | [SCHED-02](04-TEST-CASES.md#sched-02) phòng/HLV | Unit và browser preview/conflict có assertion. Không thấy hai transaction đồng thời trên exclusion constraint | Đối chứng cùng phòng, cùng HLV, slot liền và khác tài nguyên. Chứng minh constraint trên schema v1.5 và HTTP conflict. | Bảo |
| P0 | [PAY-03](04-TEST-CASES.md#pay-03), [PAY-06](04-TEST-CASES.md#pay-06) settlement | `PaymentSettlementPostgresTests` seed expired enrollment và kiểm eligibility. `ScheduledOperationsTests` có job nhả chỗ. Webhook lặp và tiền mặt có ca riêng | Nối expiry → tái chiếm ghế → webhook, thêm race B/webhook A. Kiểm race tiền mặt/QR cả hai thứ tự, một khoản được công nhận và một biên nhận gốc. | Đạt và Bảo |
| P0 | [MSP-02](04-TEST-CASES.md#msp-02), [MSP-03](04-TEST-CASES.md#msp-03), [MSP-04](04-TEST-CASES.md#msp-04) membership | `MembershipChangesActivateSuccessorsAndSuppressDuplicateReminders` chứng minh transition và nhắc lặp có PostgreSQL. `CashPaymentActivatesMembershipAndIssuesOneReceipt` có ghi thật | Thêm 180/181 ở purchase, hai request cùng Member và biên 00:00 VN. Kiểm gap/overlap gói, mail/inbox và trường hợp cộng bù vượt trần. | Bảo, Đạt cho jobs |
| P0 | [HLT-01](04-TEST-CASES.md#hlt-01), [HLT-02](04-TEST-CASES.md#hlt-02), [AI-01](04-TEST-CASES.md#ai-01) privacy | Có unit scope, E2E Coach/API spot checks, mock AI kiểm body metrics/consent | Integration data-driven cho vai trò, permissions thu hồi, route, owner, dạy thay ngày VN và 24 giờ. Kiểm trường vắng mặt trong serialization và request AI. Quyền ghi Manager chờ D05. | Bảo |
| P0 | [RBAC-01](04-TEST-CASES.md#rbac-01) và [INV-01](04-TEST-CASES.md#inv-01) / [AUD-01](04-TEST-CASES.md#aud-01) | `ControllerAuthorizationTests` và shared UI kiểm một số quyền. Có audit API và UX adjust | Bảng 35 quyền theo role/default/core/dependency, endpoint và phạm vi. Đặt receipt.void/print, health.record/view, message.email/send và schedule.view_all thành các tổ hợp rõ. Kiểm trigger append-only bằng role ứng dụng, và lý do/audit của void/adjust. | Đạt, Bảo review scope |
| P1 | Sửa shared theo SCMS-81 | Phase 3 shared 55/42/9, gồm 17 ca harness. Lỗi sidebar 390 px tái hiện ở bước tách project. Một số Select, DatePicker, heading, ErrorPage và layout còn chờ | Dùng helper hiện có, phân loại theo assertion. Chốt các lỗi sản phẩm/requirement trước khi chỉnh oracle. Đóng ma trận bốn cổng × ba viewport đã thống nhất. | Bảo phối hợp My/Hải |
| P1 | [NTF-02](04-TEST-CASES.md#ntf-02), [REP-01](04-TEST-CASES.md#rep-01), [NFR-02](04-TEST-CASES.md#nfr-02) | Job API và report aggregation có coverage. NFR-19/20 chưa có số đo | Đo retry email và phạm vi BTVN, đối chiếu export, lưu mẫu p95/latency và thống kê lỗi ở môi trường demo. | Đạt + QA |
| P2 | [NFR-03](04-TEST-CASES.md#nfr-03), [NFR-04](04-TEST-CASES.md#nfr-04) | Hiện chủ yếu Chromium và provider kiểm soát | Xác nhận demo HTTPS, cross-browser và sandbox có phê duyệt, xuất bằng chứng theo từng thiết bị/adapter. | Leader + QA |

## Bằng chứng RBAC

- `ControllerAuthorizationTests.ManagerCanReadChangeAndRestoreRolePermissions` kiểm 35 dòng của API, một số quyền lõi/sai vai trò/phụ thuộc, reset và audit. `DynamicRequirePermissionEnforcesAndInvalidatesCacheImmediately` dùng lại JWT đang hoạt động khi bật/tắt/reset quyền Coach và Receptionist. Ca mẫu bao gồm AI, lịch, điểm đánh giá, hồ sơ HLV, bán gói, cộng bù và phiếu hỗ trợ.
- `manager-permissions.spec.ts` và `dynamic-rbac-ui.spec.ts` xác minh một phần toggle, ẩn nút/menu và trang lỗi. Một số nhánh dùng response stub. Phạm vi đối tượng như roster khác lớp và dữ liệu sức khỏe phải kiểm qua API và DB với người dùng đúng/sai phạm vi.
- Để đóng ma trận, lập một hàng cho mỗi quyền và role hợp lệ, với mã endpoint, fixture đúng/sai phạm vi, trạng thái mặc định/lõi, tác vụ bật/tắt, phụ thuộc và expected 2xx/403 hoặc mã của phép kiểm scope. Đối chiếu đủ ba cặp cha/con trong SRS. Gate UI chỉ cần lấy mẫu thao tác chính để tránh lặp ma trận API. [Danh mục quyền](../requirements/src-vi/02f-quy-tac.md#danh-muc-quyen)

## Phối hợp SCMS-81

Phối hợp với Nguyễn Trần Gia Bảo về phạm vi shared E2E bốn vai trò × ba viewport và phân công từng spec trước khi làm SCMS-81. Phase 2 đã đổi tối thiểu `identity-staff-member-email.spec.ts` và thêm `helpers.spec.ts`. Bảo review hai thay đổi này và xác nhận owner của runner/helper. Chia các spec shared còn lại theo file, giữ project integration và backend integration trong backlog riêng. [Bằng chứng theo revision](08-TEST-EXECUTION-REPORT.md)

Ưu tiên shared `class-scheduling` vì lỗi đầu nhóm serial làm 9 ca không chạy. Sau đó áp dụng `chooseOption`, `pickDate`, `navEntry`, `expectErrorPage` cho assertion tương ứng ở closure, reception, RBAC, audit, public và member. Tách nhóm copy/locator, lỗi test, sản phẩm, hạ tầng và oracle chờ chốt. Dùng một lượt owned đầy đủ để đối chiếu tổng số, rồi ghi rõ một spec guard skip theo thiết kế hay bị bỏ trong đợt nghiệm thu.

## Cổng CI đề xuất

1. Giữ ba job hiện hành. Kiểm PostgreSQL thật trong backend suite và báo số ca PostgresFact chạy, tránh job xanh khi suite DB bị skip. Lưu TRX và metadata schema trong kênh kiểm thử. Xử lý race fixture D19 trước khi dùng backend parallel làm cổng ổn định.
2. Thêm cổng hạ tầng E2E gọn cho dependency/config/classification và unit/helper. `npm run test:infra:db` ở job PostgreSQL disposable. Đưa harness component vào job browser nhẹ khi có thể tái lập điều kiện.
3. Thí điểm Chromium smoke và P0 business journey trong owned stack, publish JSON/trace và kiểm skip bất ngờ. Đưa suite đã đo ổn định trên cấu trúc hiện hành vào gate blocking sau khi chốt ranh giới SCMS-81.
4. Chạy full shared + integration trên lịch CI đã thống nhất hoặc trước release. Báo từng project, assertion retry và sự khác biệt về discovery. p95, browser matrix và sandbox chạy ở pipeline riêng theo phê duyệt.

CI hiện hành chưa có job E2E. Hook pre-push cho `e2e/**` chỉ lint và typecheck qua script E2E. Bước tách project đã xác minh script khi chạy trực tiếp. [CI](../../.github/workflows/ci.yml) · [Lefthook](../../lefthook.yml) · [Hook script](../../scripts/hooks/check-e2e.sh)
