# 04 · Test Cases

54 ca thiết kế trên SRS/API/ERD `cddf7fb` và mã test `523be28`. Tất cả đang **Chưa chạy trong phiên SQA**. Trạng thái bằng chứng tĩnh ở [RTM](05-REQUIREMENTS-TRACEABILITY-MATRIX.md) và số liệu lịch sử ở [Execution Report](08-TEST-EXECUTION-REPORT.md).

**Chuẩn bị chung.** Tạo fixture giả với ID động, khóa nghiệp vụ ổn định, thời gian có offset VN và ngân sách mỗi worker riêng theo [Test Plan](02-TEST-PLAN.md). Mỗi biến thể có dữ liệu độc lập trừ khi bước ghi rõ đọc lại cùng giao dịch. Request/response dùng [API-SPEC](../design/API-SPEC.md), hợp đồng của UC theo [UC YAML](../requirements/src-vi/uc/).

**Đọc bằng chứng.** `B:` trỏ tới `backend/tests/SCMS.Tests/`, `E:` trỏ tới `e2e/specs/` tại `523be28`. Tham chiếu cấp tệp là một kiểm tra liên quan cần đối chiếu assertion. Tách phần kỳ vọng còn chờ PO/Leader ở [Defect Register](07-DEFECT-REGISTER.md).

**Thực thi.** Mỗi ca ghi ID biến thể, revision, fixture/run ID, expected/actual, trạng thái và artifact. Với test nhiều tầng, đánh dấu kết quả riêng từng tầng. `P0` ưu tiên chặn nghiệm thu cho rủi ro nêu trong kế hoạch, `P1` hồi quy chính, `P2` phạm vi mở rộng đã xác định.

## Mục lục ca kiểm thử

