# Danh sách REST API chi tiết — SCMS / Kinetra

> [!NOTE]
> Tài liệu contract API chung cho cả **Backend (.NET 10)** và **Frontend (React 19 + TypeScript)**, phủ đủ **50 Use Case (`UC01`–`UC50`)**, **55 màn hình**, khớp 100% quy ước route trong `backend/AGENTS.md` và **35 mã quyền thật** trong `docs/db/v1.2-2026-12-02/schema.sql`.

---

## 0. Quy ước API dùng chung

- **Base URL (dev):** `http://localhost:5012` · **Health:** `GET /health`, `GET /health/ready` · **OpenAPI:** `GET /openapi/v1.json` · **Swagger UI:** `/swagger`
- **Xác thực:** Header `Authorization: Bearer <accessToken>` (trừ các endpoint `[AllowAnonymous]`).
- **Phân quyền:**
  - `Quản lý (MANAGER)` luôn qua mọi `[RequirePermission(...)]`.
  - `Học viên (MEMBER)` có quyền cố định trên tài nguyên của chính mình (`/me/...`).
  - `HLV (COACH)` & `Lễ tân (RECEPTIONIST)` kiểm tra theo 35 mã quyền trong `role_permissions` + kiểm tra phạm vi dữ liệu trong Service (sai phạm vi → `403 FORBIDDEN`).
- **Định dạng dữ liệu:**
  - JSON property: `camelCase`.
  - `DateOnly`: `"YYYY-MM-DD"` · `TimeOnly`: `"HH:mm"` · `DateTime`: ISO 8601 UTC (`"2026-12-02T11:00:00Z"`).
  - Tiền tệ: số nguyên VND (`1200000`).
  - `daysOfWeek`: mảng số nguyên ISO 8601 (`1 = Thứ 2 .. 7 = Chủ nhật`).
- **Phân trang chung (`PagedResult<T>`):** Query `?page=1&pageSize=20` (`pageSize` tối đa `100`).
  ```json
  { "items": [], "page": 1, "pageSize": 20, "totalCount": 120 }
  ```
- **JSON lỗi chuẩn (`ErrorResponse` — `GlobalExceptionMiddleware`):**
  ```json
  { "code": "FORBIDDEN", "message": "Bạn không có quyền thực hiện thao tác này.", "traceId": "0HN...", "errors": { "phone": ["..."] } }
  ```
  - `400`: `VALIDATION_ERROR` / `BUSINESS_RULE_VIOLATION` · `401`: `UNAUTHORIZED` · `403`: `FORBIDDEN` · `404`: `NOT_FOUND` · `409`: `CONFLICT` / `CONCURRENCY_CONFLICT` (`xmin`) / `DUPLICATE_CONFLICT` (`23505`) / `SCHEDULE_CONFLICT` (`23P01`) / `REFERENCE_CONFLICT` (`23503`) · `500`: `INTERNAL_SERVER_ERROR`.

---

# PHẦN 1 — FLOW 1–2–3 (ƯU TIÊN LÀM TRƯỚC)

---

## 1. Công khai (`Public` — `[AllowAnonymous]`) · `UC19` · Màn hình `P01`–`P05`

| Method | Route | UC / Màn hình | Request (Query / Body) | Response & Lưu ý |
|---|---|---|---|---|
| `GET` | `/api/public/landing` | `UC19` (`P01`) | — | `200`: `{ featuredSports[], activePlans[], openingHours[], openClassCount }` |
| `GET` | `/api/public/classes` | `UC19` (`P02`) | `?sportId=&courseId=&level=&fromDate=&toDate=&page=&pageSize=` | `200 PagedResult`: chỉ trả lớp `OPEN` (`DeletedAt == null`), kèm `seatsLeft`, `seatBadge` (`"AVAILABLE"` \| `"ALMOST_FULL"` khi ≤ 20% \| `"FULL"`), lịch lặp, giá, HLV |
| `GET` | `/api/public/classes/{id}` | `UC19` (`P03`) | Path `id` | `200`: chi tiết lớp (mục tiêu, đề cương, danh sách buổi `sessions[]`, phòng, HLV, giá, `seatsLeft`, `seatBadge`). `404` nếu là `DRAFT` |
| `GET` | `/api/public/membership-plans` | `UC19` (`P04`) | — | `200`: danh sách gói đang bán (`is_active = true`, `deleted_at IS NULL`) |
| `GET` | `/api/public/coaches` | `UC19` (`P05`) | `?sportId=&page=&pageSize=` | `200 PagedResult`: danh sách HLV công khai (ảnh, kinh nghiệm, chuyên môn, `avgRating` chỉ hiện khi ≥ 3 lượt đánh giá) |
| `GET` | `/api/public/coaches/{id}` | `UC19` (`P05`) | Path `id` | `200`: hồ sơ công khai HLV + `openClasses[]` đang mở đăng ký |
| `GET` | `/api/public/opening-hours` | `UC19` (`P01`) | — | `200`: giờ mở cửa theo 7 thứ trong tuần (đọc từ `system_settings`) |

---

## 2. Xác thực & Tài khoản (`Auth`) · `UC01`–`UC06` · Màn hình `A01`–`A05`

| Method | Route | Quyền | UC / Màn hình | Request | Response & Lưu ý |
|---|---|---|---|---|---|
| `POST` | `/api/auth/register/send-otp` | Public | `UC01` (`A02`) | `{ email, fullName, dateOfBirth, gender, phone? }` | `200`: kiểm tra hồ sơ rồi gửi OTP. `409 EMAIL_ALREADY_REGISTERED` hoặc `ACCOUNT_UNACTIVATED` |
| `POST` | `/api/auth/register/verify-otp` | Public | `UC01` (`A02`) | `{ email, otpCode }` | `200`: `{ verificationToken }` |
| `POST` | `/api/auth/register/complete` | Public | `UC01` (`A02`) | `{ verificationToken, fullName, dateOfBirth, gender, phone?, password, confirmPassword, aiConsent? }` | `201`: tạo Học viên và phiên đăng nhập |
| `POST` | `/api/auth/activate/send-otp` | Public | `UC02` (`A03`) | `{ email }` | `200`: gửi OTP cho tài khoản `PENDING_ACTIVATION`. Lỗi gồm `404 EMAIL_NOT_REGISTERED`, `400 ACCOUNT_ALREADY_ACTIVE`, `403 ACCOUNT_LOCKED` |
| `POST` | `/api/auth/activate/verify-otp` | Public | `UC02` (`A03`) | `{ email, otpCode }` | `200`: `{ verificationToken }` |
| `POST` | `/api/auth/activate/complete` | Public | `UC02` (`A03`) | `{ verificationToken, password, confirmPassword }` | `200`: chuyển tài khoản sang `ACTIVE` và tạo phiên đăng nhập |
| `POST` | `/api/auth/login` | Public | `UC03` (`A01`) | `{ email, password }` | `200`: tạo phiên đăng nhập. Sai thông tin → `401 INVALID_CREDENTIALS`. Tạm khóa → `423 ACCOUNT_TEMP_LOCKED`. Chưa kích hoạt hoặc đã khóa → `403` |
| `POST` | `/api/auth/refresh` | Public | `UC03` | `{ refreshToken }` | `200`: `{ accessToken, refreshToken, expiresAt }`. Cặp token cũ hết hiệu lực ngay |
| `POST` | `/api/auth/logout` | Auth | `UC04` | `{ refreshToken }` | `204`: thu hồi phiên ứng với access token và refresh token gửi kèm |
| `POST` | `/api/auth/forgot-password/send-otp` | Public | `UC05` (`A04`) | `{ email }` | `200`: phản hồi chung cho mọi email hợp lệ. Chỉ gửi OTP nếu tài khoản đang hoạt động |
| `POST` | `/api/auth/forgot-password/verify-otp` | Public | `UC05` (`A04`) | `{ email, otpCode }` | `200`: `{ verificationToken }` |
| `POST` | `/api/auth/forgot-password/reset` | Public | `UC05` (`A04`) | `{ verificationToken, newPassword, confirmPassword }` | `200`: `{ message }`. Thu hồi toàn bộ phiên cũ |
| `POST` | `/api/auth/change-password` | Auth | `UC06` (`A05`) | `{ currentPassword, newPassword, confirmPassword }` | `200`: `{ message }`. Thu hồi các phiên khác, giữ phiên hiện tại và xóa cờ mật khẩu tạm |
| `GET` | `/api/auth/me` | Auth | Chung | — | `200`: `{ id, email, phone, fullName, roleCode, memberCode, mustChangePassword, permissions[] }` |

