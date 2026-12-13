# Kiến trúc & Tổ chức Thư mục Frontend — SCMS

Tài liệu này mô tả hiện trạng cấu hình, cấu trúc thư mục trong `frontend/src/`, nguyên tắc tách **Logic nghiệp vụ** khỏi **Giao diện (UI)**, và bảng ánh xạ đầy đủ toàn bộ màn hình SCMS (khớp SRS v0.7 + UC50, `docs/screens.md` và file Figma `Sports-Center-Web — Hyperfit Aesthetic`).

> **Stack cố định (theo `frontend/AGENTS.md`):** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`) + Oxlint. Không thêm CSS framework khác hay đổi build tool nếu chưa thống nhất với nhóm.

---

## 1. Đánh giá hiện trạng setup `frontend/`

### Đã cấu hình sẵn (đủ nền tảng để chạy Vite + Tailwind CSS v4)
- **Build & React:** `vite` (`^8.4.0`), `@vitejs/plugin-react` (`^6.3.0`), `react` & `react-dom` (`^19.3.1`).
- **Tailwind CSS v4:** đã cài `tailwindcss` (`^4.3.5`) và `@tailwindcss/vite` (`^4.3.5`), đã gắn plugin `tailwindcss()` trong `vite.config.ts` và khai báo `@import "tailwindcss";` trong `src/index.css`.
- **TypeScript & Lint:** đã cấu hình `tsconfig.app.json`, `tsconfig.node.json` và `.oxlintrc.json` (khớp hook `pre-push` chạy `oxlint` + `tsc -b`).
- **Biến môi trường & ngôn ngữ:** `.env.example` đã có `VITE_API_BASE_URL=http://localhost:5012`; `index.html` đã đặt `<html lang="vi">`.

### Chưa có / cần chuẩn bị trước khi bắt đầu code tính năng
1. **Chưa cài `node_modules`:** cần chạy `cd frontend && npm install`.
2. **Chưa có `.env.local`:** cần copy từ `.env.example` sang `.env.local` (file này đã nằm trong `.gitignore`).
3. **Chưa có path alias `@/*`:** nên cấu hình alias `@` trỏ tới `src/` trong `vite.config.ts` và `tsconfig.app.json` để tránh đường dẫn tương đối dài (`../../../`).
4. **Chưa cài các thư viện lõi cho SPA (55+ màn hình logic / 63 màn Figma):**
   - **Routing:** `react-router` (quản lý route theo vai trò + guard đăng nhập/RBAC).
   - **Data fetching & caching:** `@tanstack/react-query` + `axios` (hoặc wrapper `fetch` chuẩn hóa JWT refresh token & lỗi `401`/`403`).
   - **Form & Validation:** `react-hook-form`, `zod`, `@hookform/resolvers` (đáp ứng bộ quy tắc nhập liệu chặt ở Bảng 2-8 và từng UC trong SRS).
   - **UI hỗ trợ:** `lucide-react` (icon), `clsx` + `tailwind-merge` (hàm `cn()` gộp class Tailwind), `recharts` (biểu đồ cho `M13`, `C06`, `G01`, `G15`), `sonner` (toast góc phải trên 4s theo `Shared State Patterns`).
5. **Chưa khai báo Design Tokens Hyperfit Aesthetic:** cần định nghĩa màu sắc, font, spacing, radius trong `src/styles/` bằng cú pháp `@theme` của Tailwind v4 theo trang `01 · Design System` trên Figma.

---

## 2. Cây thư mục chuẩn trong `frontend/src/`

Cấu trúc áp dụng mô hình **Feature-Based (theo nghiệp vụ)** kết hợp **Role-Mapped Pages (theo vai trò & màn hình)** để vừa tránh trùng lặp logic giữa 4 vai trò, vừa dễ tìm chính xác màn hình theo mã (`P/A/M/R/C/G/X`).