- Authentication & Identity · [IDN-01](#idn-01), [IDN-02](#idn-02), [IDN-03](#idn-03), [IDN-04](#idn-04), [IDN-05](#idn-05), [IDN-06](#idn-06)
- RBAC & Permissions · [RBAC-01](#rbac-01)
- Member Management · [MEM-01](#mem-01), [MEM-02](#mem-02), [MEM-03](#mem-03)
- Membership Packages · [MSP-01](#msp-01), [MSP-02](#msp-02), [MSP-03](#msp-03), [MSP-04](#msp-04)
- Courses, Classes & Public Catalog · [CAT-01](#cat-01), [CAT-02](#cat-02)
- Scheduling · [SCHED-01](#sched-01), [SCHED-02](#sched-02), [SCHED-03](#sched-03), [SCHED-04](#sched-04)
- Coach Assignment · [COACH-01](#coach-01), [COACH-02](#coach-02)
- Enrollment · [ENR-01](#enr-01), [ENR-02](#enr-02), [ENR-03](#enr-03)
- Attendance & Session Results · [ATT-01](#att-01), [ATT-02](#att-02)
- Training Plans, Progress & Reviews · [TRN-01](#trn-01), [TRN-02](#trn-02)
- Body Metrics & Health · [HLT-01](#hlt-01), [HLT-02](#hlt-02), [HLT-03](#hlt-03)
- AI Recommendations · [AI-01](#ai-01), [AI-02](#ai-02), [AI-03](#ai-03)
- Payments & VietQR · [PAY-01](#pay-01), [PAY-02](#pay-02), [PAY-03](#pay-03), [PAY-04](#pay-04), [PAY-05](#pay-05), [PAY-06](#pay-06)
- Invoices & Adjustments · [INV-01](#inv-01)
- Facilities & Equipment · [FAC-01](#fac-01)
- Support Tickets · [SUP-01](#sup-01), [SUP-02](#sup-02)
- Notifications · [NTF-01](#ntf-01), [NTF-02](#ntf-02)
- Reporting · [REP-01](#rep-01)
- Audit · [AUD-01](#aud-01)
- System Settings · [SYS-01](#sys-01)
- Yêu cầu phi chức năng liên miền · [NFR-01](#nfr-01), [NFR-02](#nfr-02), [NFR-03](#nfr-03), [NFR-04](#nfr-04)

## Authentication & Identity

<a id="idn-01"></a>
### IDN-01 · Đăng ký, OTP lỗi và giới hạn

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.1`, `FR-1.3`, `NFR-15` / `UC01`, `UC03`, `UC05` / — |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Pickup riêng, đồng hồ kiểm soát, hai email test. |
| Dữ liệu | OTP sai 5 lần, mã đã thay hoặc quá 5 phút, mã mới đúng, email chưa đăng ký. |
| Các bước | Gửi mã, thử mã cũ/hết hạn/sai trên fixture riêng. Dùng mã mới đăng ký rồi dùng lại proof. So sánh phản hồi quên mật khẩu cho email có và chưa có tài khoản. |
| Kỳ vọng | Mã sai lần thứ 5 bị vô hiệu, mã cũ/hết hạn bị từ chối, proof dùng một lần. Chỉ một tài khoản được tạo. Phản hồi yêu cầu reset không tiết lộ email tồn tại. |
| Khả năng tự động hóa | Chạy lại qua API. Bổ sung rate limit webhook và biên resend 60 giây. |
| Test hiện có | [`B:AuthPostgresTests.cs#RegistrationVerifiesEmailAndConsumesProofOnlyOnce`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs), [`B:AuthPostgresTests.cs#WrongOtpCountsDownAndFifthFailureInvalidatesCode`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs), [`B:AuthPostgresTests.cs#ExpiredAndReplacedOtpCannotBeUsed`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs), [`B:AuthPostgresTests.cs#RecoveryReturnsTheSameSendResponseForUnknownAndRegisteredEmails`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="idn-02"></a>
### IDN-02 · Thu hồi đúng phiên

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.21`, `FR-1.22`, `NFR-14` / `UC03`, `UC04`, `UC05`, `UC06` / — |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Một Học viên đăng nhập từ hai client. |
| Dữ liệu | Refresh token của A và B, mật khẩu cũ và mới. |
| Các bước | Refresh A rồi đăng xuất A, gọi API bảo vệ và refresh ở cả hai client. Đăng nhập A lại, đổi mật khẩu từ B rồi thử phiên A cũ. Reset mật khẩu và thử phiên trước reset. |
| Kỳ vọng | Refresh xoay token. Logout thu hồi riêng A. Đổi mật khẩu thu hồi phiên khác và reset thu hồi các phiên cũ theo UC05. Mật khẩu mới đăng nhập được. |
| Khả năng tự động hóa | Giữ API/PostgreSQL. |
| Test hiện có | [`B:AuthPostgresTests.cs#RefreshRotatesAndLogoutRevokesOnlyTheCurrentSession`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs), [`B:AuthPostgresTests.cs#ChangeThenResetPasswordRevokesTheRequiredSessions`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Có test hiện hữu. |

<a id="idn-03"></a>
### IDN-03 · Đăng ký hộ và kích hoạt

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.2`, `FR-1.5` / `UC02`, `UC09` / — |
| Ưu tiên / mức | P1 / Integration |
| Điều kiện trước | Lễ tân có member.register, email chưa dùng. |
| Dữ liệu | Học viên 15 tuổi, có và thiếu người liên hệ khẩn cấp. |
| Các bước | Đăng ký hai biến thể. Với biến thể hợp lệ thử đăng nhập trước khi kích hoạt, lấy OTP Pickup rồi hoàn tất và đọc hồ sơ. |
| Kỳ vọng | Thiếu liên hệ bị từ chối. Hồ sơ hợp lệ là Chưa kích hoạt, sau OTP đăng nhập được. Hồ sơ do Lễ tân tạo được bảo toàn và phiên Lễ tân không đổi. |
| Khả năng tự động hóa | Giữ API. Thêm E2E A03/R03 sau ổn định. |
| Test hiện có | [`B:AuthPostgresTests.cs#DeskRegistrationCreatesAPendingMemberWhoCanActivateWithoutChangingTheReceptionistSession`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs), [`B:AuthPostgresTests.cs#DeskRegistrationAllowsManagerAndRequiresEmergencyContactForMinors`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="idn-04"></a>
### IDN-04 · Đổi email và thu hồi phiên

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.18`, `NFR-14` / `UC08` / — |
| Ưu tiên / mức | P0 / Integration + E2E |
| Điều kiện trước | Hai phiên Học viên, Lễ tân có member.change_email, Pickup sở hữu. |
| Dữ liệu | Email mới trống trên hệ thống, một email đã dùng, OTP của email mới. |
| Các bước | Tự đổi email bằng mật khẩu hiện tại và OTP của Học viên. Thử email đã dùng, OTP sai và token trước đổi. Lặp qua R02 cho một tài khoản Chưa kích hoạt khác với lý do. |
| Kỳ vọng | OTP đến địa chỉ mới. Email trùng hoặc OTP sai không đổi dữ liệu. Email mới đăng nhập được, phiên Học viên cũ bị thu hồi, lịch sử có audit. Đổi hộ giữ đúng trạng thái Chưa kích hoạt. |
| Khả năng tự động hóa | Giữ integration và dùng đúng mailbox của lượt chạy E2E. |
| Test hiện có | [`B:IdentityManagementAndChangeEmailTests.cs`](../../backend/tests/SCMS.Tests/IdentityManagementAndChangeEmailTests.cs), [`E:identity-staff-member-email.spec.ts`](../../e2e/specs/identity-staff-member-email.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="idn-05"></a>
### IDN-05 · Tài khoản nhân sự và hợp đồng khóa HLV

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.7` / `UC03`, `UC12`, `UC31` / — |
| Ưu tiên / mức | P1 / Integration |
| Điều kiện trước | Quản lý có tài khoản đang hoạt động. Có HLV đang được gán buổi tương lai. |
| Dữ liệu | Mật khẩu tạm, tài khoản tự khóa, HLV có một buổi sắp tới. |
| Các bước | Tạo HLV, đăng nhập bằng mật khẩu tạm rồi thử API nghiệp vụ trước/sau đổi. Thử tự khóa và khóa HLV còn lịch qua API. |
| Kỳ vọng | Mật khẩu tạm chỉ cho luồng đổi. Tự khóa bị chặn. Khóa HLV còn lịch trả 409 COACH_HAS_UPCOMING_SESSIONS và danh sách upcomingSessions theo API-SPEC, tài khoản vẫn hoạt động. |
| Khả năng tự động hóa | Bổ sung kiểm tra payload và việc bảo toàn Quản lý cuối. |
| Test hiện có | [`B:AuthPostgresTests.cs#TemporaryStaffPasswordPermitsChangeButBlocksOrdinaryAuthenticatedCalls`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs), [`B:IdentityManagementAndChangeEmailTests.cs`](../../backend/tests/SCMS.Tests/IdentityManagementAndChangeEmailTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="idn-06"></a>
### IDN-06 · Hồ sơ HLV công khai và ngưỡng đánh giá

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.19` / `UC18`, `UC19`, `UC48` / — |
| Ưu tiên / mức | P2 / E2E |
| Điều kiện trước | HLV chủ hồ sơ, HLV khác và Quản lý. Bản ghi đánh giá tổng hợp độc lập. |
| Dữ liệu | Hồ sơ ở 2 rồi 3 đánh giá, bio hợp lệ. |
| Các bước | Chủ hồ sơ cập nhật bio, HLV khác thử sửa cùng ID, Quản lý cập nhật. Đọc P05 trước và sau ngưỡng. |
| Kỳ vọng | Chủ hồ sơ và Quản lý sửa được theo quyền, HLV khác bị từ chối. Khách thấy bio đã cập nhật và điểm trung bình xuất hiện từ 3 đánh giá. |
| Khả năng tự động hóa | Bổ sung kiểm tra P05 ở biên 2/3. |
| Test hiện có | [`E:integration/coach-profile.spec.ts`](../../e2e/specs/integration/coach-profile.spec.ts), [`E:integration/coach-class-detail.spec.ts`](../../e2e/specs/integration/coach-class-detail.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## RBAC & Permissions

<a id="rbac-01"></a>
### RBAC-01 · Ma trận quyền, phụ thuộc và hiệu lực ngay

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.8`, `NFR-1`, `NFR-10`, `NFR-16` / `UC13` / — |
| Ưu tiên / mức | P0 / Integration + E2E |
| Điều kiện trước | Snapshot ma trận trước test. Quản lý và hai phiên Coach/Reception đã đăng nhập. |
| Dữ liệu | 35 mã quyền. Mẫu receipt.print/receipt.void, health.view/health.record, message.send/message.email và attendance.own. |
| Các bước | Đối chiếu mã và mặc định với SRS. Bật quyền con rồi tắt cha trên G04. Gọi PUT API với danh sách con thiếu cha, rồi thử tắt lõi, cấp sai vai trò và đổi role cố định. Gọi trực tiếp endpoint đã bị thu quyền bằng phiên cũ, kiểm UI, audit rồi reset mặc định. |
| Kỳ vọng | G04 bật cha khi bật con và tắt con khi tắt cha. API từ chối danh sách con thiếu cha và giữ nguyên quyền lõi/cố định. Role ngoài phạm vi bị từ chối. API trả 403 ngay sau thu quyền và UI ẩn tác vụ. Mặc định và audit khớp. |
| Khả năng tự động hóa | Data-driven trên API cho toàn ma trận, browser lấy mẫu thao tác chính. |
| Test hiện có | [`B:ControllerAuthorizationTests.cs#ManagerCanReadChangeAndRestoreRolePermissions`](../../backend/tests/SCMS.Tests/ControllerAuthorizationTests.cs), [`B:ControllerAuthorizationTests.cs#DynamicRequirePermissionEnforcesAndInvalidatesCacheImmediately`](../../backend/tests/SCMS.Tests/ControllerAuthorizationTests.cs), [`E:manager-permissions.spec.ts`](../../e2e/specs/manager-permissions.spec.ts), [`E:dynamic-rbac-ui.spec.ts`](../../e2e/specs/dynamic-rbac-ui.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Member Management

<a id="mem-01"></a>
### MEM-01 · Tra cứu và ghi lượt vào mọi trạng thái gói

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.11`, `FR-1.17` / `UC10` / `BR-13` |
| Ưu tiên / mức | P1 / Integration |
| Điều kiện trước | Lễ tân có member.view/checkin.create, hai hồ sơ ở hai tình trạng gói. |
| Dữ liệu | Email, SĐT, mã thành viên, tên. Một gói hết hạn và một hồ sơ không có gói. |
| Các bước | Tìm theo từng khóa, đối chiếu thông tin hồ sơ và ghi lượt vào mỗi hồ sơ. Đọc lại lịch sử và trạng thái gói. |
| Kỳ vọng | Đúng hồ sơ, gói/lớp hiển thị đúng. Mỗi thao tác tạo một lượt có thời điểm và người ghi. Gói không đổi, không phát sinh giờ ra. |
| Khả năng tự động hóa | Thêm API cho đủ khóa tìm và các trạng thái gói. |
| Test hiện có | [`B:AuthPostgresTests.cs#MemberDirectoryFiltersPendingMembersAndDeskCanSellBeforeActivation`](../../backend/tests/SCMS.Tests/AuthPostgresTests.cs), [`E:reception-r10-r01.spec.ts`](../../e2e/specs/reception-r10-r01.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="mem-02"></a>
### MEM-02 · Khóa Học viên giữ nguyên giao dịch

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.15`, `NFR-14` / `UC11` / — |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Học viên có phiên, gói/đăng ký đã trả. Quản lý và Lễ tân chưa có member.lock. |
| Dữ liệu | Lý do hợp lệ, fixture thanh toán đã chốt. |
| Các bước | Lễ tân thử khóa. Quản lý khóa, thử đăng nhập và token cũ. So sánh gói/lớp trước sau. Mở khóa và xem audit. |
| Kỳ vọng | Lễ tân nhận 403. Phiên và login bị chặn trong lúc khóa. Gói và lớp đã trả nguyên trạng. Mở khóa đăng nhập được, audit có lý do. |
| Khả năng tự động hóa | Thêm invariants cho các bản ghi đã trả. |
| Test hiện có | [`B:IdentityManagementAndChangeEmailTests.cs`](../../backend/tests/SCMS.Tests/IdentityManagementAndChangeEmailTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="mem-03"></a>
### MEM-03 · Hồ sơ, đồng ý AI và PAR-Q+ tùy chọn

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.4`, `FR-1.5`, `FR-1.6`, `FR-1.24` / `UC07` / — |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | Hai Học viên, một HLV phụ trách. Học viên có lớp mở để đăng ký. |
| Dữ liệu | Có/không SĐT, tuổi 15 và 16, một mục PAR-Q+ Có, consent bật/tắt. |
| Các bước | Lưu hồ sơ bỏ trống SĐT, lần lượt gửi dữ liệu dưới 16 thiếu/có liên hệ khẩn cấp. Lưu PAR-Q+ và đổi consent. Xem cảnh báo HLV rồi đăng ký lớp. |
| Kỳ vọng | SĐT có thể trống, dưới 16 cần liên hệ khẩn cấp. Hồ sơ lưu đúng lựa chọn, HLV phụ trách thấy cảnh báo, đăng ký lớp vẫn được phép. |
| Khả năng tự động hóa | Bổ sung tổ hợp dưới 16, consent và đăng ký với cảnh báo. |
| Test hiện có | [`B:PublicAndProfileServiceTests.cs`](../../backend/tests/SCMS.Tests/PublicAndProfileServiceTests.cs), [`E:member-portal-polish.spec.ts`](../../e2e/specs/member-portal-polish.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Membership Packages

<a id="msp-01"></a>
### MSP-01 · Danh mục gói và lịch sử sau xóa mềm

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.9` / `UC14` / — |
| Ưu tiên / mức | P1 / Unit + Integration |
| Điều kiện trước | Có Quản lý, Học viên và gói đã có giao dịch. |
| Dữ liệu | Tên/giá/thời hạn hợp lệ, trạng thái Đang bán/Ngừng bán. |
| Các bước | Tạo và sửa gói, ngừng bán hoặc xóa mềm. Đọc P04 và lịch sử của người mua. Thử tạo/sửa bằng Học viên. |
| Kỳ vọng | P04 chỉ liệt kê gói đang bán. Học viên không được ghi, lịch sử mua đã có vẫn truy xuất được. |
| Khả năng tự động hóa | Bổ sung API+DB cho lịch sử gói bị xóa mềm. |
| Test hiện có | [`B:MembershipPlanServiceTests.cs`](../../backend/tests/SCMS.Tests/MembershipPlanServiceTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="msp-02"></a>
### MSP-02 · Biên 180 ngày và cộng bù

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.10`, `FR-1.12`, `FR-1.16` / `UC15`, `UC16`, `UC36` / `BR-1`, `BR-10` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Ngày VN cố định, fixture gói còn hiệu lực và gói kế tiếp. Có Quản lý và Lễ tân không có membership.adjust. |
| Dữ liệu | Hai phương án cho trần 180 và 181 ngày theo công thức UC15, cộng bù 1 ngày và lý do. |
| Các bước | Preview rồi mua trên hai fixture độc lập. Thử Học viên mua bằng tiền mặt. Với thành viên đang chạm trần, thử Lễ tân không quyền rồi Quản lý cộng bù hợp lệ. |
| Kỳ vọng | Cho tạo đơn ở 180, chặn ở 181 và không tạo bản ghi phụ. Học viên chỉ QR. Cộng bù có quyền được vượt trần, có audit. Gói nối tiếp bắt đầu ngay sau gói cũ. |
| Khả năng tự động hóa | Thêm biên và purchase thật trên PostgreSQL. |
| Test hiện có | [`B:MembershipAndSupportServiceTests.cs`](../../backend/tests/SCMS.Tests/MembershipAndSupportServiceTests.cs), [`B:PaymentPostgresTests.cs#CashPaymentActivatesMembershipAndIssuesOneReceipt`](../../backend/tests/SCMS.Tests/PaymentPostgresTests.cs), [`E:reception-r10-r01.spec.ts`](../../e2e/specs/reception-r10-r01.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="msp-03"></a>
### MSP-03 · Hết hạn gói, kích hoạt kế tiếp và nhắc đúng người

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.12`, `FR-1.13` / `UC15` / `BR-10` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Có job scope riêng, ngày VN xác định, Pickup test. |
| Dữ liệu | A hết hạn hôm qua và có gói bắt đầu hôm nay. B còn 7 ngày và có gói nối tiếp. C còn 7 ngày và không có gói nối tiếp. |
| Các bước | Gọi AdvanceMemberships rồi chạy hai lượt RemindMemberships cạnh tranh. Đọc trạng thái, thông báo và email. Lặp trên mốc 23:59/00:00 VN bằng clock hoặc fixture được kiểm soát. |
| Kỳ vọng | A có đúng một gói hiệu lực, gói cũ Hết hạn. C nhận đúng một nhắc mỗi kênh. B không nhận. Không chuyển ngày sớm theo UTC. |
| Khả năng tự động hóa | Thêm ranh giới ngày và trigger thật khi cần. |
| Test hiện có | [`B:ScheduledOperationsTests.cs#MembershipChangesActivateSuccessorsAndSuppressDuplicateReminders`](../../backend/tests/SCMS.Tests/ScheduledOperationsTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="msp-04"></a>
### MSP-04 · Hai yêu cầu mua cùng một Học viên

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.10`, `FR-1.12`, `NFR-2` / `UC15` / `BR-10` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Hai request scope/DB connection, không có đơn mua gói chờ. |
| Dữ liệu | Một Học viên, hai request mua hợp lệ cho cùng thời điểm. |
| Các bước | Đồng bộ trước điểm tranh chấp, gửi hai yêu cầu purchase. Đọc đơn/gói từ connection thứ ba. Lặp với request đầu bị hủy hoặc hết hạn trước khi thử mua lại. |
| Kỳ vọng | Chỉ một đơn và một gói Chờ thanh toán. Yêu cầu còn lại bị chặn theo UC15. Hủy/hết hạn xong có thể mua lại mà không sinh gói rác. |
| Khả năng tự động hóa | Tự động hóa bằng PostgreSQL và barrier, dùng nhánh hủy/hết hạn làm đối chứng. |
| Test hiện có | — |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Chưa có test. |


## Courses, Classes & Public Catalog

<a id="cat-01"></a>
### CAT-01 · Vòng đời môn và khóa học

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.1`, `FR-2.18`, `FR-2.19` / `UC20`, `UC22` / — |
| Ưu tiên / mức | P1 / Unit + Integration |
| Điều kiện trước | Quản lý, khóa A chưa có lớp, B có lớp OPEN, C có lớp lịch sử. |
| Dữ liệu | Tên có khác hoa/thường và khoảng trắng, standardSessions hợp lệ. |
| Các bước | Tạo môn và khóa. Thử trùng tên môn, sửa B, xóa C, chuyển C Ngừng mở và xóa A. |
| Kỳ vọng | Trùng tên bị từ chối. B trả 409 khi sửa, C giữ lịch sử và chỉ ngừng mở, A có thể xóa theo API-SPEC. |
| Khả năng tự động hóa | Bổ sung unique index và historical read trên PostgreSQL. |
| Test hiện có | [`B:SportServiceTests.cs`](../../backend/tests/SCMS.Tests/SportServiceTests.cs), [`B:CourseServiceTests.cs`](../../backend/tests/SCMS.Tests/CourseServiceTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="cat-02"></a>
### CAT-02 · Danh mục công khai và nhãn chỗ trống

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.20`, `FR-2.10` / `UC19` / — |
| Ưu tiên / mức | P1 / E2E |
| Điều kiện trước | Khách chưa đăng nhập. Có lớp mở và lớp nháp. |
| Dữ liệu | Ba lớp tối đa 10 người, còn 3/2/0 chỗ. Các bộ lọc công khai có dữ liệu. |
| Các bước | Vào P02 lọc theo môn/khóa/cấp/ngày, mở P03. Thử đăng ký lớp đầy, mua gói hoặc đăng ký lớp còn chỗ khi chưa đăng nhập. |
| Kỳ vọng | Hiển thị đúng lớp mở, 2 chỗ báo Sắp đầy, 0 báo Đã đầy. Khách cần đăng nhập trước mua/đăng ký, lớp đầy không tiếp nhận. |
| Khả năng tự động hóa | Thêm dữ liệu biên 20% và giao diện mobile. |
| Test hiện có | [`B:PublicAndProfileServiceTests.cs`](../../backend/tests/SCMS.Tests/PublicAndProfileServiceTests.cs), [`E:public-auth-shared.spec.ts`](../../e2e/specs/public-auth-shared.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Scheduling

<a id="sched-01"></a>
### SCHED-01 · Sinh đủ buổi qua ngày lễ và mở lớp

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.3`, `FR-2.4`, `FR-2.8`, `FR-2.16` / `UC23`, `UC24`, `UC26` / `BR-14`, `BR-15` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Quản lý, khóa chuẩn 3 buổi, 1 ngày lễ trùng lịch. |
| Dữ liệu | Phòng phù hợp đủ chỗ, phòng sai môn, phòng ngừng, phòng sức chứa thấp. Quy tắc ngày ISO 1/3/5. |
| Các bước | Lấy phòng đủ điều kiện, preview, tạo lớp, đối chiếu lịch với preview. Mở lớp, thử đổi giá/giảm sĩ số rồi thử tăng trong giới hạn phòng. |
| Kỳ vọng | Chỉ phòng phù hợp hoạt động đủ chỗ được chọn, lịch bỏ ngày lễ và có 3 buổi, ngày kết thúc là buổi cuối. OPEN chặn đổi giá/giảm sĩ số, tăng hợp lệ được lưu. |
| Khả năng tự động hóa | Giữ unit cho lịch ISO, bổ sung xác nhận DB lớp/buổi cùng giao dịch. |
| Test hiện có | [`B:ClassServiceTests.cs#GenerateSlotsSkipsHolidayAndFollowsIsoDaysOfWeek`](../../backend/tests/SCMS.Tests/ClassServiceTests.cs), [`E:class-scheduling.spec.ts`](../../e2e/specs/class-scheduling.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="sched-02"></a>
### SCHED-02 · Xung đột phòng hoặc HLV dưới tải đồng thời

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.5`, `NFR-2` / `UC23`, `UC24`, `UC30`, `UC31` / — |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Hai client Quản lý ở hai request scope. Các buổi đủ điều kiện tham gia exclusion constraint. |
| Dữ liệu | Ma trận cùng phòng/khác HLV, khác phòng/cùng HLV, hai slot tiếp giáp và đối chứng khác phòng/khác HLV. |
| Các bước | Cho hai thao tác ghi đồng thời qua API sau cùng preview sạch, đồng bộ trước ghi. Lặp trên từng nhánh, kiểm sessions và các side effects bằng connection thứ ba. |
| Kỳ vọng | Với hai slot giao nhau có tài nguyên chung, tối đa một lượt thành công. Lượt thua nhận lỗi xung đột có kiểm soát, không còn hàng dở hoặc thông báo bên thua. Hai slot tiếp giáp/độc lập đều ghi được. |
| Khả năng tự động hóa | Ưu tiên API/PostgreSQL, kiểm trực tiếp exclusion constraint và mapping lỗi. |
| Test hiện có | — |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Chưa có test. |

<a id="sched-03"></a>
### SCHED-03 · Chặn phòng, thêm ngày lễ và xử lý buổi

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.6`, `FR-2.7`, `FR-2.8`, `FR-2.14` / `UC25`, `UC26`, `UC30` / `BR-14`, `BR-15` |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | Lớp có buổi bị ảnh hưởng, một buổi trên và một buổi dưới 12 giờ trước giờ bắt đầu. |
| Dữ liệu | Phòng thay đúng môn/đủ chỗ, phòng sai môn hoặc thiếu chỗ, lý do khẩn cấp. |
| Các bước | Preview và lưu chặn/ngày lễ, xử lý đổi phòng hoặc hủy, dời một buổi ngày lễ xuống cuối khóa. Thử dưới 12 giờ có/không khẩn cấp, gồm phòng không đạt và slot đang xung đột. Gỡ chặn và đọc lại lịch/inbox. |
| Kỳ vọng | Danh sách bị ảnh hưởng đúng. Khẩn cấp có lý do có thể vượt ngưỡng giờ, sức chứa hoặc sai môn, còn lịch trùng/phòng bị chặn vẫn bị từ chối theo UC30. Dời xuống cuối giữ số buổi, buổi đã hủy không tự phục hồi, audit/thông báo phản ánh thay đổi. |
| Khả năng tự động hóa | Giữ kiểm tra UX, thêm transaction và ranh giới cutoff. |
| Test hiện có | [`B:ClosureServiceTests.cs`](../../backend/tests/SCMS.Tests/ClosureServiceTests.cs), [`B:SessionServiceTests.cs`](../../backend/tests/SCMS.Tests/SessionServiceTests.cs), [`E:closures-g13-g14.spec.ts`](../../e2e/specs/closures-g13-g14.spec.ts), [`E:class-scheduling.spec.ts`](../../e2e/specs/class-scheduling.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="sched-04"></a>
### SCHED-04 · Bắt đầu buổi đầu và cảnh báo sĩ số

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.13`, `FR-2.16`, `FR-2.22` / `UC24`, `UC29`, `UC32` / — |
| Ưu tiên / mức | P1 / Integration |
| Điều kiện trước | Lớp OPEN có ngưỡng tối thiểu, người đã trả và một đơn QR còn hạn. |
| Dữ liệu | Dữ liệu mốc 48 giờ, đúng giờ bắt đầu và sau giờ bắt đầu. |
| Các bước | Chạy job ở mốc cảnh báo, rồi mốc bắt đầu. Đọc lịch Học viên, thử đăng ký mới và thanh toán đơn cũ còn hạn. |
| Kỳ vọng | Quản lý được cảnh báo đủ điều kiện, Học viên chỉ thấy lịch của mình, nhận đăng ký mới dừng tại buổi đầu, đơn còn hạn vẫn trả được. |
| Khả năng tự động hóa | Thêm biên 48 giờ và giao thoa đóng lớp/settlement. |
| Test hiện có | [`B:ScheduledOperationsTests.cs#ClassAndSessionJobsNotifyOnceAndReleaseExpiredSeats`](../../backend/tests/SCMS.Tests/ScheduledOperationsTests.cs), [`B:EnrollmentServiceTests.cs`](../../backend/tests/SCMS.Tests/EnrollmentServiceTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Coach Assignment

<a id="coach-01"></a>
### COACH-01 · Đổi HLV cả lớp và dạy thay

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.20`, `FR-2.21`, `FR-2.23` / `UC31`, `UC34` / — |
| Ưu tiên / mức | P0 / Integration + E2E |
| Điều kiện trước | Một buổi đã qua, hai buổi tương lai, một HLV thay đang bận ở một slot. |
| Dữ liệu | HLV cũ, mới, HLV dạy thay. Học viên đã/chưa thanh toán. |
| Các bước | Thử gán HLV bận, thực hiện đổi HLV cho lớp với người rảnh rồi gán dạy thay một buổi. Kiểm lịch riêng, danh sách đã trả, audit, inbox. |
| Kỳ vọng | Gán trùng bị chặn. Đổi cả lớp chỉ đổi buổi tương lai, dạy thay chỉ đổi buổi đích. Lịch cá nhân bao gồm buổi dạy thay, roster chỉ người đã trả, thông báo và audit đúng. |
| Khả năng tự động hóa | Thêm API/DB cho gán đồng thời, giữ kiểm tra lịch cá nhân. |
| Test hiện có | [`B:BackendAuditHardeningTests.cs`](../../backend/tests/SCMS.Tests/BackendAuditHardeningTests.cs), [`E:class-scheduling.spec.ts`](../../e2e/specs/class-scheduling.spec.ts), [`E:integration/coach-schedule.spec.ts`](../../e2e/specs/integration/coach-schedule.spec.ts), [`E:integration/coach-class-detail.spec.ts`](../../e2e/specs/integration/coach-class-detail.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="coach-02"></a>
### COACH-02 · Phạm vi schedule.view_all cho HLV

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.8`, `FR-2.23`, `NFR-16` / `UC13`, `UC34` / — |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | Hai HLV có lớp khác nhau. Tài khoản có thể bật/tắt schedule.view_all. |
| Dữ liệu | Lịch thuộc chủ sở hữu, dạy thay và lớp ngoài phạm vi. |
| Các bước | So sánh GET /api/coaches/me/schedule và GET /api/sessions với quyền bật/tắt. Xem hành vi nút lịch trung tâm và thử đọc roster ngoài phạm vi. |
| Kỳ vọng | Lịch cá nhân gồm buổi dạy thay và luôn không lộ roster ngoài phạm vi. Kỳ vọng lịch toàn trung tâm theo quyết định D04 đã duyệt trước khi kết luận. |
| Khả năng tự động hóa | Chờ chốt phạm vi, tiếp tục kiểm lịch cá nhân ở COACH-01. |
| Test hiện có | [`E:integration/coach-schedule.spec.ts`](../../e2e/specs/integration/coach-schedule.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Mơ hồ yêu cầu. |


## Enrollment

<a id="enr-01"></a>
### ENR-01 · Hai Học viên tranh chỗ cuối

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.11`, `FR-2.16`, `FR-3.1`, `FR-3.9`, `NFR-2` / `UC24`, `UC27`, `UC35` / `BR-1`, `BR-3`, `BR-7` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Lớp OPEN còn 1 ghế, hai Học viên hợp lệ không trùng lịch. Hai client, hai transaction/connection. |
| Dữ liệu | Cặp fixture miễn phí và có phí, khóa đồng bộ trước ghi. |
| Các bước | Giải phóng hai request POST /api/enrollments cùng lúc cho mỗi fixture. Truy vấn committed state từ connection thứ ba. Chạy lại ở fixture mới để đổi người thắng. |
| Kỳ vọng | Mỗi lớp chỉ có thêm một suất chiếm chỗ. Lớp miễn phí có một ENROLLED và không có đơn. Lớp có phí có một PENDING_PAYMENT và đúng một đơn, bên thua nhận phản hồi lớp đã đầy và không giữ chỗ hoặc tạo đơn. |
| Khả năng tự động hóa | Tự động hóa API/PostgreSQL, xác nhận overlap bằng tín hiệu barrier. |
| Test hiện có | — |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Chưa có test. |

<a id="enr-02"></a>
### ENR-02 · Điều kiện đăng ký và hủy trước khai giảng

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.11`, `FR-2.12`, `FR-3.9` / `UC27`, `UC28`, `UC29` / `BR-1`, `BR-2`, `BR-5`, `BR-7`, `BR-9` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Học viên có một lớp đã trả, lớp mục tiêu đang mở. |
| Dữ liệu | Lớp cùng môn không trùng giờ, khác môn trùng giờ và khác môn không trùng. Giờ kiểm trước/đúng lúc buổi đầu. |
| Các bước | Thử đăng ký từng biến thể. Dùng chủ sở hữu hủy đơn chưa trả và hủy đăng ký đã trả trước/đúng mốc. Thử hủy bằng Học viên khác. |
| Kỳ vọng | Chặn cùng môn và trùng giờ. Lớp khác môn khác giờ được phép dù không có gói. Owner hủy pending bất cứ lúc nào, hủy đã trả chỉ trước buổi đầu và không hoàn tiền. Học viên khác không sửa được. |
| Khả năng tự động hóa | Thêm test API đối tượng và đơn/công suất sau hủy. |
| Test hiện có | [`B:EnrollmentServiceTests.cs#EnrollAsyncBlocksSameSportPerBr9`](../../backend/tests/SCMS.Tests/EnrollmentServiceTests.cs), [`B:EnrollmentServiceTests.cs#CanCancelEnrollmentFollowsUc28`](../../backend/tests/SCMS.Tests/EnrollmentServiceTests.cs), [`B:EnrollmentServiceTests.cs#CancelAsyncRejectsEnrolledAfterFirstActiveSessionStarted`](../../backend/tests/SCMS.Tests/EnrollmentServiceTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="enr-03"></a>
### ENR-03 · Hủy lớp, chuyển lớp và hạn chọn

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.15`, `FR-3.10` / `UC32`, `UC33`, `UC37` / `BR-5`, `BR-6` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Lớp OPEN có 3 Học viên đã trả. Lớp nhận có chỗ, các lớp không trùng lịch. |
| Dữ liệu | Giá đích thấp hơn/bằng/cao hơn, yêu cầu sau 7 ngày, tham chiếu hoàn tiền test. |
| Các bước | Quản lý hủy lớp hợp lệ, thử một ca dưới 48 giờ có/không khẩn cấp. Cho Học viên chọn chuyển hoặc hoàn. Chạy job quá hạn và thử quyền Quản lý xử lý. |
| Kỳ vọng | Đăng ký đã trả sang Chờ chọn, giá thấp/bằng chuyển không hoàn chênh, giá cao tạo đơn chênh lệch. Quá hạn chuyển Chờ xử lý cho Quản lý. Hoàn đủ có tham chiếu duy nhất. |
| Khả năng tự động hóa | Bổ sung end-to-end trạng thái hủy lớp đến job hết hạn chọn. |
| Test hiện có | [`B:EnrollmentServiceTests.cs#ChooseOptionRejectsMemberAfterChoiceDeadline`](../../backend/tests/SCMS.Tests/EnrollmentServiceTests.cs), [`B:PaymentExceptionPostgresTests.cs#TransferringToHigherPricedClassResolvesSourceAfterDifferencePayment`](../../backend/tests/SCMS.Tests/PaymentExceptionPostgresTests.cs), [`B:PaymentSettlementPostgresTests.cs#TransferLinksTheReplacementAndRefundsOnlyTheRecognizedPayment`](../../backend/tests/SCMS.Tests/PaymentSettlementPostgresTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Attendance & Session Results

<a id="att-01"></a>
### ATT-01 · Điểm danh và ghi kết quả qua cutoff

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-4.1`, `FR-4.2`, `FR-4.6`, `FR-4.11` / `UC42`, `UC43`, `UC47` / `BR-12` |
| Ưu tiên / mức | P0 / Integration + E2E |
| Điều kiện trước | Buổi đang diễn ra, HLV chính/thay, Lễ tân có quyền, Quản lý và HLV ngoài phạm vi. |
| Dữ liệu | Học viên trả tiền/chưa trả, mốc trước buổi, 23:58:59 và 00:00:00 VN. Mức 0/1/5/6. |
| Các bước | Lấy roster rồi thử ghi, kiểm kết quả chỉ cho người Có mặt hoặc Đi trễ. Chạy job chốt, xác nhận người chưa đánh dấu thành Vắng. Thử ghi sau chốt bằng HLV, Lễ tân và Quản lý có lý do. |
| Kỳ vọng | Roster chỉ gồm người đã trả, kiểm tra thời gian/phạm vi ở API. Mức 1–5 hợp lệ. Sau cutoff HLV/Lễ tân bị từ chối, Quản lý chỉnh đúng luồng có audit. Vắng phục vụ thống kê. |
| Khả năng tự động hóa | Tách test đồng hồ và DB khỏi E2E điều hướng. |
| Test hiện có | [`B:TrainingCoreServiceTests.cs`](../../backend/tests/SCMS.Tests/TrainingCoreServiceTests.cs), [`E:integration/coach-session-workspace.spec.ts`](../../e2e/specs/integration/coach-session-workspace.spec.ts), [`E:integration/coach-manager-readonly.spec.ts`](../../e2e/specs/integration/coach-manager-readonly.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="att-02"></a>
### ATT-02 · Đổi buổi khi đang lưu

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-4.1`, `FR-4.6` / `UC42`, `UC43` / — |
| Ưu tiên / mức | P1 / E2E |
| Điều kiện trước | Hai buổi A/B có roster và dữ liệu khác nhau, có thể trì hoãn phản hồi B trong browser. |
| Dữ liệu | Bản nháp điểm danh/kết quả A, B đang tải. |
| Các bước | Sửa A, chuyển sang B, thử lưu trong khi B đang tải rồi hoàn thành thao tác trên B. Quan sát request và đọc lại hai buổi. |
| Kỳ vọng | Không gửi mutation trong lúc B chưa sẵn sàng. Lượt lưu B chỉ ghi đúng sessionId B, A không bị ghi đè. |
| Khả năng tự động hóa | Giữ E2E với request interception để tạo độ trễ xác định. |
| Test hiện có | [`E:integration/coach-session-switch-safety.spec.ts`](../../e2e/specs/integration/coach-session-switch-safety.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Có test hiện hữu. |


## Training Plans, Progress & Reviews

<a id="trn-01"></a>
### TRN-01 · Phiên bản kế hoạch và quyền đọc

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-4.3`, `FR-4.4`, `FR-4.5`, `FR-4.10`, `FR-4.11` / `UC44`, `UC47` / — |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | Lớp có HLV phụ trách, 2 Học viên đã trả và 1 người ngoài lớp. |
| Dữ liệu | Kế hoạch lớp, kế hoạch cá nhân A và bản cập nhật. |
| Các bước | Tạo từ đề cương, chỉnh kế hoạch và đọc versions. So sánh khả năng đọc của A/B/người ngoài. Quản lý đọc và thử ghi kế hoạch. |
| Kỳ vọng | Có hai phiên bản sau đúng một lần cập nhật. A/B thấy kế hoạch lớp, chỉ A thấy bản cá nhân. Người ngoài không đọc được, Quản lý chỉ đọc nghiệp vụ này. |
| Khả năng tự động hóa | Bổ sung reads/versions cấp API cho đủ phạm vi. |
| Test hiện có | [`B:TrainingCoreServiceTests.cs`](../../backend/tests/SCMS.Tests/TrainingCoreServiceTests.cs), [`E:integration/coach-training-plans.spec.ts`](../../e2e/specs/integration/coach-training-plans.spec.ts), [`E:integration/coach-manager-readonly.spec.ts`](../../e2e/specs/integration/coach-manager-readonly.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="trn-02"></a>
### TRN-02 · Nhận xét, đánh giá một lần và ẩn danh

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-4.7`, `FR-4.10`, `FR-4.11`, `FR-4.12` / `UC45`, `UC47`, `UC48` / — |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | Lớp Kết thúc, HLV chủ, thành viên đã trả và ngoài lớp. |
| Dữ liệu | Đánh giá 1/5 sao, lần gửi thứ hai, thời điểm trong và sau 14 ngày. |
| Các bước | Ghi nhận xét và kiểm đúng người đọc. Gửi đánh giá với các đối tượng/mốc, sau đó đối chiếu giao diện và API của HLV và Quản lý. |
| Kỳ vọng | Nhận xét chỉ đúng phạm vi. Học viên đã trả đánh giá tối đa một lần trong hạn. HLV chỉ thấy trung bình và không có danh tính người chấm. Quản lý xem chi tiết. |
| Khả năng tự động hóa | Thêm biên 14 ngày và tranh chấp gửi đánh giá hai lần. |
| Test hiện có | [`B:TrainingCoreServiceTests.cs`](../../backend/tests/SCMS.Tests/TrainingCoreServiceTests.cs), [`E:integration/coach-rating-privacy.spec.ts`](../../e2e/specs/integration/coach-rating-privacy.spec.ts), [`E:integration/coach-member-profile.spec.ts`](../../e2e/specs/integration/coach-member-profile.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Body Metrics & Health

<a id="hlt-01"></a>
### HLT-01 · Ma trận đọc dữ liệu sức khỏe qua API

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.23`, `FR-1.24`, `FR-4.8`, `NFR-1`, `NFR-16`, `NFR-21` / `UC07`, `UC45`, `UC50` / — |
| Ưu tiên / mức | P0 / Integration + E2E |
| Điều kiện trước | Có hồ sơ giả với ghi chú, PAR-Q+, số đo. HLV chủ, HLV ngoài lớp, người dạy thay, Lễ tân, Quản lý, Học viên A/B. |
| Dữ liệu | Quyền health.view/injury.view bật và tắt độc lập, ngày dạy thay hôm nay và hôm qua theo VN. |
| Các bước | Gọi roster, profile và body-measurement bằng từng actor trên cùng ID, kiểm cả response JSON. Đổi quyền trong phiên đang dùng và lặp. |
| Kỳ vọng | Chủ hồ sơ, Quản lý, HLV hợp lệ thấy đúng trường cho phép. Lễ tân, Học viên khác, HLV ngoài lớp và HLV dạy thay ngoài ngày không nhận dữ liệu nhạy cảm. API số đo từ chối truy cập ngoài phạm vi, roster được phép phải lọc trường. |
| Khả năng tự động hóa | Thêm API/PostgreSQL đa endpoint, cả export/response nếu được dùng để trả hồ sơ. |
| Test hiện có | [`B:ClassServiceTests.cs#GetByIdAsyncShowsHealthInfoToSubstituteCoachOnTeachingDay`](../../backend/tests/SCMS.Tests/ClassServiceTests.cs), [`B:TrainingExtendedServiceTests.cs#GetBodyMeasurementsRejectsReceptionist`](../../backend/tests/SCMS.Tests/TrainingExtendedServiceTests.cs), [`E:integration/coach-class-detail.spec.ts`](../../e2e/specs/integration/coach-class-detail.spec.ts), [`E:integration/coach-member-profile.spec.ts`](../../e2e/specs/integration/coach-member-profile.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="hlt-02"></a>
### HLT-02 · Chỉ số hợp lệ, tác giả và cửa sổ 24 giờ

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.23`, `NFR-22` / `UC50` / — |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Học viên, HLV đủ quyền và HLV chỉ có health.view. Cố định clock. |
| Dữ liệu | 70 kg, 175 cm, eo 80 cm/hông 100 cm, huyết áp 100/110, ngày mai, bản ghi 23:59 và 24:01 giờ tuổi. |
| Các bước | Tạo hợp lệ và đọc lại, thử trống/HA sai/ngày tương lai. Thử thay đổi bằng tác giả và người khác ở hai mốc, sau đó xóa với tác giả còn hạn. |
| Kỳ vọng | BMI 22,9 và WHR 0,80. Dữ liệu lỗi không được lưu. Chỉ tác giả trong hạn được sửa/xóa, HLV thiếu health.record không tạo được. |
| Khả năng tự động hóa | Bổ sung API/DB và thu hồi quyền ngay. |
| Test hiện có | [`B:TrainingExtendedServiceTests.cs#CalculateDerivedMetricsComputesBmiAndWaistHipRatio`](../../backend/tests/SCMS.Tests/TrainingExtendedServiceTests.cs), [`B:TrainingExtendedServiceTests.cs#UpdateAndDeleteBodyMeasurementKeepRecorderWithin24HoursRule`](../../backend/tests/SCMS.Tests/TrainingExtendedServiceTests.cs), [`E:member-portal-polish.spec.ts`](../../e2e/specs/member-portal-polish.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="hlt-03"></a>
### HLT-03 · Quyền Quản lý tạo số đo

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.23`, `NFR-21`, `NFR-22` / `UC50` / — |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Quản lý và Học viên có lịch sử số đo. |
| Dữ liệu | Request nhập số đo hợp lệ cho Học viên. |
| Các bước | Kiểm Quản lý đọc chỉ số rồi thử tạo và đối chiếu DB với kỳ vọng UC50. |
| Kỳ vọng | Đọc được theo NFR-21. SRS mô tả người nhập là Học viên/HLV phụ trách, HANDOFF báo Quản lý tạo được. Kết luận nhánh ghi sau quyết định D05. |
| Khả năng tự động hóa | Giữ fail/blocked theo quyết định, không suy từ quyền đọc. |
| Test hiện có | [`B:TrainingExtendedServiceTests.cs#GetBodyMeasurementsAllowsMemberThemselfAndManager`](../../backend/tests/SCMS.Tests/TrainingExtendedServiceTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Mơ hồ yêu cầu. |


## AI Recommendations

<a id="ai-01"></a>
### AI-01 · Chỉ gửi dữ liệu đồng ý và ẩn danh cho AI

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.6`, `FR-5.1`, `FR-5.2`, `FR-5.3`, `FR-5.7`, `NFR-4` / `UC07`, `UC49` / — |
| Ưu tiên / mức | P0 / Unit + Integration |
| Điều kiện trước | MockAiClient hoặc stub thu request trước adapter, HLV có ai.recommend. |
| Dữ liệu | Học viên A đồng ý, B không đồng ý với các giá trị nhận diện và sinh hiệu giả khác nhau. |
| Các bước | Tạo gợi ý cá nhân/lớp, chụp payload adapter. Tắt consent A trong hồ sơ rồi thử tạo lại. So sánh version kế hoạch trước/sau sinh gợi ý. |
| Kỳ vọng | Payload chỉ có ngữ cảnh được phép và dữ liệu người đồng ý. Không có tên, SĐT, email, PAR-Q+ hay sinh hiệu. Không consent thì không gọi AI. Kết quả cấu trúc đúng và không tự cập nhật kế hoạch. |
| Khả năng tự động hóa | Giữ mock, thêm kiểm tra serialization tại adapter và consent vừa thu hồi. |
| Test hiện có | [`B:TrainingExtendedServiceTests.cs#CreateAiRecommendationForMemberSendsRecentHistoryAndBodyMetricsWithoutPii`](../../backend/tests/SCMS.Tests/TrainingExtendedServiceTests.cs), [`B:TrainingExtendedServiceTests.cs#CreateAiRecommendationForClassSendsAggregateOfConsentingMembersOnly`](../../backend/tests/SCMS.Tests/TrainingExtendedServiceTests.cs), [`B:TrainingExtendedServiceTests.cs#CreateAiRecommendationForClassWithoutAnyConsentIsRejectedWithoutCallingAi`](../../backend/tests/SCMS.Tests/TrainingExtendedServiceTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="ai-02"></a>
### AI-02 · Quota AI, trạng thái và fallback

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-5.5`, `FR-5.6`, `FR-5.8`, `NFR-5` / `UC49` / — |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | Hai HLV, mock có chế độ thành công và lỗi, đồng hồ VN cố định. |
| Dữ liệu | 19 lần của HLV A trong ngày, HLV B chưa dùng, ngưỡng mặc định 20. |
| Các bước | Tạo yêu cầu ở lượt 20/21, đọc lịch sử/trạng thái, thử song song ở lượt cuối và sau đổi ngày VN. Lặp với lỗi mock. |
| Kỳ vọng | Quota theo HLV và ngày VN, không vượt ngưỡng cho lượt tính quota. Lịch sử lưu kết quả hoặc lỗi, B không bị ảnh hưởng. Mock hoạt động khi không có khóa. |
| Khả năng tự động hóa | Bổ sung quota cạnh tranh thật và hợp đồng mock/error theo API. |
| Test hiện có | [`B:TrainingExtendedServiceTests.cs`](../../backend/tests/SCMS.Tests/TrainingExtendedServiceTests.cs), [`B:GeminiAiClientTests.cs`](../../backend/tests/SCMS.Tests/GeminiAiClientTests.cs), [`E:integration/coach-ai-concurrency.spec.ts`](../../e2e/specs/integration/coach-ai-concurrency.spec.ts), [`E:integration/coach-ai-history-pagination.spec.ts`](../../e2e/specs/integration/coach-ai-history-pagination.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="ai-03"></a>
### AI-03 · Duyệt và áp dụng gợi ý vào kế hoạch có nội dung

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-5.4` / `UC44`, `UC49` / — |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | Một kế hoạch có đoạn đánh dấu và một gợi ý có ít nhất 2 bài. |
| Dữ liệu | Sửa một bài, bỏ bài còn lại, thử áp dụng lại cùng ID. |
| Các bước | Sinh gợi ý rồi kiểm kế hoạch chưa đổi. Mở kế hoạch, áp dụng bài đã chọn, kiểm nội dung/phiên bản/applied metadata và thử gửi lặp/song song. |
| Kỳ vọng | Giữ nguyên kế hoạch trước xác nhận. Chỉ bài đã duyệt được dùng. Kỳ vọng hợp nhất nội dung, cập nhật version và gửi lặp chờ D06, SRS hiện mô tả chèn vào bản đang soạn. |
| Khả năng tự động hóa | Chốt oracle trước khi tự động hóa khẳng định trạng thái cuối. |
| Test hiện có | [`E:integration/coach-ai-recommendations.spec.ts`](../../e2e/specs/integration/coach-ai-recommendations.spec.ts), [`E:integration/coach-ai-concurrency.spec.ts`](../../e2e/specs/integration/coach-ai-concurrency.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Mơ hồ yêu cầu. |


## Payments & VietQR

<a id="pay-01"></a>
### PAY-01 · Webhook hợp lệ lặp và cạnh tranh

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-3.2`, `FR-3.4`, `NFR-2` / `UC35` / `BR-11` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Đơn QR pending, gateway test và chữ ký fixtures hợp lệ. |
| Dữ liệu | Cùng provider transaction ID gửi hai lần, chữ ký sai và link/code không khớp. |
| Các bước | Gửi payload sai, đọc DB. Gửi đồng thời payload hợp lệ trùng transaction trên hai request scope, đối chiếu payment, order, invoice và thông báo. |
| Kỳ vọng | Payload sai không ghi nhận thanh toán. Payload trùng chỉ ghi một giao dịch và một biên nhận. Đơn đã trả và thông báo chỉ tới đối tượng đúng. |
| Khả năng tự động hóa | Giữ integration, thêm phép đo riêng NFR-20. |
| Test hiện có | [`B:PaymentPostgresTests.cs#QrReuseAndSignedWebhookCreateOneReceipt`](../../backend/tests/SCMS.Tests/PaymentPostgresTests.cs), [`B:PaymentPostgresTests.cs#SignedWebhookRequiresBothStoredLinkAndCodeForNewAndLegacyQr`](../../backend/tests/SCMS.Tests/PaymentPostgresTests.cs), [`B:PaymentSettlementPostgresTests.cs#ConcurrentWebhooksPreserveOneTransactionAndNotifyTheRightPortal`](../../backend/tests/SCMS.Tests/PaymentSettlementPostgresTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Có test hiện hữu. |

<a id="pay-02"></a>
### PAY-02 · Hết hạn QR, quota và đối soát

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-3.1`, `FR-3.5`, `NFR-12` / `UC35` / `BR-3`, `BR-4`, `BR-7` |
| Ưu tiên / mức | P0 / Integration + E2E |
| Điều kiện trước | Hai Học viên + Lễ tân, fake gateway, kiểm soát thời gian. |
| Dữ liệu | 4 lượt QR trong cửa sổ 15 phút, đơn đã hủy, đường tra cứu đã trả/không hỗ trợ. |
| Các bước | Cấp QR, hủy một đơn, thử vượt quota, qua 5 phút nhưng cửa sổ vẫn đầy rồi qua biên 15 phút. Chạy expiry/reconciliation và đọc trạng thái/chỗ trống. Quan sát M06 khi trạng thái đổi. |
| Kỳ vọng | QR cũ không được gia hạn. Quota tính mã của đơn đã hủy, yêu cầu cả cooldown và slot cửa sổ. Đơn quá hạn nhả chỗ, đối soát có giao dịch đi theo settlement. M06 tự cập nhật theo hợp đồng. |
| Khả năng tự động hóa | Bổ sung E2E với backend thật cho countdown và auto-refresh. |
| Test hiện có | [`B:PaymentPostgresTests.cs#QrQuotaRequiresBothTheFiveMinuteCooldownAndARollingWindowSlot`](../../backend/tests/SCMS.Tests/PaymentPostgresTests.cs), [`B:PaymentPostgresTests.cs#QrQuotaCountsCancelledOrdersAndStartsOnlyOneCooldown`](../../backend/tests/SCMS.Tests/PaymentPostgresTests.cs), [`B:PaymentMaintenancePostgresTests.cs`](../../backend/tests/SCMS.Tests/PaymentMaintenancePostgresTests.cs), [`E:member-qr.spec.ts`](../../e2e/specs/member-qr.spec.ts), [`E:vietqr-frame.spec.ts`](../../e2e/specs/vietqr-frame.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="pay-03"></a>
### PAY-03 · Tiền đến sau khi nhả ghế

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-3.6`, `NFR-2` / `UC27`, `UC35`, `UC37` / `BR-3`, `BR-7`, `BR-11` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Lớp có một ghế cuối, A có đơn expired, có thể chạy job và webhook fake. |
| Dữ liệu | Ba fixture: ghế còn trống, đã bị B lấy và B đang tranh đúng lúc tiền A về. |
| Các bước | Tạo đơn A, chạy expiry rồi lần lượt gửi webhook sau expiry khi còn ghế/ghế đã có B. Ở fixture thứ ba đồng bộ enroll B và webhook A, đọc DB sau commit. |
| Kỳ vọng | Còn ghế và đủ điều kiện thì hoàn tất A. Nếu B giữ ghế thì đơn A Cần xử lý, đăng ký A vẫn hết hạn, không cấp biên nhận A. Tranh đồng thời chỉ trao một ghế và kết quả thanh toán nhất quán với người thắng. |
| Khả năng tự động hóa | Bổ sung chuỗi expiry → B → webhook và tranh ghế có barrier. Các test hiện hữu dùng trạng thái/setup riêng. |
| Test hiện có | [`B:PaymentSettlementPostgresTests.cs#LateClassPaymentsRecheckEnrollmentAndTransferEligibility`](../../backend/tests/SCMS.Tests/PaymentSettlementPostgresTests.cs), [`B:ScheduledOperationsTests.cs#ClassAndSessionJobsNotifyOnceAndReleaseExpiredSeats`](../../backend/tests/SCMS.Tests/ScheduledOperationsTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="pay-04"></a>
### PAY-04 · Tiền bất thường và gói đến trễ

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.12`, `FR-3.6`, `FR-3.10` / `UC15`, `UC35`, `UC37` / `BR-10`, `BR-11` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Gateway fake, đơn expired/cancelled/paid và chuỗi gói đổi sau khi tạo đơn. |
| Dữ liệu | Số tiền đúng, sai, giao dịch thứ hai khác ID và mã hoàn tiền ngoại hệ thống giả. |
| Các bước | Gửi bốn nhánh trên fixture độc lập. Đối chiếu ngày gói lúc tiền đến. Ghi nhận hoàn đủ cho nhánh cần xử lý, thử hoàn một phần hoặc ghi lại cùng khoản. |
| Kỳ vọng | Gói expired nhận tiền đúng thì tính lại ngày, không áp lại trần 180. Đơn đã hủy/sai tiền cần xử lý. Trả trùng không đổi đơn Đã thanh toán. Hoàn đủ một lần có tham chiếu và audit. |
| Khả năng tự động hóa | Bổ sung chuỗi dài qua 180 tại settlement và đối chiếu ledger cho các nhánh. |
| Test hiện có | [`B:PaymentExceptionPostgresTests.cs#LateMembershipPaymentCompletesAndMismatchedPaymentCanBeRefunded`](../../backend/tests/SCMS.Tests/PaymentExceptionPostgresTests.cs), [`B:PaymentPostgresTests.cs#MemberCancelsOnlyTheirPendingMembershipAndLatePaymentRequiresReview`](../../backend/tests/SCMS.Tests/PaymentPostgresTests.cs), [`B:PaymentSettlementPostgresTests.cs`](../../backend/tests/SCMS.Tests/PaymentSettlementPostgresTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="pay-05"></a>
### PAY-05 · Thu tiền mặt, quyền và biên ghi chú

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-3.3`, `FR-3.7`, `NFR-11` / `UC36`, `UC38` / — |
| Ưu tiên / mức | P0 / Integration + E2E |
| Điều kiện trước | Đơn tại quầy pending, Lễ tân có payment.cash, Học viên, 3 fixture riêng. |
| Dữ liệu | Ghi chú 149/150/151 ký tự, tiền khách đưa bằng/cao hơn/thấp hơn số phải thu. |
| Các bước | Thử người thiếu quyền. Nhập qua R06 ở từng biên, gọi API trực tiếp ở 151. Với ca hợp lệ, xác nhận thu và thử xác nhận lặp. |
| Kỳ vọng | Người thiếu quyền bị từ chối. API chặn 151 và UI áp giới hạn 150. Thu đúng một lần, có audit và một biên nhận. Tiền đưa thấp hơn bị từ chối, tiền thừa được tính để thối lại và không ghi thành số dư. |
| Khả năng tự động hóa | Bổ sung biên UI/API và race thu tiền mặt với webhook theo fixture. |
| Test hiện có | [`B:PaymentPostgresTests.cs#CashPaymentActivatesMembershipAndIssuesOneReceipt`](../../backend/tests/SCMS.Tests/PaymentPostgresTests.cs), [`B:PaymentPostgresTests.cs#MemberCannotRecordCashPayment`](../../backend/tests/SCMS.Tests/PaymentPostgresTests.cs), [`E:reception-counter.spec.ts`](../../e2e/specs/reception-counter.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="pay-06"></a>
### PAY-06 · Webhook và tiền mặt tranh cùng một đơn

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-3.3`, `FR-3.6`, `NFR-2` / `UC35`, `UC36`, `UC37` / `BR-11` |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Đơn QR pending cho phép thu quầy, hai request scope độc lập và gateway test. |
| Dữ liệu | Cùng một đơn, khoản QR đúng, một yêu cầu thu tiền mặt đúng. Lặp trên hai fixture để đảo thứ tự commit. |
| Các bước | Giữ hai thao tác tại barrier trước khi commit, cho webhook thắng ở fixture 1 và tiền mặt thắng ở fixture 2. Gửi lại webhook và đọc order, payments, invoices, audit từ kết nối thứ ba. |
| Kỳ vọng | Nếu webhook thắng thì thu tiền mặt bị chặn. Nếu tiền mặt thắng thì khoản QR được đánh dấu Trả trùng và xuất hiện một lần ở hàng chờ. Mỗi fixture chỉ có một giao dịch được công nhận và một biên nhận gốc. |
| Khả năng tự động hóa | Thêm API/PostgreSQL. Đối chiếu riêng các test webhook trùng và thu tiền mặt ở PAY-01/PAY-05. |
| Test hiện có | — |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Chưa có test. |


## Invoices & Adjustments

<a id="inv-01"></a>
### INV-01 · Biên nhận bất biến, điều chỉnh và hủy

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-3.7`, `FR-3.8`, `NFR-11` / `UC38` / `BR-8` |
| Ưu tiên / mức | P0 / Integration + E2E |
| Điều kiện trước | Có biên nhận đã phát hành, Lễ tân có receipt.print và người có receipt.void. DB dùng một lần. |
| Dữ liệu | Lý do 4/5/500/501 ký tự, ID invoice gốc, luồng void confirm false/true ở fixture khác. |
| Các bước | Đọc/PDF bằng chủ đối tượng và người khác. Thử adjust ở biên, sau đó void trên bản gốc khác. Kiểm bản ghi gốc, bản liên kết, audit và thử UPDATE/DELETE với role app. |
| Kỳ vọng | Chỉ người có quyền thực hiện, biên hợp lệ tạo bản ghi điều chỉnh/hủy liên kết, bản gốc bất biến. DB chặn UPDATE/DELETE gốc. PDF của chủ sở hữu chứa đúng dữ liệu. |
| Khả năng tự động hóa | Bổ sung test API/PostgreSQL cho void, audit và trigger. E2E đã có nhánh adjust. |
| Test hiện có | [`E:qa-ui-gaps.spec.ts`](../../e2e/specs/qa-ui-gaps.spec.ts), [`B:AppDbContextModelTests.cs`](../../backend/tests/SCMS.Tests/AppDbContextModelTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Facilities & Equipment

<a id="fac-01"></a>
### FAC-01 · Sức chứa phòng, tồn thiết bị và xóa mềm

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.2`, `FR-2.24` / `UC21` / `BR-14`, `BR-15` |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | Quản lý, một phòng đang dùng. Thiết bị A chưa gắn, B gắn phòng, C có phiếu. |
| Dữ liệu | totalQty 3, brokenQty 4 rồi 3. Phòng có môn với lịch tương lai. |
| Các bước | Gán số lượng sai rồi đúng, thử gỡ môn đang dùng. Xóa A/B/C, dùng vai trò chỉ đọc và đối chiếu inventory. |
| Kỳ vọng | Số hỏng vượt tổng bị chặn, số hợp lệ lưu được. Gỡ môn có xung đột bị chặn. A xóa mềm, B/C trả 409, vai trò thường chỉ đọc được thiết bị. |
| Khả năng tự động hóa | Thêm DB cho liên kết phiếu và thay đổi song song danh mục phòng. |
| Test hiện có | [`B:RoomServiceTests.cs`](../../backend/tests/SCMS.Tests/RoomServiceTests.cs), [`E:qa-ui-gaps.spec.ts`](../../e2e/specs/qa-ui-gaps.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Support Tickets

<a id="sup-01"></a>
### SUP-01 · Phiếu cơ sở vật chất và cách ly chủ phiếu

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.14`, `FR-2.24`, `NFR-16` / `UC17`, `UC21` / — |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | HLV có ticket.facility, Lễ tân có ticket.handle, Học viên A/B. |
| Dữ liệu | Phòng X, thiết bị thuộc X và ngoài X, nội dung hợp lệ, phiếu của A. |
| Các bước | Tạo phiếu với 2 thiết bị, Lễ tân phản hồi và đi theo Mới → Đang xử lý → Đã xong. Thử B đọc/trả lời phiếu A rồi xem inbox A. |
| Kỳ vọng | Sai liên kết phòng/thiết bị bị chặn, lưu phiếu hợp lệ. Chỉ người xử lý/chủ hợp lệ được đọc và trả lời khi cho phép. Chủ nhận thông báo đúng, phiếu đã xong không nhận phản hồi mới. |
| Khả năng tự động hóa | Bổ sung API owner isolation và kiểm inbox. |
| Test hiện có | [`B:MembershipAndSupportServiceTests.cs#CreateSupportTicketRejectsEquipmentNotInSelectedRoom`](../../backend/tests/SCMS.Tests/MembershipAndSupportServiceTests.cs), [`B:MembershipAndSupportServiceTests.cs#AddReplyRejectsDoneTicket`](../../backend/tests/SCMS.Tests/MembershipAndSupportServiceTests.cs), [`E:reception-r10-r01.spec.ts`](../../e2e/specs/reception-r10-r01.spec.ts), [`E:integration/coach-facility-report.spec.ts`](../../e2e/specs/integration/coach-facility-report.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="sup-02"></a>
### SUP-02 · Chuyển phiếu Mới sang Đã xong trực tiếp

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-1.14` / `UC17` / — |
| Ưu tiên / mức | P1 / Integration |
| Điều kiện trước | Lễ tân có ticket.handle, phiếu Mới. |
| Dữ liệu | PATCH trực tiếp trạng thái DONE, fixture riêng cho luồng hai bước. |
| Các bước | Gửi PATCH trực tiếp, ghi response, trạng thái và thông báo. Chạy luồng hai bước làm đối chứng. |
| Kỳ vọng | Luồng hai bước tuân SRS. Kỳ vọng cho phép/chặn nhảy bước và side effects tương ứng chờ quyết định D07. |
| Khả năng tự động hóa | Giữ riêng với SUP-01 cho đến khi PO chốt. |
| Test hiện có | [`B:MembershipAndSupportServiceTests.cs`](../../backend/tests/SCMS.Tests/MembershipAndSupportServiceTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Mơ hồ yêu cầu. |


## Notifications

<a id="ntf-01"></a>
### NTF-01 · Inbox riêng tư, đánh dấu một mục và tất cả

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `NFR-16` / `UC29`, `UC46` / — |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Học viên A/B có thông báo chưa đọc. X01 hoặc API §8. |
| Dữ liệu | Một ID của mỗi người, phiên của A. |
| Các bước | Dùng A đọc danh sách/count và đánh dấu ID của B, rồi đánh dấu một mục và tất cả của A. Dùng B đọc lại. |
| Kỳ vọng | A chỉ thấy thông báo của A. Truy cập ID B không thay đổi dữ liệu. Read-all chỉ ảnh hưởng A và unread count chính xác. |
| Khả năng tự động hóa | Giữ API/PostgreSQL. UC29/UC46 mô tả nguồn thông báo, X01 là màn hình. |
| Test hiện có | [`B:ScheduledOperationsTests.cs#NotificationApiScopesCountsAndReadOperationsToTheSignedInMember`](../../backend/tests/SCMS.Tests/ScheduledOperationsTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Có test hiện hữu. |

<a id="ntf-02"></a>
### NTF-02 · Nhắc buổi, bài tập về nhà và gửi email lỗi

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.17`, `FR-4.9`, `NFR-18` / `UC29`, `UC46` / — |
| Ưu tiên / mức | P1 / Integration + E2E |
| Điều kiện trước | Lớp có A/B đã trả và C chưa trả. HLV có message.send, lần lượt có/không message.email. Pickup dùng một lần. |
| Dữ liệu | Buổi ở ngưỡng 2 giờ, bài tập hạn hôm qua/hôm nay VN, email stub lỗi lần đầu. |
| Các bước | Chạy job nhắc hai lần. HLV gửi cho A rồi cả lớp, thử chọn email khi không quyền. Khi có quyền, giả lập lỗi email rồi retry, kiểm inbox và Pickup. |
| Kỳ vọng | Nhắc buổi tới đúng người và không nhân đôi khi job lặp. Hạn quá khứ bị chặn. Bài tập gửi đúng phạm vi, email chỉ khi chọn và có quyền, lỗi email không hoàn tác nghiệp vụ. Học viên đánh dấu đã xem được. |
| Khả năng tự động hóa | Thêm job/email retry và message.email, spec hiện hữu còn mô tả email chưa hỗ trợ. |
| Test hiện có | [`B:ScheduledOperationsTests.cs#ClassAndSessionJobsNotifyOnceAndReleaseExpiredSeats`](../../backend/tests/SCMS.Tests/ScheduledOperationsTests.cs), [`B:TrainingExtendedServiceTests.cs#SendCoachMessageValidatorEnforcesUc46Rules`](../../backend/tests/SCMS.Tests/TrainingExtendedServiceTests.cs), [`E:integration/coach-class-message.spec.ts`](../../e2e/specs/integration/coach-class-message.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Reporting

<a id="rep-01"></a>
### REP-01 · Tổng báo cáo, ngày VN và quyền xuất

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-3.11`, `NFR-16`, `NFR-17` / `UC39` / — |
| Ưu tiên / mức | P1 / Integration |
| Điều kiện trước | Quản lý, Lễ tân có report.cash_own, HLV không có report.revenue. |
| Dữ liệu | Tiền mặt 100.000 ₫, QR 200.000 ₫, giao dịch trùng, đăng ký lớp miễn phí, bản ghi hai phía 00:00 VN. |
| Các bước | Gọi dashboard và các báo cáo với bộ lọc ngày/actor. Xuất xlsx/PDF và đối chiếu tổng, thử report/export với vai trò thiếu quyền. |
| Kỳ vọng | Doanh thu chỉ cộng khoản được ghi nhận, không nhân đôi giao dịch trùng, lớp miễn phí tính đúng lấp đầy. Bộ lọc áp theo ngày VN, quyền export giống báo cáo, dữ liệu xuất trùng kết quả lọc. |
| Khả năng tự động hóa | Bổ sung ma trận loại report, hai định dạng và nội dung file. |
| Test hiện có | [`B:ReportingPostgresTests.cs#RevenueAndOccupancyUseRecognizedPaymentsAndActiveFreeEnrollments`](../../backend/tests/SCMS.Tests/ReportingPostgresTests.cs), [`B:ReportingPostgresTests.cs#ReportEndpointsRejectInvalidFiltersAndUnauthorizedAccess`](../../backend/tests/SCMS.Tests/ReportingPostgresTests.cs) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Audit

<a id="aud-01"></a>
### AUD-01 · Audit chỉ thêm và lọc theo giờ VN

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-3.12`, `NFR-3`, `NFR-16`, `NFR-17` / `UC40` / — |
| Ưu tiên / mức | P0 / Integration |
| Điều kiện trước | Một thao tác đổi setting đã audit, role DB ứng dụng và Quản lý/Lễ tân. |
| Dữ liệu | Bản ghi hai bên mốc ngày VN, old/new/reason. |
| Các bước | Lọc audit theo actor/ngày/action bằng Quản lý, thử bằng Lễ tân. Trên fixture dùng role app thử UPDATE/DELETE và đối chiếu lại dòng audit. |
| Kỳ vọng | Chỉ Quản lý thấy audit, chi tiết gồm old/new/reason, ngày lọc đúng VN. DB chặn sửa/xóa, bản ghi vẫn nguyên. |
| Khả năng tự động hóa | Kiểm trigger riêng với đúng quyền DB và dữ liệu audit phát sinh. |
| Test hiện có | [`B:ManagerAuditApiTests.cs#AuditSearchUsesVietnamDatesAndReturnsMatchingDetail`](../../backend/tests/SCMS.Tests/ManagerAuditApiTests.cs), [`B:ManagerAuditApiTests.cs#StaffCannotReadAuditOrManageSettings`](../../backend/tests/SCMS.Tests/ManagerAuditApiTests.cs), [`E:audit-settings-prep.spec.ts`](../../e2e/specs/audit-settings-prep.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## System Settings

<a id="sys-01"></a>
### SYS-01 · Cấu hình giờ mở cửa và lưu đồng thời

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `FR-2.9`, `NFR-6`, `NFR-16` / `UC41` / — |
| Ưu tiên / mức | P0 / Integration + E2E |
| Điều kiện trước | Hai Quản lý đọc cùng rowVersion, thêm Lễ tân. Có bộ thiết lập Phụ lục B. |
| Dữ liệu | Hai bộ giờ hợp lệ khác nhau, bộ giờ không hợp lệ, rowVersion cũ. |
| Các bước | Gửi hai lượt cập nhật đồng thời trên cùng nhóm. Gửi dữ liệu lỗi và thử với Lễ tân. Đọc lại G17/P01 và audit. |
| Kỳ vọng | Một bộ giá trị thắng nguyên tử, lượt dùng version cũ nhận 409. Dữ liệu sai và thiếu quyền không đổi giá trị. P01 hiển thị giờ mới, có audit. |
| Khả năng tự động hóa | Giữ API/DB, thêm đối chiếu từng nhóm setting Phụ lục B. |
| Test hiện có | [`B:ManagerAuditApiTests.cs#ConcurrentEditsToSiblingSettingsHaveOneWinner`](../../backend/tests/SCMS.Tests/ManagerAuditApiTests.cs), [`B:ManagerAuditApiTests.cs#OpeningHoursAreAtomicAndVisibleOnThePublicPortal`](../../backend/tests/SCMS.Tests/ManagerAuditApiTests.cs), [`E:audit-settings-live.spec.ts`](../../e2e/specs/audit-settings-live.spec.ts), [`E:audit-settings-prep.spec.ts`](../../e2e/specs/audit-settings-prep.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |


## Yêu cầu phi chức năng liên miền

<a id="nfr-01"></a>
### NFR-01 · Responsive, ngôn ngữ, lỗi tại trường và xác nhận

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `NFR-8`, `NFR-9`, `NFR-10`, `NFR-11` / `UC10`, `UC32`, `UC36`, `UC38` / — |
| Ưu tiên / mức | P1 / E2E |
| Điều kiện trước | Browser sạch, tài khoản bốn cổng, có dữ liệu cho trạng thái mở dialog. |
| Dữ liệu | 360/390/768/1440 px, ngày VN và số tiền 500.000 ₫. |
| Các bước | Mở P02, M06, R01/R04, C03, G11 ở kích thước áp dụng. Chọn học viên tại quầy và mở modal. Thử dữ liệu sai và thao tác hủy rồi thoát ở bước xác nhận. |
| Kỳ vọng | Luồng thao tác sử dụng được theo phạm vi NFR-9, không tràn ngang vùng thao tác, ngôn ngữ/ngày/tiền đúng. Lỗi gắn trường, tác vụ hủy yêu cầu xác nhận. |
| Khả năng tự động hóa | Đồng bộ SCMS-81 để tránh sửa trùng. |
| Test hiện có | [`E:staff-reception-acceptance.spec.ts`](../../e2e/specs/staff-reception-acceptance.spec.ts), [`E:sidebar-layout.spec.ts`](../../e2e/specs/sidebar-layout.spec.ts), [`E:ui-copy-i18n-cleanup.spec.ts`](../../e2e/specs/ui-copy-i18n-cleanup.spec.ts) |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Phủ một phần. |

<a id="nfr-02"></a>
### NFR-02 · p95 demo và độ trễ webhook

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `NFR-19`, `NFR-20` / `UC19`, `UC29`, `UC35`, `UC39` / — |
| Ưu tiên / mức | P1 / System |
| Điều kiện trước | Môi trường demo dùng riêng, workload được duyệt, gateway test, đồng hồ đồng bộ. |
| Dữ liệu | 50 người dùng đồng thời, mix công khai/lịch/đơn, bản ghi correlation ID. |
| Các bước | Warm-up, chạy workload cố định và xuất percentile theo nhóm. Gửi webhook hợp lệ, đo từ nhận đến order đọc được là Đã thanh toán, đối chiếu chứng từ. |
| Kỳ vọng | p95 yêu cầu thông thường dưới 2 giây. Webhook đến lúc trạng thái cập nhật không quá 10 giây. Ghi sample size, error rate, cấu hình và số lần lặp. |
| Khả năng tự động hóa | Tự động hóa runner đo riêng, chờ chốt mix và route đo. |
| Test hiện có | — |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Chưa xác minh. |

<a id="nfr-03"></a>
### NFR-03 · Tích hợp cấu hình demo và HTTPS

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `NFR-5`, `NFR-7`, `NFR-13` / `UC01`, `UC35`, `UC49` / — |
| Ưu tiên / mức | P1 / System |
| Điều kiện trước | Phải có môi trường tách biệt, chứng chỉ và phê duyệt kết nối sandbox. |
| Dữ liệu | Email test, người dùng giả, đơn test, adapter AI mock. |
| Các bước | Kiểm tra compose và trạng thái API/DB, kết nối client qua HTTPS trên môi trường demo. Trong đợt đã duyệt, chạy một giao dịch sandbox đến webhook. Kiểm email sandbox và AI mock độc lập. |
| Kỳ vọng | Kết nối môi trường demo qua HTTPS, callback tương ứng đúng đơn, gửi email/AI đổi adapter theo cấu hình mà luồng nghiệp vụ giữ đúng hợp đồng. |
| Khả năng tự động hóa | Chờ cấp môi trường và quyền sandbox. Evidence tự động cho tiền giả ở PAY-01/PAY-02. |
| Test hiện có | — |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Chặn. |

<a id="nfr-04"></a>
### NFR-04 · Trình duyệt hỗ trợ, ứng dụng ngân hàng và múi giờ

| Thuộc tính | Nội dung |
|---|---|
| Yêu cầu / UC / quy tắc | `NFR-24`, `NFR-25` / `UC19`, `UC29`, `UC35` / — |
| Ưu tiên / mức | P2 / E2E |
| Điều kiện trước | Thiết bị demo, tài khoản giả, mã hoặc ảnh QR do sandbox cấp. |
| Dữ liệu | Chrome, Edge, Firefox, Safari hai phiên bản mới nhất tại thời điểm nghiệm thu, timezone hệ thống khác VN. |
| Các bước | Chạy smoke xem danh mục, đăng nhập, mở lịch và QR trên ma trận browser. Quét QR trong ứng dụng ngân hàng được phê duyệt, dừng trước xác nhận nếu chưa có quyền thực hiện thanh toán. Đổi timezone máy khách rồi so sánh giờ hiển thị. |
| Kỳ vọng | Luồng tương thích theo NFR-24. Ứng dụng ngân hàng nhận QR test đúng thông tin trước xác nhận. UI dùng UTC+7/VND trên cùng trung tâm khi đổi timezone máy khách. |
| Khả năng tự động hóa | Thiết bị và ứng dụng ngân hàng kiểm thủ công, browser smoke có thể tự động hóa sau. |
| Test hiện có | — |
| Thực thi | Chưa chạy trong phiên SQA. Bằng chứng tĩnh · Chỉ thủ công. |