- `dateOfBirth` dùng `YYYY-MM-DD`, `gender` nhận `MALE`, `FEMALE`, `OTHER`. `aiConsent` mặc định `false`.
- Các API gửi OTP trả `cooldownSeconds`, `expiresInSeconds`, `maxAttempts`. Quên mật khẩu trả thêm `message`. Giá trị mặc định là 60 giây chờ, 300 giây hiệu lực và tối đa 5 lần nhập sai. Có thể cấu hình trong `system_settings`.
- Gửi lại thay thế OTP cũ cùng mục đích. `verificationToken` chỉ dùng một lần cho đúng mục đích và hết hạn cùng OTP. Lỗi xác minh dùng `OTP_INVALID`, `OTP_EXPIRED`, `OTP_MAX_ATTEMPTS`. Phản hồi khi nhập sai mã có `attemptsRemaining` nếu đã ghi nhận lượt thử.
- `OTP_RESEND_COOLDOWN` và `ACCOUNT_TEMP_LOCKED` trả `retryAfterSeconds` và header `Retry-After`. Request vượt giới hạn tần suất theo IP trả `429 TOO_MANY_REQUESTS`. OTP đăng ký hoặc kích hoạt gửi lỗi trả `503 OTP_DELIVERY_FAILED`.
- Phiên đăng nhập trả `{ accessToken, refreshToken, expiresAt, mustChangePassword, user, permissions[] }`. `user` có cùng cấu trúc với `/api/auth/me`. Nhân sự dùng mật khẩu tạm gọi được API đổi mật khẩu và đăng xuất. Các API cần phiên thông thường trả `403 PASSWORD_CHANGE_REQUIRED`.

---

## 3. Hồ sơ, Thành viên, Nhân sự & Phân quyền (`Identity`) · `UC07`–`UC13`, `UC18`

| Method | Route | Quyền | UC / Màn hình | Request | Response & Lưu ý |
|---|---|---|---|---|---|
| `GET` | `/api/members/me/profile` | `MEMBER` | `UC07` (`M02`) | — | `200`: hồ sơ cá nhân (`email` chỉ đọc, `phone?` tùy chọn), mục tiêu, chấn thương, người liên hệ khẩn cấp, `aiConsent`, `healthDeclaration` (mảng 9 câu PAR-Q+ gồm `true`/`false`/`null` cho câu bỏ trống, hoặc `null` nếu chưa khai báo), `hasHealthFlag` |
| `PUT` | `/api/members/me/profile` | `MEMBER` | `UC07` (`M02`) | `{ fullName, dateOfBirth?, gender?, phone?, avatarUrl?, trainingGoal?, injuryNotes?, emergencyContactName?, emergencyContactPhone?, aiConsent, healthDeclaration? }` | `200`: dưới 16t thiếu người liên hệ khẩn cấp → `400`; `healthDeclaration` nhận mảng 9 `bool?` (`true` = Có, `false` = Không, `null` = Bỏ trống), bỏ qua field này sẽ giữ nguyên khai báo cũ; câu 8 (index 7 — mang thai/mới sinh) chỉ áp dụng khi `gender = FEMALE` (khác Nữ tự lưu `null`) |
| `POST` | `/api/users/me/change-email/send-otp` | Auth | `UC08` (`M03`) | `{ currentPassword, newEmail }` | `200`: kiểm tra mật khẩu + Email mới chưa dùng (`409`), gửi OTP tới `newEmail` |
| `POST` | `/api/users/me/change-email/confirm` | Auth | `UC08` (`M03`) | `{ newEmail, otpCode }` | `200`: đổi Email đăng nhập + thu hồi phiên + ghi `audit_logs` |
| `GET` | `/api/members` | `member.view` | `UC10`, `UC11` (`R01`, `G02`) | `?search=&membershipStatus=&classId=&status=&page=&pageSize=` | `200 PagedResult`: tìm theo Email / SĐT / `memberCode` / tên, kèm trạng thái gói hiện tại & ngày hết hạn |
| `POST` | `/api/members/register-on-behalf` | `member.register` | `UC09` (`R03`) | `{ email, fullName, dateOfBirth, gender, phone?, emergencyContactName?, emergencyContactPhone? }` | `201`: trả hồ sơ `PENDING_ACTIVATION` và gửi email hướng dẫn tự kích hoạt qua UC02. Giữ phiên đăng nhập của nhân viên. Nếu gửi và xếp hàng thử lại đều lỗi, trả `503 ACTIVATION_GUIDE_UNAVAILABLE`; tài khoản đã được lưu. |
| `GET` | `/api/members/{id}` | `member.view` | `UC10`, `UC11` (`R02`, `G02`) | Path `id` | `200`: thông tin, gói, lớp, đơn, check-in. **Lễ tân bị ẩn hoàn toàn** `injuryNotes`, `healthDeclaration`; Quản lý được xem (chỉ đọc) |
| `PUT` | `/api/members/{id}` | `member.edit` | `UC11` (`G02`, `R02`) | `{ fullName, dateOfBirth?, gender?, phone?, emergencyContact... }` | `200`: cập nhật hồ sơ thành viên |
| `POST` | `/api/members/{id}/lock` | `member.lock` | `UC11` (`G02`, `R02`) | `{ reason }` | `200`: khóa tài khoản Học viên (giữ nguyên gói/lớp đã trả) + `audit_logs` |
| `POST` | `/api/members/{id}/unlock` | `member.lock` | `UC11` (`G02`, `R02`) | `{ reason? }` | `200`: mở khóa tài khoản + `audit_logs` |
| `POST` | `/api/members/{id}/change-email/send-otp` | `member.change_email` | `UC08` (`R02`) | `{ newEmail }` | `200`: Lễ tân đổi Email hộ (mất Email cũ / nhập nhầm khi đăng ký hộ) |
| `POST` | `/api/members/{id}/change-email/confirm` | `member.change_email` | `UC08` (`R02`) | `{ newEmail, otpCode, reason }` | `200`: cập nhật Email + thu hồi phiên + `audit_logs` |
| `GET` | `/api/staff` | `MANAGER` | `UC12` (`G03`) | `?roleCode=&status=&search=&page=&pageSize=` | `200 PagedResult`: danh sách HLV, Lễ tân, Quản lý kèm `sportIds` |
| `POST` | `/api/staff` | `MANAGER` | `UC12` (`G03`) | `{ email, fullName, phone?, roleCode, sportIds? }` | `201`: tạo nhân sự kèm `temporaryPassword` (chỉ trả 1 lần, `mustChangePassword = true`) + `audit_logs` |
| `PUT` | `/api/staff/{id}` | `MANAGER` | `UC12` (`G03`) | `{ fullName, phone?, sportIds? }` | `200` cập nhật nhân sự. Chỉ HLV được gán môn. Bỏ qua sportIds để giữ nguyên, gửi [] để xóa hết |
| `POST` | `/api/staff/{id}/reset-password` | `MANAGER` | `UC12` (`G03`) | — | `200`: `{ temporaryPassword }`, bật `mustChangePassword = true`, thu hồi phiên + `audit_logs` |
| `POST` | `/api/staff/{id}/lock` | `MANAGER` | `UC12` (`G03`) | `{ reason }` | `200`: khóa nhân sự. Chặn tự khóa (`400`), chặn khóa Quản lý cuối (`400`), **chặn khóa HLV còn buổi tương lai** (`409` kèm danh sách `upcomingSessions[]`) |
| `POST` | `/api/staff/{id}/unlock` | `MANAGER` | `UC12` (`G03`) | `{ reason? }` | `200`: mở khóa nhân sự + `audit_logs` |
| `GET` | `/api/permissions/matrix` | `MANAGER` | `UC13` (`G04`) | — | `200`: 33 quyền theo nhóm + trạng thái bật/tắt, `isCore`, `parentId` của `COACH` và `RECEPTIONIST` |
| `PUT` | `/api/permissions/roles/{roleCode}` | `MANAGER` | `UC13` (`G04`) | `{ enabledPermissionCodes[] }` | `200`: chỉ cho `COACH`/`RECEPTIONIST`; chặn tắt quyền lõi, kiểm tra quyền phụ thuộc, xóa cache quyền + `audit_logs` |
| `POST` | `/api/permissions/roles/{roleCode}/reset-defaults` | `MANAGER` | `UC13` (`G04`) | — | `200`: khôi phục mặc định theo `is_default` + xóa cache + `audit_logs` |
| `GET` | `/api/coaches/me/profile` | `coach_profile.edit_own` | `UC18` (`C08`) | — | `200`: hồ sơ công khai của HLV đang đăng nhập |
| `PUT` | `/api/coaches/{id}/profile` | `coach_profile.edit_own` hoặc `MANAGER` | `UC18` (`C08`) | `{ avatarUrl?, bio?, yearsExperience?, specialties?, certifications? }` | `200`: HLV chỉ sửa được của chính mình (`403` nếu sửa người khác) |