```text
frontend/
├── public/                        # Tài nguyên tĩnh không qua bundler (favicon.svg, ảnh public)
├── ARCHITECTURE.md                # Tài liệu này
└── src/
    ├── main.tsx                   # Điểm khởi chạy React root
    ├── App.tsx                    # Root component gắn AppProviders + AppRouter
    ├── index.css                  # Entry CSS: @import "tailwindcss" + import tokens từ styles/
    │
    ├── app/                       # Cấu hình khởi tạo cấp toàn ứng dụng
    │   ├── providers/             # AuthProvider, QueryProvider, ToastProvider, ConfirmModalProvider
    │   └── router/                # Khai báo routes, RequireAuth, RequireRole, RequirePermission, ForcePasswordChangeGuard
    │
    ├── assets/                    # Tài nguyên qua bundler (ảnh, SVG, font cục bộ)
    │   ├── images/                # Ảnh banner, placeholder, minh họa Hyperfit Aesthetic
    │   └── icons/                 # Custom SVG icon (nếu không dùng từ icon library)
    │
    ├── styles/                    # Design tokens Tailwind v4 (@theme), style toàn cục, CSS in khổ A5 (biên nhận)
    ├── config/                    # Hằng số cấu hình: env.ts, routes.ts, permissions.ts (35 mã quyền), nav.ts (sidebar menu)
    │
    ├── lib/                       # Lớp bao bọc (adapter) cho thư viện bên thứ 3 — dễ thay thế khi nâng cấp
    │   ├── http/                  # HTTP client, gắn Bearer token, tự refresh token, map lỗi API chuẩn
    │   ├── query/                 # Khởi tạo QueryClient & tập trung queryKeys
    │   └── validation/            # Quy tắc validate dùng chung theo Bảng 2-8 SRS (Email, SĐT 10 số tùy chọn, MK 8–64, OTP 6 số, lý do 5–500...)
    │
    ├── types/                     # Kiểu dữ liệu dùng chung toàn app (ApiResponse, PaginatedResult, Role, PermissionCode, Statuses)
    ├── utils/                     # Hàm thuần (pure functions): formatVnd, formatDateVN (dd/mm/yyyy UTC+7), calculateAge (<16), cn()
    ├── hooks/                     # Custom hooks dùng chung toàn app (useAuth, usePermission, useCountdown, useDebounce, useDisclosure)
    │
    ├── components/                # UI tái sử dụng toàn app (KHÔNG chứa gọi API nghiệp vụ trực tiếp)
    │   ├── ui/                    # Primitive UI theo Figma Design System: Button, Input, Select, Badge, Modal, Drawer, Table, Tabs, Card, Skeleton, EmptyState
    │   ├── feedback/              # 6 Shared State Patterns từ Figma: FormFieldError, InlineBanner, Toast, SkeletonBlock, EmptyCard, ConfirmDestructiveModal
    │   └── domain/                # UI gắn ngữ cảnh SCMS nhưng dùng lại ở nhiều role: PermissionGate, StatusBadge, CountdownTimer, ClassCard, ScheduleCalendar, VietQrBox, ReceiptA5
    │
    ├── layouts/                   # Khung bố cục dùng chung theo nhóm màn hình
    │   ├── PublicLayout/          # TopAnnouncementBar + PillNavbar + Footer (P01–P05, Hỗ trợ công khai)
    │   ├── AuthLayout/            # Bố cục cho các luồng xác thực (A01–A05)
    │   └── DashboardLayout/       # Bố cục sidebar bên trái + topbar + chuông thông báo (NFR-10) cho Member, Lễ tân, Coach, Manager
    │
    ├── features/                  # ⭐ NGHIỆP VỤ CỐT LÕI — chia theo 12 domain khớp SRS & ERD
    │   ├── auth/                  # UC01–UC06: Đăng ký, Kích hoạt, Đăng nhập, Đăng xuất, Quên/Đổi mật khẩu
    │   ├── members/               # UC07–UC11, UC50: Hồ sơ Member, Đổi email, Đăng ký hộ, Tra cứu & Lượt vào, Quản lý Member, Sức khỏe PAR-Q+ & Chỉ số cơ thể
    │   ├── membership/            # UC14–UC16: Danh mục gói, Mua/Bán gói nối tiếp (trần 180 ngày), Cộng bù ngày
    │   ├── catalog/               # UC20–UC22: Môn học, Phòng & Thiết bị, Khóa học & Đề cương
    │   ├── scheduling/            # UC19, UC23–UC34: Lớp công khai, Tạo lớp & sinh lịch, Chặn phòng, Ngày nghỉ, Đăng ký/Hủy lớp, Lịch, Đổi buổi/Coach/Dạy thay, Hủy lớp & Chọn phương án
    │   ├── payments/              # UC35–UC38: VietQR (15p + auto update), Thu tiền mặt, Xử lý bất thường/Trả trùng/Hoàn tiền, Biên nhận A5/PDF
    │   ├── training/              # UC18, UC42–UC48: Điểm danh, Kết quả buổi, Kế hoạch tập (phiên bản), Nhận xét, Tin/BTVN, Lịch sử tập, Đánh giá lớp, Hồ sơ Coach
    │   ├── ai/                    # UC49: AI gợi ý bài tập (chạy nền, duyệt bài, chèn kế hoạch, lịch sử & quota 20 lượt/ngày)
    │   ├── support/               # UC17: Phiếu hỗ trợ & Báo hỏng thiết bị (loại Cơ sở vật chất)
    │   ├── reporting/             # UC39: Dashboard tổng quan (G01), Báo cáo 4 tab + xuất Excel/PDF (G15), Chốt quỹ ngày (R11)
    │   ├── notifications/         # X01: Trung tâm thông báo & chuông thông báo dùng chung 4 vai trò
    │   └── admin/                 # UC12–UC13, UC40–UC41: Nhân sự, Phân quyền RBAC (35 quyền), Nhật ký thao tác, Cấu hình hệ thống & Giờ mở cửa
    │
    └── pages/                     # ⭐ ĐIỂM VÀO TỪNG MÀN HÌNH — tổ chức theo Vai trò để tra cứu màn hình ngay lập tức
        ├── public/                # P01–P05 + Trang Hỗ trợ công khai
        ├── auth/                  # A01–A05
        ├── member/                # M01–M13
        ├── reception/             # R01–R11
        ├── coach/                 # C01–C09
        ├── manager/               # G01–G18
        └── shared/                # X01 (Trung tâm thông báo), X02 (Trang lỗi 403/404/500)
```

---

## 3. Nguyên tắc phân tách Logic và Giao diện (UI)

### 3.1. Cấu trúc 5 thư mục chuẩn bên trong mỗi `features/<domain>/`

Mỗi thư mục trong `src/features/*/` đều có cùng 5 thư mục con để tách rạch ròi **dữ liệu / logic** khỏi **hiển thị**:

| Thư mục con | Thuộc lớp | Trách nhiệm | Quy tắc bắt buộc |
|---|---|---|---|
| `api/` | **Data / Logic** | Gọi REST API theo OpenAPI (`/openapi/v1.json`) qua `lib/http`. | Thuần TypeScript, **không import React/UI**. Dễ chuyển giữa mock API và backend thật. |
| `types/` | **Contract** | Định nghĩa DTO request/response, domain model và hằng số trạng thái của feature. | Dùng `type` / `interface` / `as const` (không dùng TS `enum`). |
| `schemas/` | **Business Validation** | Khai báo schema Zod và các hàm kiểm tra quy tắc SRS (VD: `< 16 tuổi` phải có người liên hệ khẩn cấp, thời lượng 30–240 phút). | Không gắn vào JSX; tái sử dụng được giữa form của Member và Lễ tân. |
| `hooks/` | **Application Logic** | Chứa `useQuery` / `useMutation`, state luồng nhiều bước (OTP 3 bước, polling QR 15p), xử lý side-effect & toast. | Không render JSX. Trả về state, handlers và trạng thái loading/error cho UI. |
| `components/` | **Presentation (UI)** | Form, bảng, thẻ, modal đặc thù của feature (VD: `CashPaymentModal`, `QrCountdownPanel`, `BodyMetricsChart`). | Chủ yếu là **Presentational Component**: nhận dữ liệu & callback qua `props`, chỉ lo hiển thị bằng Tailwind + `components/ui`. |

### 3.2. Vai trò của `src/pages/` — "Vỏ màn hình mỏng" (Thin Page Container)

- Một file trong `src/pages/<role>/` chỉ làm 3 việc:
  1. Đọc route params / query string từ router.
  2. Gọi hook từ `src/features/<domain>/hooks/` để lấy dữ liệu và action.
  3. Lắp ghép UI từ `src/features/<domain>/components/` và `src/components/`.
- **Không** viết logic gọi `fetch`/`axios` trực tiếp hay định nghĩa schema validate ngay trong `pages/`.
- **Màn hình dùng chung giữa Manager và Lễ tân (`R01–R11`):** Manager tái sử dụng trực tiếp các page/feature của Lễ tân thông qua cấu hình route và `PermissionGate`, không nhân bản code sang `pages/manager/`.

### 3.3. Quy tắc phụ thuộc một chiều (chống rối & dễ thay thế)

```text
app/router  ──▶  pages/  ──▶  features/  ──▶  components/ (ui, feedback, domain)
                                  │                     │
                                  ▼                     ▼
                        lib/ · hooks/ · utils/ · types/ · config/
```