---

## 4. Gói thành viên, Check-in & Phiếu hỗ trợ (`Membership` & `Support`) · `UC10`, `UC14`–`UC17`

| Method | Route | Quyền | UC / Màn hình | Request | Response & Lưu ý |
|---|---|---|---|---|---|
| `GET` | `/api/membership-plans` | `MANAGER` hoặc `membership.sell` | `UC14` (`G05`, `R04`) | `?includeInactive=false&page=&pageSize=` | `200 PagedResult`: danh sách gói (`DeletedAt == null`) |
| `POST` | `/api/membership-plans` | `MANAGER` | `UC14` (`G05`) | `{ name, price, durationDays, description?, isActive }` | `201`: trùng tên trả `409` |
| `PUT` | `/api/membership-plans/{id}` | `MANAGER` | `UC14` (`G05`) | `{ name, price, durationDays, description?, isActive }` | `200`: sửa gói (không ảnh hưởng gói hội viên đã mua) |
| `DELETE` | `/api/membership-plans/{id}` | `MANAGER` | `UC14` (`G05`) | — | `204`: xóa mềm `deleted_at` |
| `GET` | `/api/memberships/me` | `MEMBER` | `UC15` (`M04`) | — | `200`: `{ activeMembership?, queuedMemberships[], history[], maxRemainingDays }` |
| `POST` | `/api/memberships/preview` | `MEMBER` hoặc `membership.sell` | `UC15` (`M05`, `R04`) | `{ memberId?, planId }` | `200`: `{ startDate, endDate, price, totalRemainingDays, maxRemainingDays, exceeds180DayCap } (tên cờ giữ tương thích, so với trần cấu hình)` |
| `POST` | `/api/memberships/purchase` | `MEMBER` hoặc `membership.sell` | `UC15` (`M05`, `R04`) | `{ memberId?, planId, paymentMethod }` | `201`: kiểm tra trần cấu hình (mặc định 180 ngày) (`BR-10`), tối đa 1 đơn gói `PENDING`; tạo `Order` (hạn 15p) kèm thông tin QR nếu `VIETQR` |
| `POST` | `/api/memberships/{id}/adjust-days` | `membership.adjust` | `UC16` (`R02`, `G02`) | `{ addedDays, reason }` | `200`: cộng bù ngày (được vượt trần cấu hình), tự tịnh tiến gói `QUEUED` phía sau, lưu `membership_adjustments` + `audit_logs` |
| `POST` | `/api/check-ins` | `checkin.create` | `UC10` (`R01`) | `{ memberId }` | `201`: ghi nhận lượt vào cho mọi trạng thái thành viên (không chặn dù hết gói hoặc chưa kích hoạt/đã khóa, `BR-13`; tự bỏ qua gói `ACTIVE` đã quá ngày hết hạn), trả `{ checkInId, checkedInAt, membershipStatus, expiresOn }` |
| `GET` | `/api/check-ins` | `member.view` | `UC10` (`R02`) | `?memberId=&fromDate=&toDate=&page=&pageSize=` | `200 PagedResult`: lịch sử lượt vào |
| `GET` | `/api/support-tickets` | `MEMBER` (chỉ của mình) hoặc `ticket.handle` | `UC17` (`M12`, `R10`) | `?status=&category=&memberId=&page=&pageSize=` | `200 PagedResult`: danh sách phiếu hỗ trợ |
| `POST` | `/api/support-tickets` | `MEMBER` / `ticket.facility` / `ticket.handle` | `UC17` (`M12`, `R10`, `C09`) | `{ ownerId?, category, title, content, roomId?, equipmentId? }` | `201`: tiêu đề `1–150` ký tự, nội dung `1–2.000` ký tự; `category = FACILITY` bắt buộc `roomId` và `equipmentId` thuộc phòng đó |
| `GET` | `/api/support-tickets/changes` | Chủ phiếu hoặc `ticket.handle` | `UC17` (`M12`, `R10`, `C09`) | `?since=<guid>` tùy chọn | `200` GUID phiên bản theo phạm vi. Trả ngay khi chưa có phiên bản hoặc có thay đổi, chờ tối đa 20 giây nếu chưa đổi. |
| `GET` | `/api/support-tickets/{id}` | Chủ phiếu hoặc `ticket.handle` | `UC17` (`M12`, `R10`) | Path `id` | `200`: chi tiết phiếu + `replies[]` (`403` nếu HV xem phiếu người khác) |
| `POST` | `/api/support-tickets/{id}/replies` | Chủ phiếu hoặc `ticket.handle` | `UC17` (`M12`, `R10`) | `{ content }` | `201`: nội dung `1–2.000` ký tự; từ chối nếu phiếu đã `DONE`; tạo thông báo trong ứng dụng (`TICKET_REPLIED`) cho chủ phiếu khi người khác phản hồi |
| `PATCH` | `/api/support-tickets/{id}/status` | `ticket.handle` | `UC17` (`R10`) | `{ status }` | `200`: chuyển trạng thái một chiều `NEW` → `IN_PROGRESS` → `DONE`, khóa phiếu khi `DONE`; tạo thông báo (`TICKET_UPDATED`) cho chủ phiếu |

---

## 5. Danh mục, Phòng, Thiết bị, Khóa học, Chặn phòng & Ngày lễ (`Catalog`) · `UC20`–`UC22`, `UC25`–`UC26`