- `components/ui` và `components/feedback` **không bao giờ** import từ `features/` hay `pages/` → thay đổi thiết kế hệ thống hay nâng cấp thư viện UI chỉ sửa tại đây.
- `lib/http` bao bọc toàn bộ lời gọi mạng → đổi từ `fetch` sang `axios` hoặc đổi cơ chế refresh token không làm vỡ các feature.
- Hai `features/` hạn chế import chéo sâu vào bên trong nhau; chỉ import qua file public API (`index.ts`) của feature khi có luồng liên kết (ví dụ: `ai` chèn bài tập vào `training`, `scheduling` tạo đơn mở `payments`).

### 3.4. Ví dụ minh họa cách chia 1 màn hình: `M06 · Thanh toán QR (UC35)`

- `features/payments/types/order.types.ts` — định nghĩa `OrderStatus` (`Pending | Paid | Expired | Cancelled | NeedsResolution | Resolved`), `QrOrderDto`.
- `features/payments/api/paymentsApi.ts` — `getOrderQr(orderId)`, `getOrderStatus(orderId)`, `cancelOrder(orderId)`.
- `features/payments/hooks/useQrPayment.ts` — quản lý đồng hồ đếm ngược 15 phút, polling/subscription tự cập nhật trạng thái (`NFR-12`), xử lý chuyển sang 4 trạng thái trên Figma (`Đang chờ`, `Thành công`, `Hết hạn 15 phút`, `Bất thường - Cần xử lý`).
- `features/payments/components/QrPaymentView.tsx` — giao diện hiển thị mã QR, số tiền VND, nội dung chuyển khoản `DHxxxxxxxx`, tên tài khoản nhận, đồng hồ đếm ngược (không có nút làm mới theo `BR-4`).
- `pages/member/QrPaymentPage.tsx` — trang `M06`: đọc `:orderId` từ URL, gọi `useQrPayment(orderId)`, render `QrPaymentView` hoặc màn kết quả tương ứng.

---

## 4. Bảng ánh xạ toàn bộ màn hình SCMS

> **Quy ước định danh màn hình:** Đầu mỗi file page đặt comment JSDoc ghi rõ mã màn hình và mã Use Case, ví dụ:
> `/** Screen: M06 · Thanh toán QR | UC35 | Figma: 04 · Role — Member */`
> Nhờ đó cả nhóm chỉ cần search `M06`, `G10` hoặc `UC35` trong IDE là mở đúng file ngay lập tức, đồng thời vẫn giữ tên file/code 100% tiếng Anh sạch sẽ theo `AGENTS.md`.
>
> **Lưu ý về Modal:** Các màn hình được đánh dấu `(Modal)` trong `docs/screens.md` và Figma (`M03`, `M09`, `R06`, `C07`, `C09`) **không tạo file riêng trong `pages/`**, mà đặt trong `features/<domain>/components/` để mở đè trên màn hình cha.

### 4.1. Công khai — `src/pages/public/` (`PublicLayout`)

| Mã | Màn hình | Đường dẫn file dự kiến | Route đề xuất | Feature chính | Use Case |
|---|---|---|---|---|---|
| P01 | Landing Page | `pages/public/LandingPage.tsx` | `/` | `catalog`, `scheduling`, `membership`, `training` | UC19 |
| P02 | Danh sách Lớp & Gói | `pages/public/CatalogPage.tsx` | `/classes` | `scheduling`, `membership`, `catalog` | UC19 |
| P03 | Chi tiết lớp (+ trạng thái Đã đầy) | `pages/public/ClassDetailPage.tsx` | `/classes/:classId` | `scheduling` | UC19, UC27 |
| P04 | Bảng giá gói thành viên | `pages/public/MembershipPlansPage.tsx` | `/plans` | `membership` | UC19, UC15 |
| P05 | Danh sách & Hồ sơ Huấn luyện viên | `pages/public/CoachesPage.tsx`, `CoachDetailPage.tsx` | `/coaches`, `/coaches/:coachId` | `training`, `scheduling` | UC19 |
| P06* | Hỗ trợ công khai *(có trên Figma trang 03)* | `pages/public/PublicSupportPage.tsx` | `/support` | `support` | UC19, UC17 |

### 4.2. Tài khoản & Xác thực — `src/pages/auth/` (`AuthLayout`)

| Mã | Màn hình | Đường dẫn file dự kiến | Route đề xuất | Feature chính | Use Case |
|---|---|---|---|---|---|
| A01 | Đăng nhập *(gồm state khóa 15p & lỗi nhập)* | `pages/auth/LoginPage.tsx` | `/login` | `auth` | UC03 |
| A02 | Đăng ký (3 bước: Thông tin → OTP → Đặt MK) | `pages/auth/RegisterPage.tsx` | `/register` | `auth` | UC01 |
| A03 | Kích hoạt tài khoản (3 bước: Email → OTP → MK) | `pages/auth/ActivateAccountPage.tsx` | `/activate` | `auth` | UC02 |
| A04 | Quên mật khẩu (3 bước: Email → OTP → MK mới) | `pages/auth/ForgotPasswordPage.tsx` | `/forgot-password` | `auth` | UC05 |
| A05 | Đổi mật khẩu *(gồm state bắt buộc lần đầu)* | `pages/auth/ChangePasswordPage.tsx` | `/change-password` | `auth` | UC06 |
| — | Đăng xuất *(action trên menu tài khoản)* | `features/auth/hooks/useLogout.ts` | — | `auth` | UC04 |

### 4.3. Học viên (Member) — `src/pages/member/` (`DashboardLayout`)

| Mã | Màn hình | Đường dẫn file dự kiến | Route đề xuất | Feature chính | Use Case |
|---|---|---|---|---|---|
| M01 | Trang chủ Member *(gồm empty state tài khoản mới)* | `pages/member/MemberHomePage.tsx` | `/member` | `scheduling`, `membership`, `payments` | — |
| M02 | Hồ sơ của tôi (PAR-Q+, chấn thương, người liên hệ, AI consent) | `pages/member/MemberProfilePage.tsx` | `/member/profile` | `members` | UC07 |
| M03 | Đổi email *(Modal)* | `features/members/components/ChangeEmailModal.tsx` | *(mở từ M02)* | `members` | UC08 |
| M04 | Gói của tôi | `pages/member/MyMembershipsPage.tsx` | `/member/memberships` | `membership` | UC15 |
| M05 | Xác nhận mua gói | `pages/member/BuyMembershipConfirmPage.tsx` | `/member/memberships/checkout` | `membership`, `payments` | UC15 |
| M06 | Thanh toán QR *(4 state: Chờ, Thành công, Hết hạn, Bất thường)* | `pages/member/QrPaymentPage.tsx` | `/member/payments/:orderId/qr` | `payments` | UC35 |
| M07 | Lịch học của tôi (Tuần/Tháng, tab đơn chờ TT, Hủy ĐK) | `pages/member/MySchedulePage.tsx` | `/member/schedule` | `scheduling`, `payments` | UC29, UC28 |
| M08 | Lớp của tôi — chi tiết (5 tab đào tạo) | `pages/member/MyClassDetailPage.tsx` | `/member/classes/:classId` | `training`, `scheduling` | UC47 |
| M09 | Đánh giá lớp *(Modal)* | `features/training/components/ClassReviewModal.tsx` | *(mở từ M01/M08)* | `training` | UC48 |
| M10 | Chọn phương án lớp bị hủy (Hoàn tiền / Chuyển lớp) | `pages/member/CancelledClassChoicePage.tsx` | `/member/enrollments/:enrollmentId/resolve` | `scheduling`, `payments` | UC33 |
| M11 | Biên nhận của tôi (xem & tải PDF A5) | `pages/member/MyReceiptsPage.tsx` | `/member/receipts` | `payments` | UC38 |
| M12 | Phiếu hỗ trợ của tôi | `pages/member/MySupportTicketsPage.tsx` | `/member/support` | `support` | UC17 |
| M13 | Sức khỏe & Chỉ số cơ thể *(gồm empty state)* | `pages/member/HealthMetricsPage.tsx` | `/member/health` | `members` | UC50 |

**Hiện trạng M02, M03 (`SCMS-24`, PR `#63`; xem `docs/HANDOFF.md` mục 3b):**

- `pages/member/MemberProfilePage.tsx` tải và lưu hồ sơ qua `features/members/api/memberProfileApi.ts` (API thật). Trạng thái tải/lỗi/rỗng ở `components/ProfileLoadState.tsx`; kiểm tra trường UC07 ở `schemas/memberProfileValidation.ts` (hàm TypeScript thuần).
- `components/HealthDeclarationSection.tsx` sửa PAR-Q+; `schemas/healthDeclaration.ts` giữ các quy tắc: câu 8 chỉ cho Nữ, mảng 9 `boolean | null` theo vị trí, số câu hiển thị theo vị trí chuẩn, và chỉ gửi `healthDeclaration`/`healthNote` khi Học viên tự sửa khai báo (so với bản đã tải). Backend vẫn xóa index 7 của Nam/Khác khi lưu (`HANDOFF.md` mục 3b). Form bị khóa khi đang lưu vì phản hồi `PUT` ghi đè form. Mock (`VITE_USE_MOCK_API=true`) lưu hồ sơ ở khóa `scms.mock.member.profile.v2`; dữ liệu `v1` dùng khóa câu 8–9 cũ nên không đọc, không chuyển đổi và không xóa. Không tính `hasHealthFlag` ở frontend khi dùng API thật. Các trường hồ sơ khác phải gửi đủ vì `PUT` ghi đè.
- `components/ChangeEmailModal.tsx` (M03) chờ `POST /api/users/me/change-email/send-otp` và `/confirm` (`SCMS-20`, chưa có trên backend). Chỉ giả lập khi `VITE_USE_MOCK_API=true`, không phụ thuộc `VITE_USE_MOCK_PAYMENTS`.

**Hiện trạng P04, M04, M05, M12 (`SCMS-32`, PR `#72`; xem `docs/HANDOFF.md` mục 3c):**

- `MemberPortalProvider` có `plansStatus`/`reloadPlans` và `membershipsStatus`/`reloadMemberships`; lịch sử gói gắn với id Học viên để tài khoản khác trong cùng tab không thấy. Bootstrap, đọc gói và các thao tác có `await` rồi ghi state so lần đăng nhập (`signInId`) với phiên đang lưu, khác thì bỏ; phần thao tác chưa được chạy thử (`HANDOFF.md` mục 3c). Bootstrap thêm số thế hệ `portalLoad`: mọi lần ghi sau `await`, kể cả `finally`, phải qua `isCurrent()`. Số ngày còn lại tính gồm ngày hết hạn theo ngày Việt Nam. Mọi state riêng được đặt lại trong lúc render khi lần đăng nhập đổi: **state riêng mới của provider phải thêm vào khối reset**. Ngày gói định dạng bằng `formatMembershipDate`, không qua `Date`.
- `features/membership/api/membershipApi.ts`: `isMembershipPurchaseAvailable` chỉ đúng khi `VITE_USE_MOCK_API=true`. Sai thì M05 chỉ xem trước, không gọi `purchase`. Trạng thái lạ từ API thành `Unknown`; giá xem trước lấy từ phản hồi preview.
- M05 chỉ dùng preview của đúng gói đang chọn (hủy request cũ, không tự ước tính khi dùng API thật); preview được gửi lại một lần sau khi làm mới token.
- M12 không dùng cache phiếu của provider khi chạy API thật: danh sách phân trang ở máy chủ, chi tiết qua `features/support/hooks/useSupportTicketThread.ts` (theo id phiếu), cả trang tạo lại theo id người dùng. `supportApi.ts` có thêm `getAllFacilityRoomsApi`, `getFacilityRoomDetailApi`; adapter phòng của `SCMS-40` có thể thay sau. Giới hạn nhập `UC17` ở `TICKET_LIMITS` (`support.types.ts`; `C09` chưa dùng); M12 không đặt `maxLength` mà báo lỗi tại trường. M12 làm mới danh sách và phiếu đang mở **luôn đi cùng nhau** qua `refresh()`; trạng thái hiển thị là trạng thái đi xa hơn giữa hai lần đọc (vòng đời một chiều). Danh sách cũ của cùng bộ lọc được giữ khi đang đọc lại hoặc đọc lỗi. `ActionResult.fieldErrors` mang lỗi theo trường.

### 4.4. Lễ tân (Receptionist — Manager dùng chung) — `src/pages/reception/` (`DashboardLayout`)