| Method | Route | Quyền | UC / Màn hình | Request | Response & Lưu ý |
|---|---|---|---|---|---|
| `GET` | `/api/sports` | Auth | `UC20` (`G06`) | `?page=&pageSize=` | `200 PagedResult`: môn học (`DeletedAt == null`) |
| `POST` | `/api/sports` | `MANAGER` | `UC20` (`G06`) | `{ name, description? }` | `201`: trùng tên không phân biệt hoa thường → `409` |
| `PUT` | `/api/sports/{id}` | `MANAGER` | `UC20` (`G06`) | `{ name, description? }` | `200` |
| `DELETE` | `/api/sports/{id}` | `MANAGER` | `UC20` (`G06`) | — | `204`: xóa mềm `deleted_at` (chặn nếu còn khóa/lớp đang hoạt động → `409`) |
| `GET` | `/api/rooms` | Auth | `UC21` (`G07`) | `?sportId=&status=&minCapacity=&page=&pageSize=` | `200 PagedResult`: phòng kèm `sports[]` và thiết bị |
| `GET` | `/api/rooms/{id}` | Auth | `UC21` (`G07`) | Path `id` | `200`: chi tiết phòng, ảnh, môn phù hợp, `equipments[]`, `closures[]` |
| `POST` | `/api/rooms` | `MANAGER` | `UC21` (`G07`) | `{ name, roomType, capacity, areaM2?, location?, description?, imageUrls?, sportIds[], status }` | `201` |
| `PUT` | `/api/rooms/{id}` | `MANAGER` | `UC21` (`G07`) | Như `POST` | `200`: chặn gỡ môn khỏi `sportIds` (`409`) nếu phòng còn lớp `DRAFT`/`OPEN`/`IN_PROGRESS` của môn đó (`BR-15`) + `audit_logs` |
| `PUT` | `/api/rooms/{id}/equipment` | `MANAGER` | `UC21` (`G07`) | `{ items: [{ equipmentId, totalQty, brokenQty }] }` | `200`: kiểm tra `brokenQty <= totalQty` (`400`) |
| `GET` | `/api/equipment` | Auth | `UC21` (`G08`) | `?page=&pageSize=` | `200 PagedResult`: danh mục thiết bị |
| `POST` | `/api/equipment` | `MANAGER` | `UC21` (`G08`) | `{ name, category, unit }` | `201` |
| `PUT` | `/api/equipment/{id}` | `MANAGER` | `UC21` (`G08`) | `{ name, category, unit }` | `200` |
| `DELETE` | `/api/equipment/{id}` | `MANAGER` | `UC21` (`G08`) | — | `204`: xóa mềm (`deleted_at`); trả `409` nếu thiết bị đang gắn trong phòng hoặc đã có phiếu báo hỏng |
| `GET` | `/api/courses` | Auth | `UC22` (`G09`) | `?sportId=&status=&page=&pageSize=` | `200 PagedResult`: khóa học (`DeletedAt == null`) |
| `GET` | `/api/courses/{id}` | Auth | `UC22` (`G09`) | Path `id` | `200`: chi tiết khóa học (mục tiêu, đề cương, số buổi chuẩn, sĩ số tối thiểu) |
| `POST` | `/api/courses` | `MANAGER` | `UC22` (`G09`) | `{ sportId, name, level?, standardSessions, minStudents?, learningOutcomes?, syllabus? }` | `201` |
| `PUT` | `/api/courses/{id}` | `MANAGER` | `UC22` (`G09`) | Như `POST` | `200`. **Chặn sửa (`409`) nếu khóa đang có lớp `OPEN` hoặc `IN_PROGRESS`** (`FR-2.19`) |
| `POST` | `/api/courses/{id}/discontinue` | `MANAGER` | `UC22` (`G09`) | — | `200`: chuyển sang `DISCONTINUED` (dùng khi khóa từng có lớp) + `audit_logs` |
| `POST` | `/api/courses/{id}/reopen` | `MANAGER` | `UC22` (`G09`) | — | `200`: mở lại khóa từ `DISCONTINUED` → `ACTIVE` (yêu cầu môn học đang `ACTIVE`) + `audit_logs` |
| `DELETE` | `/api/courses/{id}` | `MANAGER` | `UC22` (`G09`) | — | `204`: xóa mềm (chỉ cho khi chưa từng có lớp; nếu từng có lớp → `409`) + `audit_logs` |
| `GET` | `/api/room-closures` | Quản lý, HLV, Lễ tân (chỉ Quản lý đọc ghi chú) | `UC25` (`G13`) | `?roomId=&fromDate=&toDate=&page=&pageSize=` | `200 PagedResult` |
| `POST` | `/api/room-closures/preview-conflicts` | `MANAGER` | `UC25` (`G13`) | `{ roomId, startsAt, endsAt, startNow? }` | `200`: `{ affectedSessions[] }` các buổi bị trùng |
| `POST` | `/api/room-closures` | `MANAGER` | `UC25` (`G13`) | `{ roomId, startNow?, closureType, startsAt, endsAt, reason?, sessionActions[] }` | `201` lưu cùng một giao dịch, mỗi buổi trùng cần đúng một phương án (CANCEL, RESCHEDULE). Từ chối toàn bộ nếu thiếu hoặc có xung đột |
| `PUT` | `/api/room-closures/{id}` | `MANAGER` | `UC25` (`G13`) | `{ closureType, startsAt, endsAt, reason?, sessionActions[] }` | `200` lưu cùng một giao dịch, mỗi buổi trùng cần đúng một phương án (CANCEL, RESCHEDULE). Từ chối toàn bộ nếu thiếu hoặc có xung đột |
| `GET` | `/api/room-closures/{id}/affected-sessions` | `MANAGER` | `UC25` (`G13`) | — | `200`: `{ affectedSessions[] }` hàng đợi buổi `SCHEDULED` còn trùng cần xử lý qua `UC30` |
| `DELETE` | `/api/room-closures/{id}` | `MANAGER` | `UC25` (`G13`) | — | `204`: hủy chặn (không tự khôi phục buổi đã hủy) + `audit_logs` |
| `GET` | `/api/holiday-closures` | Auth | `UC26` (`G14`) | `?year=` | `200`: danh sách ngày nghỉ lễ |
| `POST` | `/api/holiday-closures/preview-conflicts` | `MANAGER` | `UC26` (`G14`) | `{ startDate, endDate }` | `200`: `{ affectedSessions[] }` |
| `POST` | `/api/holiday-closures` | `MANAGER` | `UC26` (`G14`) | `{ name, startDate, endDate, sessionActions[] }` | `201` lưu cùng một giao dịch, mỗi buổi trùng cần đúng một phương án (CANCEL, RESCHEDULE, PUSH_TO_END). Từ chối toàn bộ nếu thiếu hoặc có xung đột |
| `PUT` | `/api/holiday-closures/{id}` | `MANAGER` | `UC26` (`G14`) | `{ name, startDate, endDate, sessionActions[] }` | `200` lưu cùng một giao dịch, mỗi buổi trùng cần đúng một phương án (CANCEL, RESCHEDULE, PUSH_TO_END). Từ chối toàn bộ nếu thiếu hoặc có xung đột |
| `GET` | `/api/holiday-closures/{id}/affected-sessions` | `MANAGER` | `UC26` (`G14`) | — | `200`: `{ affectedSessions[] }` hàng đợi buổi `SCHEDULED` còn rơi vào ngày nghỉ |
| `POST` | `/api/holiday-closures/{id}/sessions/{sessionId}/push-to-end` | `MANAGER` | `UC26` (`G14`) | `{ isEmergency, reason? }` | `200`: dời 1 buổi xuống cuối khóa (áp chính sách 12h/khẩn cấp, bỏ qua ngày nghỉ & phòng chặn, cập nhật `endDate` lớp) + thông báo + `audit_logs` |
| `DELETE` | `/api/holiday-closures/{id}` | `MANAGER` | `UC26` (`G14`) | — | `204`: xóa mềm + `audit_logs` |
| `POST` | `/api/uploads/images` | Auth *(phân quyền theo `category`)* | `UC07`, `UC18`, `UC20`, `UC21` | `multipart/form-data`: `file` (≤ 5 MB, JPG/PNG/WEBP kiểm tra magic bytes), `category` (`avatars`\|`coaches`\|`sports`\|`rooms`\|`general`) | `201`: `{ url, contentType, sizeBytes }` phục vụ tĩnh tại `/uploads/{category}/{file}` |

---

## 6. Lớp học, Sinh lịch, Buổi học & Đăng ký lớp (`Scheduling` & `Enrollment`) · `UC23`–`UC24`, `UC27`–`UC34`