| Mã | Màn hình | Đường dẫn file dự kiến | Route đề xuất | Quyền RBAC | Feature chính | Use Case |
|---|---|---|---|---|---|---|
| R01 | Quầy: tra cứu thành viên & ghi lượt vào *(chờ API tìm thành viên)* | `pages/reception/MemberLookupPage.tsx` *(dự kiến)* | `/reception` *(khung quầy hiện có)* | `member.view`, `checkin.create` | `members` | UC10 |
| R02 | Hồ sơ thành viên *(chờ API nghiệp vụ)* | `pages/reception/MemberDetailPage.tsx` *(dự kiến)* | `/reception/members/:memberId` *(chưa đăng ký)* | `member.view`, `member.edit`, `member.lock`, `member.change_email`, `membership.adjust` | `members`, `membership`, `scheduling` | UC10, UC08, UC11, UC16 |
| R03 | Thêm thành viên (đăng ký hộ) **Bị chặn, chưa triển khai** | `pages/reception/RegisterMemberPage.tsx` *(dự kiến)* | `/reception/members/new` *(chưa đăng ký)* | `member.register` | `members` | UC09 |
| R04 | Bán gói hộ *(chờ chọn thành viên và thanh toán)* | `pages/reception/SellMembershipPage.tsx` *(dự kiến)* | `/reception/members/:memberId/sell-plan` *(chưa đăng ký)* | `membership.sell`, `payment.qr`, `payment.cash` | `membership`, `payments` | UC15 |
| R05 | Đăng ký lớp hộ *(gồm state trùng môn/lịch)* | `pages/reception/CounterPage.tsx`, `features/scheduling/components/EnrollmentClassSummary.tsx` | `/reception/counter` *(chung luồng quầy)* | `enrollment.create`, `payment.qr`, `payment.cash` | `scheduling`, `payments` | UC27 |
| R06 | Thu tiền mặt *(Modal)* | `features/payments/components/CashPaymentModal.tsx` | *(mở từ R04/R05/R07)* | `payment.cash` | `payments` | UC36 |
| R07 | Đơn và biên nhận (in/PDF/hủy/điều chỉnh) | `pages/reception/OrdersReceiptsPage.tsx` | `/reception/receipts` | `receipt.print`, `receipt.void` | `payments` | UC38 |
| R08 | Cần xử lý *(đơn bất thường, trả trùng, chờ hoàn)* | `pages/reception/PaymentResolutionPage.tsx` | `/reception/resolutions` | `payment.resolve`, `refund.record` | `payments`, `scheduling` | UC37 |
| R09 | Điểm danh hộ | `pages/reception/AttendanceOnBehalfPage.tsx` | `/reception/attendance` | `attendance.on_behalf`, `schedule.view_all` | `training`, `scheduling` | UC42 |
| R10 | Hàng đợi và chi tiết phiếu hỗ trợ (chỉ đọc) | `pages/reception/SupportQueuePage.tsx` | `/reception/support` | `ticket.handle` | `support` | UC17 |
| R11 | Chốt quỹ tiền mặt trong ngày | `pages/reception/DailyCashReportPage.tsx` | `/reception/cash-summary` | `report.cash_own` | `reporting` | UC39 |

### 4.5. Huấn luyện viên (Coach) — `src/pages/coach/` (`DashboardLayout`)

| Mã | Màn hình | Đường dẫn file dự kiến | Route đề xuất | Quyền RBAC | Feature chính | Use Case |
|---|---|---|---|---|---|---|
| C01 | Lịch dạy *(tuần/tháng, gồm buổi dạy thay; lịch trung tâm chờ Backend, xem `docs/design/SCMS-84-BACKEND-GAPS.md`)* | `pages/coach/CoachSchedulePage.tsx` | `/coach` | *(cố định)*, `schedule.view_all` | `scheduling` | UC34 |
| C02 | Lớp của tôi *(danh sách và chi tiết)* | `pages/coach/CoachClassesPage.tsx`, `pages/coach/CoachClassDetailPage.tsx` | `/coach/classes`, `/coach/classes/:classId` | *(cố định)*, `health.view`, `injury.view`, `review.view_own`, `message.send` | `scheduling`, `training` | UC34 |
| C03 | Buổi học: điểm danh & kết quả | `pages/coach/SessionAttendanceResultPage.tsx` | `/coach/sessions/:sessionId` | `attendance.own` *(lõi)* | `training` | UC42, UC43 |
| C04 | Kế hoạch tập (phiên bản) | `pages/coach/TrainingPlansPage.tsx` | `/coach/classes/:classId/plans` | `plan.manage` *(lõi)* | `training` | UC44 |
| C05 | Gợi ý bài tập AI *(4 state: Chuẩn, Loading, Chưa consent, Hết 20 lượt)* | `pages/coach/AiRecommendationPage.tsx` | `/coach/classes/:classId/ai` | `ai.recommend` | `ai`, `training` | UC49 |
| C06 | Hồ sơ học viên trong lớp *(PAR-Q+, chỉ số cơ thể, nhận xét)* | `pages/coach/StudentClassProfilePage.tsx` | `/coach/classes/:classId/students/:memberId` | `progress.note`, `injury.view` | `training`, `members` | UC45, UC50 |
| C07 | Gửi thông báo & bài tập *(Modal)* | `features/training/components/SendClassMessageModal.tsx` | *(mở từ C02)* | `message.send`, `message.email` | `training` | UC46 |
| C08 | Hồ sơ Huấn luyện viên của tôi *(đã triển khai trên nhánh SCMS-27)* | `pages/coach/CoachProfilePage.tsx` | `/coach/profile` | Vai trò HLV để xem, `coach_profile.edit_own` để sửa | `training` | UC18 |
| C09 | Báo hỏng thiết bị *(Modal)* | `features/support/components/ReportFacilityIssueModal.tsx` | *(modal đã có; đã chốt mở từ sidebar Cổng HLV & tiêu đề nhập tay, chờ gắn ở PR sau)* | `ticket.facility` | `support` | UC17 |

### Cổng HLV sau SCMS-78 (07/12/2026)

- Quy tắc thuần của `C03`/`R09` nằm ở `features/training/utils/sessionRecording.ts` (giới hạn kết quả khớp validator backend, lý do khóa buổi, buổi mặc định). Định nghĩa 14 chỉ số cơ thể và hàm dựng payload nằm ở `features/training/utils/bodyMeasurementForm.ts`; `PUT /api/body-measurements/{id}` thay thế toàn bộ bản ghi nên mọi form sửa chỉ số phải mang đủ 14 trường.
- Nút "Báo hỏng thiết bị" của Coach được dựng trong `layouts/DashboardLayout/InternalPortalLayout.tsx` và dùng `ReportFacilityIssueModal`.
- E2E: `e2e/helpers/auth.ts` (thư mục `e2e/` ở gốc repository, là một npm project độc lập) có `getApiToken` và `loginCached` (giới hạn đăng nhập 30 lần/phút/IP của backend); bộ tích hợp (khởi nguồn từ SCMS-78) nằm riêng ở `e2e/specs/integration/` và chỉ chạy qua `npm run test:integration` (trong `e2e/`) (`e2e/runner.mjs` tự dựng DB/backend dùng một lần, fixture SQL ở `e2e/fixtures/` có chốt từ chối DB không thuộc lần chạy); `npm test` (trong `e2e/`) chỉ chạy các spec dùng chung, không đổi dữ liệu. `npm run test:all` chạy cả hai bộ trên một stack do runner sở hữu.

### 4.6. Quản lý (Center Manager) — `src/pages/manager/` (`DashboardLayout`)