| Method | Route | Quyền | UC / Màn hình | Request | Response & Lưu ý |
|---|---|---|---|---|---|
| `GET` | `/api/classes` | Auth | `UC24` (`G11`, `R05`) | `?sportId=&courseId=&coachId=&status=&page=&pageSize=` | `200 PagedResult`: danh sách lớp (`DeletedAt == null`) |
| `GET` | `/api/classes/{id}` | Auth | `UC24`, `UC34` (`G11`, `C02`) | Path `id` | `200`: chi tiết lớp, danh sách buổi `sessions[]`, sĩ số, học viên đã thanh toán (`roster[]` gồm họ tên, mã, giới tính, tuổi; `trainingGoal`, `hasHealthFlag`, `injuryNote`, `aiConsent` chỉ trả cho HLV phụ trách, HLV dạy thay trong ngày dạy và `MANAGER`, vai trò khác nhận `null`) |
| `GET` | `/api/classes/eligible-rooms` | `MANAGER` | `UC23` (`G10`) | `?courseId=&maxStudents=` | `200`: lọc phòng `ACTIVE`, khớp môn trong `room_sports`, `capacity >= maxStudents` |
| `POST` | `/api/classes/preview-schedule` | `MANAGER` | `UC23` (`G10`) | `{ courseId, coachId, roomId, startDate, daysOfWeek[], startTime, endTime }` | `200`: `{ endDate, sessions[], conflicts[] }` — tự bỏ qua ngày lễ, sinh đủ `standardSessions`, chỉ rõ xung đột phòng/HLV/chặn phòng |
| `POST` | `/api/classes` | `MANAGER` | `UC23` (`G10`) | `{ courseId, name, coachId, roomId, maxStudents, price, startDate, daysOfWeek[], startTime, endTime }` | `201`: tạo lớp `DRAFT` + sinh hàng loạt `sessions` |
| `PUT` | `/api/classes/{id}` | `MANAGER` | `UC24` (`G11`) | `{ name?, price?, maxStudents? }` | `200`: sửa giá chỉ khi `DRAFT`; sau khi `OPEN` chỉ cho **tăng** `maxStudents` ≤ `room.capacity` (dùng `xmin`) |
| `POST` | `/api/classes/{id}/open` | `MANAGER` | `UC24` (`G11`) | — | `200`: `DRAFT → OPEN`, kích hoạt buổi sang `SCHEDULED` (`btree_gist` khóa trùng phòng) |
| `DELETE` | `/api/classes/{id}` | `MANAGER` | `UC24` (`G11`) | — | `204`: chỉ xóa mềm được khi `DRAFT` (`400` nếu đã `OPEN`) |
| `POST` | `/api/classes/{id}/change-coach` | `MANAGER` | `UC31` (`G11`) | `{ newCoachId, reason }` | `200`: đổi HLV cho mọi buổi chưa diễn ra, kiểm tra trùng lịch HLV, thông báo học viên + `audit_logs` |
| `POST` | `/api/classes/{id}/cancel` | `MANAGER` | `UC32` (`G11`) | `{ reason }` | `200`: hủy cả lớp `OPEN`, chuyển `enrollments` đã trả sang chờ chọn phương án (`BR-6`), thông báo + `audit_logs` |
| `GET` | `/api/sessions/shared-classes` | `MANAGER` | `UC30` | `?classId=` | `200` danh sách mã lớp có chung học viên đã đăng ký hoặc giữ chỗ còn hạn, dùng để đánh dấu ô lịch trùng |
| `POST` | `/api/sessions` | `MANAGER` | `UC30` (`G11`, `G12`) | `{ classId, roomId, coachId, startsAt, endsAt, sessionType, makeupForSessionId?, cancelOriginal?, isEmergency, reason? }` | `200` thêm EXTRA hoặc MAKEUP. Có thể hủy buổi gốc trong cùng giao dịch, không phát sinh học phí |
| `GET` | `/api/sessions` | `schedule.view_all` hoặc `MANAGER` | `UC30` (`G12`, `C01`) | `?fromDate=&toDate=&roomId=&coachId=&classId=` | `200`: lịch trung tâm theo phòng hoặc HLV (loại bỏ buổi của lớp `DRAFT`) |
| `PUT` | `/api/sessions/{id}/reschedule` | `MANAGER` | `UC30` (`G12`) | `{ newStartsAt, newEndsAt, newRoomId, isEmergency, reason }` | `200`: chỉ buổi `SCHEDULED` chưa bắt đầu; giờ quy định 12 giờ (trừ `isEmergency`); thời điểm mới không ở quá khứ, thời lượng 30–240 phút, không rơi vào ngày nghỉ lễ; phòng hợp môn & đủ sức chứa; không trùng phòng/HLV/lịch học viên hoặc giữ chỗ còn hạn/chặn phòng (không vượt được); lý do 5–500 ký tự khi khẩn cấp; thông báo + `audit_logs` |
| `POST` | `/api/sessions/{id}/cancel` | `MANAGER` | `UC30` (`G12`) | `{ isEmergency, reason }` | `200`: hủy 1 buổi + thông báo + `audit_logs` |
| `POST` | `/api/sessions/{id}/substitute-coach` | `MANAGER` | `UC31` (`G12`) | `{ substituteCoachId, reason }` | `200`: gán dạy thay đúng bộ môn 1 buổi, kiểm tra trùng lịch HLV, thông báo + `audit_logs` |
| `POST` | `/api/enrollments` | `MEMBER` hoặc `enrollment.create` | `UC27` (`P03`, `R05`) | `{ classId, memberId?, paymentMethod? }` | `201`: hỗ trợ đăng ký hộ cho Học viên `PENDING_ACTIVATION` (`FR-1.2`), chặn khi buổi đầu đã bắt đầu, kiểm tra `BR-2` (trùng giờ), `BR-9` (cùng môn), `xmin` chống oversell; lớp `0₫` → `ENROLLED` ngay; lớp có phí → tạo `Order` 15p; ghi `audit_logs` khi đăng ký hộ |
| `POST` | `/api/enrollments/{id}/cancel` | Chủ đơn hoặc `enrollment.cancel` | `UC28` (`M07`, `R02`) | `{ reason? }` | `200`: hủy đơn `PENDING` bất cứ lúc nào; hủy `ENROLLED` chỉ trước buổi đầu (không hoàn tiền), nhả chỗ ngay |
| `POST` | `/api/enrollments/{id}/cancelled-class-choice` | `MEMBER` | `UC33` (`M10`) | `{ choice: "REFUND" \| "TRANSFER", targetClassId? }` | `200`: chọn hoàn tiền hoặc chuyển lớp khác (trả kèm `priceDiff` và `orderId` nếu cần đóng thêm). Quá `choiceDeadline` thì Học viên/Lễ tân nhận `400`; đăng ký `PENDING_DECISION` chỉ `MANAGER` xử lý; đang có đơn chênh lệch chưa trả thì `409` |
| `GET` | `/api/members/me/dashboard` | `MEMBER` | `M01` | — | `200`: `{ upcomingSessions[], activeMembership?, pendingOrders[], todoItems[] }` |
| `GET` | `/api/members/me/schedule` | `MEMBER` | `UC29` (`M07`) | `?fromDate=&toDate=` | `200`: lịch buổi học + tab `pendingOrders[]` + cờ `canCancel` |
| `GET` | `/api/coaches/me/schedule` | `COACH` | `UC34` (`C01`) | `?fromDate=&toDate=` | `200`: lịch dạy của HLV (gồm buổi dạy thay `isSubstitute = true`) |

---

## 7. Thanh toán, Biên nhận, Cần xử lý & Hoàn tiền (`Billing`) · `UC35`–`UC38`