| Mã | Màn hình | Đường dẫn file dự kiến | Route đề xuất | Feature chính | Use Case |
|---|---|---|---|---|---|
| G01 | Tổng quan Dashboard | `pages/manager/ManagerDashboardPage.tsx` | `/manager` | `reporting` | UC39 |
| G02 | Quản lý Thành viên *(xem sức khỏe/chỉ số chỉ đọc)* | `pages/manager/MembersManagementPage.tsx` | `/manager/members` | `members` | UC11, UC50 |
| G03 | Quản lý Nhân sự | `pages/manager/StaffManagementPage.tsx` | `/manager/staff` | `admin` | UC12 |
| G04 | Phân quyền RBAC (35 quyền) | `pages/manager/RbacPermissionsPage.tsx` | `/manager/permissions` | `admin` | UC13 |
| G05 | Gói thành viên | `pages/manager/MembershipPlansManagePage.tsx` | `/manager/plans` | `membership` | UC14 |
| G06 | Môn học | `pages/manager/SportsManagePage.tsx` | `/manager/sports` | `catalog` | UC20 |
| G07 | Quản lý Phòng | `pages/manager/RoomsManagePage.tsx` | `/manager/rooms` | `catalog`, `scheduling` | UC21, UC25 |
| G08 | Danh mục thiết bị | `pages/manager/EquipmentCatalogPage.tsx` | `/manager/equipment` | `catalog` | UC21 |
| G09 | Khóa học (Course) | `pages/manager/CoursesManagePage.tsx` | `/manager/courses` | `catalog` | UC22 |
| G10 | Tạo lớp & Kiểm tra trùng lịch *(gồm state xung đột)* | `pages/manager/CreateClassPage.tsx` | `/manager/classes/new` | `scheduling` | UC23 |
| G11 | Quản lý Lớp & Chi tiết | `pages/manager/ClassesManagePage.tsx`, `ClassManageDetailPage.tsx` | `/manager/classes`, `/manager/classes/:classId` | `scheduling`, `training` | UC24, UC31, UC32 |
| G12 | Lịch trung tâm (đổi giờ/phòng, hủy buổi, dạy thay) | `pages/manager/CenterSchedulePage.tsx` | `/manager/schedule` | `scheduling` | UC30, UC31 |
| G13 | Chặn phòng (Bảo trì / Sự kiện / Khác) | `pages/manager/RoomClosuresPage.tsx` | `/manager/room-closures` | `scheduling` | UC25 |
| G14 | Ngày nghỉ lễ | `pages/manager/HolidaysPage.tsx` | `/manager/holidays` | `scheduling` | UC26 |
| G15 | Báo cáo (4 tab + Biểu đồ + Xuất Excel/PDF) | `pages/manager/ReportsPage.tsx` | `/manager/reports` | `reporting` | UC39 |
| G16 | Nhật ký thao tác (Audit Log) | `pages/manager/AuditLogsPage.tsx` | `/manager/audit-logs` | `admin` | UC40 |
| G17 | Cấu hình hệ thống & Giờ mở cửa | `pages/manager/SystemSettingsPage.tsx` | `/manager/settings` | `admin` | UC41 |
| G18 | Đánh giá lớp & Coach | `pages/manager/ReviewsManagePage.tsx` | `/manager/reviews` | `training` | UC48 |

> **Lưu ý:** Manager cũng truy cập được các màn hình vận hành của Lễ tân (`R01–R11`) bằng cách gắn route hoặc link menu thẳng tới các page trong `pages/reception/`.

### 4.7. Dùng chung & Edge Cases — `src/pages/shared/`

| Mã | Màn hình | Đường dẫn file dự kiến | Route đề xuất | Feature chính |
|---|---|---|---|---|
| X01 | Trung tâm thông báo | `pages/shared/NotificationsPage.tsx` | `/notifications` | `notifications` |
| X02 | Trang lỗi hệ thống (403 / 404 / 500) | `pages/shared/ErrorPage.tsx` | `/403`, `/404`, `/500`, `*` | `components/feedback` |

`feat/frontend-foundation` dùng History API hiện có. Router lưu state của màn hình theo từng entry để giữ tham số khi Back/Forward. `PageErrorBoundary` hiển thị X02 nếu lỗi React làm ứng dụng không dựng được trang, hoặc khi lượt đọc dữ liệu qua `useManagementQuery` của cổng nội bộ trả `403 FORBIDDEN`; lượt đọc phụ khai báo `auxiliary` (bộ lọc lớp ở G02) báo lỗi tại chỗ. Back/Forward và các liên kết trên X02 đặt lại boundary. Lượt ghi bị từ chối vẫn xử lý tại màn đang mở. Lỗi tải dữ liệu, lỗi biểu mẫu và lỗi nghiệp vụ có thể phục hồi tiếp tục được xử lý tại màn hình.

### Nền tảng phiên và cổng nội bộ

- HTTP client dùng `refreshTokenApi` của Auth với cặp token xoay vòng, giữ phiên trong `localStorage` và đồng bộ với `AuthProvider`. Các request cùng phiên chia sẻ một lần refresh, kể cả giữa nhiều tab (Web Locks `scms.auth.refresh`); mỗi lần đăng nhập có `signInId` để phân biệt xoay token với đăng xuất hoặc đổi tài khoản. Chỉ yêu cầu đọc GET tự thử lại một lần, gồm tải tệp. Sau khi refresh bị từ chối dứt điểm, người dùng về A01. `PASSWORD_CHANGE_REQUIRED` đưa về A05. Đăng xuất khi access token đã hết hạn sẽ xoay token một lần dưới cùng khóa rồi thu hồi phiên; nếu máy chủ không xác nhận được, giao diện báo phiên chỉ được xóa trên thiết bị. HTTP client vẫn trả lỗi có cấu trúc cho các màn nghiệp vụ.
- `config/portalAccess.ts` khai báo các route nội bộ hiện có. `InternalPortalRoute` và `InternalPortalLayout` dùng chung quy tắc này để mở màn và lọc menu. Route cố định kiểm tra vai trò. Route có quyền động dùng `/api/auth/me` khi vào portal hoặc đổi token, ẩn mục yêu cầu quyền khi chưa xác minh được. Khi xoay token trong cùng lần đăng nhập, trang đã được cấp quyền vẫn giữ nguyên trong lúc kiểm tra lại; bị thu hồi hoặc kiểm tra lỗi thì bị gỡ. `managerManagementNav` chỉ là lớp tương thích đọc từ `portalAccess`. Backend chịu trách nhiệm kiểm tra quyền và phạm vi dữ liệu. Thực thi quyền động ở API nghiệp vụ phụ thuộc SCMS-18.
- `InternalPortalLayout` dùng `DashboardLayout` cho ba cổng. G02–G04 giữ nguyên URL và dùng cùng menu Quản lý. `C04` (`/coach/plans`) và `C05` (`/coach/ai-recommendations`) nằm trong menu HLV; Quản lý mở được bằng URL trực tiếp (`directAccess`) và thấy menu của cổng Quản lý. `CoachPortalLayout` chỉ còn phần tiêu đề trang. Topbar có vị trí lắp chuông thông báo khi hành vi X01 của nhân sự được thống nhất. Chỉ đăng ký route và menu khi tính năng tương ứng có mặt.