| Method | Route | Quyền | UC / Màn hình | Request | Response & Lưu ý |
|---|---|---|---|---|---|
| `GET` | `/api/orders` | `MEMBER` (chỉ của mình) hoặc `payment.cash`/`receipt.print` | `UC35`, `UC38` (`M07`, `R07`) | `?date=&status=&orderType=&memberId=&page=&pageSize=` | `200 PagedResult`: danh sách đơn hàng |
| `GET` | `/api/orders/{id}` | Chủ đơn hoặc `payment.cash`/`payment.qr`/`receipt.print` | `UC35` (`M06`, `R07`) | Path `id` | `200`: chi tiết đơn, `qrContent`, `transferContent`, `accountName`, `accountNumber`, `amount`, `expiresAt`, `status` (dùng để FE polling) |
| `POST` | `/api/orders/{id}/cancel` | Chủ đơn, Lễ tân có `membership.sell` hoặc Quản lý | `UC15`, `UC35` | ID đơn mua gói, không cần body | `400`: loại đơn không hỗ trợ. `204`: đơn và gói đã hủy; gửi lại an toàn. `409`: đã hết hạn hoặc đã xử lý. `503`: chưa xác nhận hủy QR với payOS. |
| `POST` | `/api/orders/{id}/qr` | Chủ đơn hoặc `payment.qr` | `UC35` (`M06`, `R07`) | Path `id` | `200`: tạo QR hoặc trả QR cũ trong hạn đơn, không gia hạn; `transferContent` = `DH` + ID đơn dạng base36, `orderCode` trong hệ thống vẫn `DH` + 8 chữ số. Tối đa 3 QR mới/tài khoản Học viên tự thanh toán trong 15 phút trượt, hủy đơn vẫn tính. Lần vượt hạn mức trả `429 RATE_LIMIT_EXCEEDED` cùng `Retry-After` và `retryAfterSeconds` (đến khi vừa hết 5 phút chặn vừa còn lượt) |
| `POST` | `/api/orders/{id}/cash` | `payment.cash` | `UC36` (`R06`) | `{ amountReceived }` | `200`: thu tiền mặt (dùng `xmin`), chuyển `PAID`, kích hoạt gói/ghi danh, phát hành biên nhận, trả `{ order, invoice, changeAmount }` |
| `POST` | `/api/webhooks/vietqr` | Public (HMAC chữ ký trong JSON body) | `UC35` (`FR-3.4`, `FR-3.6`) | Payload payOS gồm `success`, `data`, `signature` | `200`: xác minh chữ ký, chống ghi trùng theo `provider_txn_id`; tiền lệch/hết chỗ/đơn hủy thành `NEEDS_REVIEW`, trả trùng là `payments.is_duplicate` |
| `GET` | `/api/billing/needs-action` | `payment.resolve` hoặc `refund.record` | `UC37` (`R08`) | `?type=ORDER\|PAYMENT\|ENROLLMENT&page=&pageSize=` | `200 PagedResult`: tổng hợp đơn `NEEDS_REVIEW`, giao dịch trả trùng chưa xử lý, đăng ký chờ hoàn tiền |
| `POST` | `/api/billing/needs-action/{id}/resolve` | `payment.resolve` | `UC37` (`R08`) | `{ action: "ACCEPT" \| "TRANSFER_CLASS", targetClassId?, note? }` | `200`: `{ order, differenceOrder? }`; khi lớp đích đắt hơn, trả đơn chênh lệch và giữ đơn gốc `NEEDS_REVIEW` tới khi trả xong |
| `POST` | `/api/refunds` | `refund.record` | `UC37` (`R08`) | `{ sourceType: "ORDER"\|"PAYMENT"\|"ENROLLMENT", sourceId, amount, transferDate, referenceCode, note? }` | `201`: ghi nhận hoàn toàn bộ khoản thực nhận bằng chuyển khoản ngoài hệ thống + `audit_logs`; không thực hiện chuyển tiền |
| `GET` | `/api/invoices` | `MEMBER` (chỉ của mình) hoặc `receipt.print` | `UC38` (`M11`, `R07`) | `?fromDate=&toDate=&memberId=&keyword=&page=&pageSize=` | `200 PagedResult`: danh sách biên nhận |
| `GET` | `/api/invoices/{id}` | Chủ biên nhận hoặc `receipt.print` | `UC38` (`M11`, `R07`) | Path `id` | `200`: chi tiết biên nhận |
| `GET` | `/api/invoices/{id}/pdf` | Chủ biên nhận hoặc `receipt.print` | `UC38` (`M11`, `R07`) | Path `id` | `200 application/pdf`: xuất PDF biên nhận (QuestPDF) |
| `POST` | `/api/invoices/{id}/void` | `receipt.void` | `UC38` (`R07`) | `{ reason, confirm: true }` | `201`: phát hành biên nhận `VOID` trỏ `original_id` (append-only) + `audit_logs` |
| `POST` | `/api/invoices/{id}/adjust` | `receipt.void` | `UC38` (`R07`) | `{ reason, payerName?, content? }` | `201`: phát hành biên nhận `ADJUSTMENT`, chỉ đổi thông tin hiển thị |

`GET /api/transactions?page=1&pageSize=20` trả lịch sử VietQR và tiền mặt theo thứ tự mới nhất trước. Quản lý xem toàn trung tâm và lọc theo `keyword`, `memberId`, `method`, `status`, `fromDate`, `toDate`. Học viên chỉ xem dữ liệu của tài khoản đã đăng nhập. Khách chưa đăng nhập nhận `401`, Lễ tân và Huấn luyện viên nhận `403`. Kết quả gồm `items`, `page`, `pageSize` (tối đa 100) và `totalCount`.

| Trường | Ý nghĩa |
|---|---|
| `orderId`, `orderCreatedAt`, `memberName`, `memberCode`, `providerTxnId` | ID và ngày tạo đơn, thông tin học viên và mã giao dịch nhà cung cấp (nếu có). |
| `orderCode`, `method` | Mã đơn SCMS và phương thức `VIETQR` hoặc `CASH`. Một đơn có thể có nhiều dòng nếu nhận nhiều khoản tiền. |
| `transactionCode` | Mã tham chiếu ngân hàng khi có. Khoản thu thiếu mã ngân hàng dùng mã nội bộ `GD` + ID khoản thu (tối thiểu 8 chữ số). QR chưa nhận tiền trả `null`. |
| `amount` | Số tiền thực nhận cho giao dịch, tính bằng VND. Với tiền mặt là số tiền thu sau khi trả lại tiền thừa. Với QR chưa nhận tiền là số tiền yêu cầu. |
| `qrCreatedAt`, `paidAt` | Thời điểm cấp QR và thời điểm ghi nhận tiền (UTC). `qrCreatedAt` là `null` với tiền mặt hoặc QR cũ thiếu thời điểm cấp mã. `paidAt` là `null` khi chưa nhận tiền. |
| `status` | QR chưa thanh toán có trạng thái `PENDING`, `CANCELLED` hoặc `EXPIRED`. Khoản đã nhận tiền dùng trạng thái xử lý `PAID`, `NEEDS_REVIEW` hoặc `RESOLVED`. Khoản nhận trùng dùng `DUPLICATE`, khoản được hoàn theo đơn, đăng ký lớp hoặc giao dịch trùng dùng `REFUNDED`. |

Lễ tân có quyền tương ứng được xem, thu tiền hoặc xử lý đơn do đồng nghiệp lập. Chốt quỹ ngày tính theo người thực thu.

Job đối soát xét các đơn QR đủ điều kiện trong 48 giờ sau khi hết hạn. Webhook hợp lệ đến sau thời gian này vẫn được xử lý.

---

## 8. Báo cáo, Nhật ký, Cấu hình & Thông báo (`Reporting`, `Audit`, `System`) · `UC39`–`UC41`