### Hồ sơ Huấn luyện viên và đăng ký hộ (SCMS-27)

- `C08` dùng `ROUTES.COACH.PROFILE`, được khai báo trong `portalAccess.ts` và được `AppRouter` dựng qua `InternalPortalRoute`. Adapter `features/training/api/coachProfileApi.ts` dùng HTTP client chung để tải GET `/api/coaches/me/profile` và lưu PUT `/api/coaches/{id}/profile` theo ID từ hồ sơ đã tải.
- C08 kiểm tra quyền ở thao tác sửa. Trang đối chiếu tài khoản và quyền `coach_profile.edit_own` qua `/api/auth/me` khi mở và trước khi gửi PUT. HLV vẫn đọc được hồ sơ khi thiếu quyền hoặc khi lần kiểm tra lúc mở trang thất bại. Khi phát hiện quyền đã bị thu hồi trước khi lưu, trang chuyển về chỉ đọc và chặn gửi PUT. Backend hiện chỉ kiểm tra vai trò và chủ hồ sơ cho thao tác ghi. Việc thực thi quyền động ở endpoint còn chờ tích hợp RBAC.
- C08 kiểm tra dữ liệu chỉnh sửa theo các giới hạn UC18 và cho phép giữ giá trị cũ mà Backend đã chấp nhận. Trang hiển thị và giữ `avatarUrl` hiện có khi lưu. API chưa cung cấp tải ảnh và `CoachProfileDto` chưa trả điểm trung bình hoặc số lượt đánh giá. Bộ chọn ảnh công khai thuộc phạm vi SCMS-38.
- Playwright đã kiểm chứng điều hướng từ menu và URL trực tiếp, 401/403, chặn ghi hồ sơ HLV khác, hủy bản nháp, kiểm tra biểu mẫu, lưu rồi tải lại và thu hồi quyền trong lúc sửa. Các ca dùng Backend thật và PostgreSQL 17 cách ly.
- `R03` bị chặn và chưa triển khai. OpenAPI trên baseline `e6a6b01` thiếu POST `/api/members/register-on-behalf` (SCMS-17) và GET `/api/members/{id}` (SCMS-21). Bàn giao sang R02 (SCMS-33) cần định danh thống nhất giữa phản hồi đăng ký, URL R02 và API chi tiết để mở ngay hồ sơ `PENDING_ACTIVATION`.

**Tích hợp SCMS-33**

- G05 dùng `membershipPlanManagementApi.ts` cho danh mục quản lý. Adapter mua gói `membershipApi.ts` do SCMS-32 phụ trách. G05 dùng `isActive` để ngừng/mở bán và gọi DELETE riêng cho gói chưa có bản ghi thành viên. `soldCount` đếm các bản ghi gói. Form yêu cầu giá là số nguyên VND dương trong miền chính xác của JavaScript, phù hợp UC14 và ràng buộc giá dương ở backend. Trước khi lưu nội dung, form đọc lại gói, giữ trạng thái bán mới nhất và báo nếu nội dung đã thay đổi. API chưa có phiên bản cập nhật nguyên tử hoặc ETag, nên vẫn có thể xảy ra ghi đè nếu một cập nhật khác đến giữa GET và PUT. Khi thao tác thất bại, danh mục được làm mới.
- R10 dùng các hàm GET và DTO hiện có trong `supportApi.ts` (SCMS-32). Lễ tân có `ticket.handle` thấy mục Phiếu hỗ trợ, Quản lý vào qua URL trực tiếp. Backend hiện giới hạn hàng đợi toàn hệ thống và quyền đọc chi tiết bằng vai trò/chủ phiếu. Cổng dùng thêm quyền động ở UI. Màn chỉ đọc có nút làm mới cả danh sách và chi tiết đang chọn. Khi chọn phiếu trên màn nhỏ, giao diện chuyển focus và cuộn tới phần chi tiết. Bản ghi seed phiếu #2 trong `docs/db/seed-dev.sql` đã đồng bộ sang `CLASS`/`DONE`.
- C09 dùng `facilityRoomsApi.ts` để lấy chi tiết phòng và thiết bị, dùng hàm POST từ `supportApi.ts` để gửi phiếu. Nơi gọi truyền vai trò/quyền hiện tại, `titlePolicy`, `onClose` và `onSubmitted`. Phòng và thiết bị đều bắt buộc theo UC17, validator và CHECK PostgreSQL. Backend đã kiểm tra thiết bị thuộc phòng, siết giới hạn `UC17` (`150`/`2.000` ký tự), chuyển trạng thái 1 chiều `NEW → IN_PROGRESS → DONE`, khóa phiếu `DONE` và tạo thông báo `TICKET_REPLIED`/`TICKET_UPDATED` (còn chờ thực thi quyền động `ticket.facility`/`ticket.handle` từ `SCMS-18`). `M12` đã đồng bộ giới hạn `150`/`2.000` ở `#72`; còn đồng bộ tiêu đề C09 nhập tay (`manual`), điểm mở ở sidebar Cổng HLV và xử lý phiếu `R10` ở PR `SCMS-33` tiếp theo.
- Khi ghép SCMS-40, giữ hai URL đã đăng ký và thêm route, chính sách vai trò, mục menu và page của từng danh mục đã hoạt động tại `routes.ts`, `portalAccess.ts` và `AppRouter.tsx`. Đối chiếu DTO đọc phòng với `facilityRoomsApi.ts` và kiểm tra lại điều hướng theo vai trò. Các luồng chặn phòng/ngày nghỉ chỉ gắn khi phần tương ứng đã sẵn sàng.

### Danh mục Quản lý G06–G09 (SCMS-40, PR `#73`)