| Method | Route | Quyền | UC / Màn hình | Request | Response & Lưu ý |
|---|---|---|---|---|---|
| `GET` | `/api/reports/dashboard` | `MANAGER` | `UC39` (`G01`) | — | `200`: thẻ số liệu theo ngày Việt Nam. Số lớp và tỷ lệ lấp đầy trung bình tính trên các lớp `OPEN` hoặc `ONGOING` chưa xóa, kể cả lớp chưa khai giảng |
| `GET` | `/api/reports/cash-summary/me` | `report.cash_own` | `UC39` (`R11`) | — | `200`: tổng tiền mặt và danh sách giao dịch Lễ tân tự thu hôm nay. Mỗi dòng có `paymentId`, `orderId`, `orderCode`, `amount`, `receivedAt` và các trường có thể `null`: `memberName`, `memberCode`, `itemDescription`, `invoiceId`, `invoiceCode`, `paymentNote`. In biên nhận dùng `GET /api/invoices/{invoiceId}/pdf` (cần `receipt.print`) |
| `GET` | `/api/reports/members` | `MANAGER` | `UC39` (`G15`) | `?fromDate=&toDate=&status=` (`ACTIVE`, `PENDING_START`, `EXPIRED`) | `200`: thành viên mới, gói đang hiệu lực, gói sắp hết hạn và lượt vào. Bộ lọc xét trạng thái gói hiện có; mỗi học viên mới chỉ tính một lần dù có nhiều gói khớp. Trạng thái gói ngoài danh sách trả `400` |
| `GET` | `/api/reports/classes` | `report.class` | `UC39` (`G15`) | `?fromDate=&toDate=&sportId=&courseId=&coachId=&status=` | `200`: các lớp chưa xóa có thời gian tổ chức giao với khoảng lọc. Tỷ lệ lấp đầy tính ghi danh `ENROLLED` kể cả lớp miễn phí, kèm lớp ít người, buổi thiếu kết quả và đánh giá. Mỗi lớp có số buổi chuẩn (standardSessions), thực tế không tính buổi hủy (actualSessions) và đã học (completedSessions) trên toàn bộ lịch lớp |
| `GET` | `/api/reports/revenue` | `report.revenue` | `UC39` (`G15`) | `?fromDate=&toDate=&groupBy=day\|month&orderType=&method=&collectedBy=` | `200`: doanh thu đã công nhận kể cả đơn `RESOLVED` hoàn tất, trừ khoản hoàn của doanh thu đã công nhận |
| `GET` | `/api/reports/attendance` | `report.class` | `UC39` (`G15`) | `?fromDate=&toDate=&classId=&sportId=&courseId=&coachId=` | `200`: chỉ tính điểm danh của buổi đã chốt |
| `GET` | `/api/reports/{reportType}/export` | Theo quyền báo cáo | `UC39` (`G15`) | `?format=xlsx\|pdf&fromDate=&toDate=` và bộ lọc tương ứng endpoint xem báo cáo | `200`: trả Excel (ClosedXML) hoặc PDF A4 ngang (QuestPDF), cùng dữ liệu và bộ lọc |
| `GET` | `/api/audit-logs` | `MANAGER` | `UC40` (`G16`) | `fromDate`, `toDate`, `actorId` (ID, tên, email, SĐT), `actionGroup`, `action`, `entityType`, `entityId` (ID hoặc mã), `sort` (asc/desc), `page`, `pageSize` | `200 PagedResult`. Mặc định 7 ngày theo giờ Việt Nam, 50 dòng/trang, mới nhất trước. Biên ngày nhận YYYY-MM-DD hoặc YYYY-MM-DDTHH:mm và bao gồm phút cuối. |
| `GET` | `/api/system-settings` | `MANAGER` | `UC41` (`G17`) | — | `200` trả danh sách cấu hình với giá trị hiện tại, mặc định, đơn vị, khoảng số, người sửa, thời điểm sửa và `rowVersion`. |
| `PUT` | `/api/system-settings` | `MANAGER` | `UC41` (`G17`) | `{ items: [{ key, value, rowVersion }] }` | `200` trả danh sách mới. Gửi nguyên chuỗi `rowVersion` từ lần đọc. Token phản ánh các `xmin` trong cùng nhóm. Nếu có thay đổi đồng thời, trả `409 CONCURRENCY_CONFLICT`. Dữ liệu sai trả `400`. Cả lô thay đổi và nhật ký được lưu trong một giao dịch. |
| `GET` | `/api/notifications/me` | Auth | `X01` | `?unreadOnly=false&page=&pageSize=` | `200`: `{ unreadCount, items, page, pageSize, totalCount }` |
| `PATCH` | `/api/notifications/{id}/read` | Auth | `X01` | Path `id` | `204`: đánh dấu đã đọc 1 thông báo |
| `POST` | `/api/notifications/me/read-all` | Auth | `X01` | — | `204`: đánh dấu đã đọc tất cả |

---

# PHẦN 2 — FLOW 4 & FLOW 5 (LÀM SAU KHI XONG FLOW 1–3)

---

## 9. Đào tạo, Sức khỏe & Đánh giá (`Training` & `Health`) · `UC42`–`UC48`, `UC50`