- Route `/manager/{sports,rooms,equipment,courses}` khai báo trong `config/routes.ts`, `portalAccess.ts` (nhóm menu "Danh mục", chỉ vai trò Quản lý) và `managementPages` của `AppRouter`.
- `features/catalog/`: `types/catalog.types.ts` (DTO), `api/catalogApi.ts` (adapter), `schemas/catalogValidation.ts`, `hooks/{useCatalogList,useCatalogMutation}`, `components/` (form phòng, chi tiết phòng, điều khiển và hộp xác nhận). `CatalogConfirm` bọc `ConfirmDestructiveModal` trong `<dialog>` để có bẫy focus và phím Escape.
- Bốn trang không có biến thể "chưa khả dụng"/mock: lỗi đọc hiện tại bảng, lỗi ghi (gồm 403) hiện tại biểu mẫu hoặc đầu trang và giữ dữ liệu đang nhập.
- **Ghi danh mục (G06–G09):** không dựng `PUT` từ hàng danh sách. Đổi trạng thái: `getSport`/`getRoom` rồi `toSportInput`/`toRoomInput` (`schemas/catalogRecords.ts`) và chỉ thay `status`. Sửa: `CatalogRecordDialog` đọc chi tiết trước khi tạo form; trước khi lưu đọc lại và so `sameSportContent`/`sameRoomContent`/`sameCourseContent`/`sameEquipmentContent`; khác thì không ghi. Đây là phát hiện thay đổi phía client, không phải khóa đồng thời; khe GET–PUT vẫn còn.
- Biểu mẫu tạo/sửa của bốn trang và dialog chi tiết phòng dùng `useFormInstance`: mỗi lần mở có `key` riêng, hoàn tất muộn chỉ đóng đúng lần mở đó. Mỗi hook đếm riêng, nên các dialog anh em trong cùng trang phải thêm tiền tố vào `key` (như `form-`, `detail-` ở trang phòng). Thao tác cấp trang (đổi trạng thái, xóa, ngừng mở) không đụng biểu mẫu. Mở tự động (chi tiết sau khi tạo phòng) dùng `openIfIdle`, không thay dialog đang giữ.
- `RoomImage` hiển thị khung thay thế khi thiếu hoặc không tải được ảnh.
- **Giao diện đọc phòng/thiết bị dùng lại (cho `SCMS-33`, `C09`, M12):** từ `features/catalog/api/catalogApi.ts`:
  - `listRooms({ search?, sportId?, status?, minCapacity?, page?, pageSize? }, signal)` → `PagedResult<RoomListItemDto>`, mỗi phòng đã kèm `equipments[]`.
  - `getRoom(id, signal)` → `RoomDetailDto` (thêm `closures[]` đang hiệu lực). Dùng `equipments[]` để chỉ cho chọn thiết bị thuộc phòng.
  - `listEquipment({ search?, category?, page?, pageSize? }, signal)`, `getEquipment(id, signal)`.
  - `listAll(listRooms | listEquipment, signal)` đọc hết các trang (API giới hạn 100 mỗi trang).
  - Mọi vai trò đã đăng nhập đọc được; ID là số. `features/support/api/supportApi.ts` chưa đổi, chủ sở hữu chuyển sang adapter này khi tích hợp.

> **16 frame ở trang `08 · UI States & Edge Cases` trên Figma** không phải 16 trang riêng lẻ, mà là các **trạng thái hiển thị** (`loading`, `empty`, `blocked`, `conflict`, `expired`, `anomaly`) nằm bên trong chính các màn hình tương ứng (`A01`, `A02`, `A05`, `P03`, `M01`, `M06`, `M13`, `R01`, `R05`, `R08`, `G10`, `C05`) kết hợp với bộ pattern trong `components/feedback/`.

---

## 5. Quy ước kỹ thuật bắt buộc cho dự án SCMS

1. **TypeScript cấu hình chặt (`tsconfig.app.json`):**
   - `erasableSyntaxOnly: true` → **Không dùng `enum`** của TypeScript; hãy dùng object `as const` + union type (VD: `export const CLASS_STATUS = { Draft: 'Draft', Open: 'Open' } as const`).
   - `verbatimModuleSyntax: true` → Luôn dùng `import type { ... }` khi import kiểu dữ liệu.
   - `noUnusedLocals` & `noUnusedParameters` đang bật → `tsc -b` trong hook `pre-push` sẽ chặn push nếu còn biến/tham số thừa.
2. **Định dạng hiển thị (`NFR-8`, Bảng 2-8):**
   - Tất cả ngày hiển thị `dd/mm/yyyy`, giờ theo `UTC+7` (backend lưu UTC) — tập trung xử lý trong `src/utils/date.ts`.
   - Tiền tệ VND là số nguyên không âm, phân cách hàng nghìn bằng dấu chấm (`1.200.000 ₫`) — tập trung trong `src/utils/currency.ts`.
3. **Phân quyền RBAC 35 quyền (`NFR-10`, `NFR-16`):**
   - Khai báo tập trung 35 mã quyền (VD: `payment.cash`, `injury.view`, `ai.recommend`) tại `src/config/permissions.ts`.
   - Dùng `RequirePermission` ở router và `<PermissionGate permission="...">` để ẩn nút/menu khi không có quyền.
   - Luôn xử lý phản hồi `403` từ backend trong `lib/http/` (vì đổi quyền ở `G04` có hiệu lực ngay ở request tiếp theo).
4. **Quy tắc đặt tên file:**
   - Component & Page: `PascalCase.tsx` (`QrPaymentPage.tsx`, `CashPaymentModal.tsx`).
   - Hook: `camelCase.ts` bắt đầu bằng `use` (`useQrPayment.ts`, `usePermission.ts`).
   - API / Utils / Schemas / Types / Config: `camelCase.ts` (`paymentsApi.ts`, `memberSchemas.ts`, `formatCurrency.ts`).
5. **Quy tắc Git (theo `AGENTS.md` ở thư mục gốc):**
   - Tên nhánh dạng `<type>/<short-description>` chữ thường kebab-case (VD: `feat/frontend-structure`, `feat/auth-pages`) — tránh dùng chữ hoa như `FE/auth` để qua được hook `pre-push`.
   - Commit message tiếng Anh chuẩn Conventional Commits, không chứa dấu tiếng Việt.

---

## 6. Lộ trình đề xuất khi bắt đầu code

1. **Bước 0 — Hoàn thiện hạ tầng FE:** `npm install`, tạo `.env.local`, cấu hình alias `@/*`, cài `react-router`, `@tanstack/react-query`, `react-hook-form`, `zod`, `lucide-react`, `clsx`, `tailwind-merge`; khai báo Design Tokens từ Figma vào `src/styles/`.
2. **Bước 1 — Khung nền (Foundation):** `lib/http/`, `app/providers/`, `app/router/`, `layouts/` (Public, Auth, Dashboard), `components/ui/` & `components/feedback/` (6 Shared State Patterns), `X01`, `X02`.
3. **Bước 2 — Flow 1 (Must Have):** `auth` (`A01–A05`) → `public` (`P01–P05`) → `members` & `membership` (`M01–M05`, `M12–M13`, `R01–R04`, `G02–G05`).
4. **Bước 3 — Flow 2 (Must Have):** `catalog` & `scheduling` (`G06–G14`, `M07`, `M10`, `R05`, `C01–C02`).
5. **Bước 4 — Flow 3 (Must Have):** `payments` & `reporting` (`M06`, `M11`, `R06–R08`, `R11`, `G01`, `G15–G17`).
6. **Bước 5 — Flow 4 & Flow 5 (Should / Could Have):** `training` & `ai` (`M08–M09`, `C03–C09`, `R09–R10`, `G18`).