| Method | Route | Quyền | UC / Màn hình | Request | Response & Lưu ý |
|---|---|---|---|---|---|
| `GET` | `/api/sessions/{sessionId}/attendances` | `attendance.own` / `MANAGER` | `UC42` (`C03`) | Path `sessionId` | `200`: danh sách học viên đã thanh toán + trạng thái điểm danh + `isEditable` (buổi không bị hủy, đã đến giờ bắt đầu và chưa qua 23:59 ngày học) |
| `PUT` | `/api/sessions/{sessionId}/attendances` | `attendance.own` / `MANAGER` | `UC42` (`C03`) | `{ items: [{ memberId, status, note? }], overrideReason? }` | `200`: chỉ ghi từ giờ bắt đầu buổi (`400` "Chưa đến giờ học"), buổi đã hủy trả `400`; quá 23:59 ngày học (`BR-12`) chỉ `MANAGER` sửa được (bắt buộc `overrideReason` 5–500 ký tự + `audit_logs`) |
| `GET` | `/api/sessions/{sessionId}/results` | `attendance.own` / `MANAGER` | `UC43` (`C03`) | Path `sessionId` | `200`: kết quả từng học viên có mặt trong buổi |
| `PUT` | `/api/sessions/{sessionId}/results` | `attendance.own` / `MANAGER` | `UC43` (`C03`) | `{ items: [{ memberId, completionLevel, notes?, metrics: [{ name, value, unit }] }], overrideReason? }` | `200`: cùng cửa sổ ghi với điểm danh; chỉ ghi cho học viên đã điểm danh Có mặt/Đi trễ, tối đa 10 chỉ số mỗi người; `400` nếu tên chỉ số rỗng hoặc quá 150 ký tự, thiếu giá trị, đơn vị rỗng hoặc quá 20 ký tự, ghi chú quá 2.000 ký tự |
| `GET` | `/api/classes/{classId}/training-plans` | `plan.manage` / Học viên lớp / `MANAGER` | `UC44`, `UC47` (`C04`, `M08`) | `?memberId=` | `200`: danh sách kế hoạch cả lớp / cá nhân (lọc đúng phạm vi học viên; trả `createdAt` và `updatedAt` theo phiên bản mới nhất) |
| `POST` | `/api/classes/{classId}/training-plans` | `COACH` (`plan.manage`) | `UC44` (`C04`) | `{ scope: "CLASS" \| "MEMBER", memberId?, title, content, effectiveDate }` | `201`: tạo kế hoạch + bản phiên bản v1 trong `training_plan_versions` (Quản lý chỉ xem theo `FR-4.11`) |
| `PUT` | `/api/training-plans/{id}` | `COACH` (`plan.manage`) | `UC44` (`C04`) | `{ title, content, effectiveDate, changeNote? }` | `200`: tăng `versionNo`, lưu bản chụp lịch sử (Quản lý chỉ xem theo `FR-4.11`) |
| `DELETE` | `/api/training-plans/{id}` | `COACH` (`plan.manage`) | `UC44` (`C04`) | — | `204`: xóa mềm (`deleted_at`) kế hoạch của lớp đang phụ trách khi lớp chưa Kết thúc/Đã hủy (Quản lý chỉ xem theo `FR-4.11`) |
| `GET` | `/api/training-plans/{id}/versions` | `plan.manage` / Học viên liên quan / `MANAGER` | `UC44` (`C04`) | Path `id` | `200`: lịch sử các phiên bản (mới nhất trước); Học viên (`UC47`) chỉ nhận bản hiện hành |
| `GET` | `/api/classes/{classId}/members/{memberId}` | `progress.note` (HLV phụ trách, HLV dạy thay trong ngày dạy) / `MANAGER` | `UC45` (`C06`) | Path `classId`, `memberId` | `200`: họ tên, mã, giới tính, năm sinh, tuổi, `trainingGoal`, `injuryNote`, `hasHealthFlag`, `healthNote`, `healthDeclaration` (mảng 9 câu PAR-Q+ theo thứ tự gồm `true` = Có, `false` = Không, `null` = Bỏ trống; cả mảng là `null` nếu chưa khai báo; không trả SĐT, email). Kiểm tra quyền lớp trước: `403` nếu không phụ trách lớp, sau đó `404` nếu học viên không có đăng ký Đã đăng ký trong lớp. Chỉ số cơ thể lấy từ `/api/members/{memberId}/body-measurements` |
| `GET` | `/api/classes/{classId}/progress-notes` | `progress.note` / Học viên lớp / `MANAGER` | `UC45`, `UC47` (`C06`, `M08`) | `?memberId=&page=&pageSize=` | `200 PagedResult` |
| `POST` | `/api/classes/{classId}/progress-notes` | `COACH` (`progress.note`) | `UC45` (`C06`) | `{ memberId, content }` | `201` (Quản lý chỉ xem theo `FR-4.11`) |
| `PUT` | `/api/progress-notes/{id}` | `COACH` (`progress.note`, tác giả) | `UC45` (`C06`) | `{ content }` | `200` (Quản lý chỉ xem theo `FR-4.11`) |
| `DELETE` | `/api/progress-notes/{id}` | `COACH` (`progress.note`, tác giả) | `UC45` (`C06`) | — | `204`: xóa mềm (Quản lý chỉ xem theo `FR-4.11`) |
| `GET` | `/api/classes/{classId}/messages` | `message.send` / Học viên lớp / `MANAGER` | `UC46`, `UC47` (`C02`, `M08`) | `?page=&pageSize=` | `200 PagedResult`: tin nhắn & BTVN của lớp |
| `POST` | `/api/classes/{classId}/messages` | `COACH` (`message.send`, + `message.email` nếu gửi mail) | `UC46` (`C07`) | `{ recipientScope: "CLASS" \| "MEMBER", memberIds?, title, content, isHomework, dueDate?, sendEmail }` | `201`: gửi in-app + enqueue email qua Hangfire nếu `sendEmail = true` (Quản lý chỉ xem theo `FR-4.11`) |
| `POST` | `/api/coach-messages/{id}/mark-read` | `MEMBER` | `UC46` (`M08`) | Path `id` | `204`: học viên đánh dấu đã xem |
| `GET` | `/api/members/me/classes/{classId}/training-summary` | `MEMBER` | `UC47` (`M08`) | Path `classId` | `200`: gộp tab điểm danh, kế hoạch, kết quả, nhận xét, tin/BTVN và `myReview` (đánh giá lớp của chính học viên, `null` nếu chưa gửi) |
| `POST` | `/api/classes/{classId}/reviews` | `MEMBER` | `UC48` (`M09`) | `{ classRating, coachRating, comment? }` | `201`: chỉ trong 14 ngày sau khi lớp `COMPLETED`, mỗi học viên 1 lần (`409` nếu đã đánh giá) |
| `GET` | `/api/reviews` | `MANAGER` | `UC48` (`G18`) | `?classId=&coachId=&page=&pageSize=` | `200 ReviewPageDto`: `items`, `page`, `pageSize`, `totalCount`, `averageClassRating`, `averageCoachRating`. Hai điểm trung bình tính sau lọc, trước phân trang, trả `null` khi rỗng. |
| `GET` | `/api/coaches/me/reviews/summary` | `review.view_own` | `UC48` (`C02`) | `?classId=` | `200`: điểm TB lớp & HLV — **tuyệt đối ẩn danh tính học viên** |
| `GET` | `/api/members/{memberId}/body-measurements` | `MEMBER` (chính mình) / `health.view` / `MANAGER` | `UC50` (`M13`, `C06`, `G02`) | `?fromDate=&toDate=` | `200`: lịch sử đo + `bmi`, `waistHipRatio`, cờ `canEdit` (trong 24h cho người nhập). **Lễ tân → `403`** |
| `POST` | `/api/members/{memberId}/body-measurements` | `MEMBER` (chính mình) hoặc `health.record` | `UC50` (`M13`, `C06`) | `{ measuredOn, method?, weightKg?, heightCm?, bodyFatPct?, ..., note? }` | `201`: bắt buộc ≥ 1 chỉ số, tự tính `bmi` & `waistHipRatio` |
| `PUT` | `/api/body-measurements/{id}` | Người nhập (trong 24h) | `UC50` (`M13`, `C06`) | Như `POST` | `200`. Quá 24h → `400` |
| `DELETE` | `/api/body-measurements/{id}` | Người nhập (trong 24h) | `UC50` (`M13`, `C06`) | — | `204`: xóa mềm. Quá 24h → `400` |

---

## 10. AI Gợi ý bài tập (`AI` — Gemini + `MockAiClient` dự phòng) · `UC49` · Màn hình `C05`

| Method | Route | Quyền | UC / Màn hình | Request | Response & Lưu ý |
|---|---|---|---|---|---|
| `GET` | `/api/ai/recommendations/quota` | `ai.recommend` | `UC49` (`C05`) | — | `200`: `{ usedToday, dailyLimit: 20, remaining }` |
| `POST` | `/api/ai/recommendations` | `ai.recommend` | `UC49` (`C05`) | `{ classId, scope: "CLASS" \| "MEMBER", memberId?, extraPrompt? }` | `202 Accepted`: kiểm tra `aiConsent` (`FR-1.6`), `extraPrompt` ≤ 500 ký tự và hạn mức 20 lượt/ngày, gọi `IAiClient` (ẩn danh, không gửi PII/PAR-Q+/sinh hiệu), trả `AiRecommendationDto` gồm `exercises[]` và `skippedUnconsentedCount` (số học viên bị bỏ qua khi `scope = "CLASS"`). Ngữ cảnh gồm mục tiêu, cấp độ, đề cương, lịch sử tập gần nhất (5 buổi) và chỉ số cơ thể gần nhất của học viên đã đồng ý. Gemini quá tải (`503`) thì thử lại 1 lần rồi trả `503 AI_UNAVAILABLE`, không trừ hạn mức |
| `GET` | `/api/ai/recommendations` | `ai.recommend` | `UC49` (`C05`) | `?classId=&page=&pageSize=` | `200 PagedResult`: lịch sử gợi ý của HLV |
| `GET` | `/api/ai/recommendations/{id}` | `ai.recommend` (chủ yêu cầu) | `UC49` (`C05`) | Path `id` | `200`: trạng thái `PENDING` / `COMPLETED` / `FAILED` + danh sách bài tập `exercises[]` |
| `POST` | `/api/ai/recommendations/{id}/apply` | `ai.recommend` + `plan.manage` | `UC49` (`C05`) | `{ selectedExercises[], targetPlanId?, title, effectiveDate }` | `200`: HLV duyệt các bài đã chọn/sửa rồi lưu vào `training_plans` (AI không tự lưu) và ghi `appliedPlanId` + `appliedAt` lên bản ghi gợi ý |
