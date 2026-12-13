# Chuẩn Giao diện & Mẫu Code Frontend Dùng Chung (Kinetra / SCMS)

> **Phạm vi áp dụng:** Bắt buộc cho mọi thành viên Frontend (**My**, **Hải**) và mọi AI coding agent khi sửa hoặc tạo mới bất kỳ màn hình nào trong `frontend/`.
> **Liên kết Jira:** Phần dựng nền tảng code dùng chung thuộc **`SCMS-75`**. Toàn bộ các task **`SCMS-76`–`SCMS-81`** và các màn hình mới (`C01`–`C02`, `R01`–`R05`, `G10`–`G14`) bắt buộc import lại từ bộ chuẩn này — **không tự viết kiểu bảng, modal, tab, ô ngày/giờ hay formatter riêng theo từng màn**.

---

## 1. Hệ Token Màu sắc, Bề mặt & Dark Mode (`tokens.css` & `index.css`)

### 1.1. Bảng Token chuẩn (1 hệ giao diện duy nhất cho cả 4 cổng)

Mọi bề mặt và đường viền trong `frontend/src/styles/tokens.css` (`@theme`) phải dùng đúng hệ thống dưới đây — chấm dứt tình trạng 2 hệ giao diện đánh nhau (màn `#14161b` trầm vs màn nền trong suốt + viền trắng `#ffffff`):

| Vai trò | CSS Token | Giá trị chuẩn | Cách dùng |
|---|---|---|---|
| Nền trang chính | `--color-bg-canvas` | `#080808` | Nền gốc `body` |
| Nền thanh bên | `--color-bg-sidebar` | `#0a0a0a` | `DashboardLayout` sidebar & mobile topbar |
| Nền form / modal | `--color-bg-surface` | `#121212` | Input, Select, Textarea, khung `Modal` |
| **Nền thẻ & bảng** | **`--color-bg-card` / `--color-bg-table`** | **`#14161b`** | **Mọi `SurfaceCard` và `<tbody>` bảng dữ liệu (đặc, không trong suốt)** |
| **Nền tiêu đề bảng** | **`--color-bg-table-head`** | **`#1d2128`** | **Mọi `<thead>` và thanh phân trang đáy bảng** |
| Nền nổi / hover | `--color-bg-elevated` | `#1e1c1a` | Mục đang chọn trên sidebar, nút phụ, skeleton |
| **Viền mặc định** | **`--color-border-default`** | **`#262626`** | **BẮT BUỘC khai báo trong `tokens.css` (thiếu token này khiến Tailwind rơi về viền trắng `#ffffff`)** |
| Viền phân cách | `--color-border-divider` | `#262626` | Đường kẻ giữa các dòng bảng / khu vực |
| Viền nhấn / ô nhập | `--color-border-strong` | `#3d3d3d` | Input, Select, Modal khung ngoài, nút `secondary` |
| Màu nhấn thương hiệu | `--color-brand-orange` | `#ff7a00` | Nút chính, tab đang chọn, đường viền focus |
| Chữ trên nền cam | `--color-text-inverse` | `#080808` | **MỌI chữ đặt trên `bg-brand-orange`** |
| Chữ chính / phụ / mờ | `--color-text-primary` / `-secondary` / `-muted` | `#ffffff` / `#c8c8c8` / `#949494` | Phân cấp nội dung |
| Màu trạng thái | `--color-status-success` / `-warning` / `-danger` / `-info` | `#38d173` / `#f5ad24` / `#f04747` / `#479efa` | Badge, Toast, cảnh báo |

### 1.2. Luật nền tảng trong `frontend/src/index.css` (`@layer base`)

1. **Dark mode native:** Bắt buộc đặt `:root { color-scheme: dark; }` để thanh cuộn, checkbox, radio, select và popup trình duyệt không hiện nền trắng chói.
2. **Checkbox & Radio:** `input[type='checkbox'], input[type='radio'] { accent-color: var(--color-brand-orange); }`.
3. **Con trỏ chuột:** Mọi nút/tab đang bật (`button:not(:disabled)`, `[role='button']`, `[role='tab']`) phải có `cursor: pointer`.
4. **Focus bàn phím (WCAG):** Mọi phần tử tương tác (`button`, `input`, `select`, `textarea`, `a`) phải có vòng focus rõ khi dùng phím Tab: `outline: 2px solid var(--color-brand-orange); outline-offset: 2px;`. **Không** dùng `focus:outline-none` mà không kèm `focus-visible:outline-2` hoặc `focus-visible:ring-2`.
5. **Tương phản WCAG AA trên nền cam:** Nền `#ff7a00` đi với chữ trắng `#ffffff` chỉ đạt tỷ lệ `2.61:1` (rớt chuẩn `4.5:1`). **Bắt buộc** dùng chữ đen `text-text-inverse` (`#080808`, đạt `8.3:1`) cho mọi nút primary, tab đang chọn, pill đang chọn và badge số lượng màu cam.

---

## 2. Bộ Component Dùng Chung (`@/components/ui`) — Thiết kế cho `SCMS-75`

Toàn bộ component nền tảng đặt trong `frontend/src/components/ui/` và export qua `frontend/src/components/ui/index.ts`. Khi làm màn hình mới hoặc sửa màn cũ, **chỉ import từ bảng dưới**:

| Nhu cầu trên màn hình | Component chuẩn (`@/components/ui`) | Quy ước thiết kế bắt buộc |
|---|---|---|
| Logo thương hiệu | `BrandLogo` | 1 bản duy nhất (`⚡ Kinetra`, font `Chakra Petch`), dùng chung ở Navbar, Sidebar, Login, Register, 404. |
| Tiêu đề trang cổng | `PageHeader` | `title`, `description?`, `actions?`, `meta?`. Thay thế mọi header tự viết. Không gắn `(G01)`, `(C03)` vào tiêu đề. |
| Thẻ nội dung / KPI / Lưới thẻ | `SurfaceCard` | Nền đặc `bg-bg-card` (`#14161b`), viền `border-border-default` (`#262626`), dùng `flex flex-col` với `footer` gắn `mt-auto` để **chân nút luôn thẳng hàng** trên mọi lưới card (M04, G05, G09, R08). |
| Bảng dữ liệu | `DataTable`, `DataTableRow`, `DataTableCell`, `DataTableEmptyState`, `DataTablePagination` | Dùng chung cho **cả 4 cổng** (`bg-bg-table` `#14161b`, `thead` `bg-bg-table-head` `#1d2128`, viền `#262626`, `overflow-x-auto` chống tràn ngang). Cột số/tiền bật `tabular-nums text-right`. `DataTableEmptyState` xử lý đủ 4 trạng thái `loading` (skeleton) / `empty` (kèm `Xóa bộ lọc` hoặc CTA) / `error` (kèm `Thử lại`) / `unavailable`. |
| Huy hiệu trạng thái | `StatusBadge` | Pill bo tròn có chấm màu semantic (`success`, `warning`, `danger`, `info`, `orange`, `neutral`), font `text-xs` (`12px`), lấy nhãn + màu từ `@/utils/enumLabels`. |
| Tab & Bộ lọc nhanh | `Tabs`, `FilterPills` | `Tabs` dùng `role="tablist"`/`role="tab"`, `FilterPills` dùng `role="group"`/`aria-pressed`. Mục đang chọn **bắt buộc** `bg-brand-orange text-text-inverse font-semibold`. |
| Hộp thoại chuẩn | `Modal` | Render qua `createPortal(..., document.body)` ở **`z-40`** (luôn nằm **dưới** `ToastProvider` `z-50` — **cấm** dùng `<dialog>.showModal()` vì Top Layer đè mất Toast). Luôn có tiêu đề `h2`, nút đóng `×` góc phải tối thiểu `36×36px` (`aria-label="Đóng hộp thoại"`), 1 listener `Escape` duy nhất (`stopImmediatePropagation`), khóa cuộn `body` và trả focus khi đóng. |
| Hộp thoại xác nhận xóa / hủy | `ConfirmDestructiveModal` | Đặt ở **`z-[45]`** (trên `Modal` `z-40`, dưới `Toast` `z-50`), hỗ trợ phím `Escape`. Bắt buộc nêu rõ hành động không hoàn tác và nút xác nhận dùng động từ cụ thể (`Xóa kế hoạch`, `Hủy đơn`). |
| Chọn ngày (`dd/mm/yyyy`) | `DateField` | **Thay thế 100% `<input type="date">`** (22 vị trí). Hiển thị & nhập dạng **`dd/mm/yyyy`**, kèm lịch popup dark-mode (tiêu đề `Tháng M/YYYY`, thứ `T2`–`CN`, hỗ trợ `min`/`max`, nút `Hôm nay`/`Xóa`), giá trị state & gửi API là ISO `YYYY-MM-DD`. |
| Chọn giờ 24h (`HH:mm`) | `TimeField` | **Thay thế 100% `<input type="time">`** (14 vị trí ở `G17` và form lịch). Chỉ dùng định dạng **24 giờ `HH:mm`** (`05:30`, `21:00`), tuyệt đối không hiện `AM/PM`. |
| Nút bấm | `Button` | 4 biến thể: `primary` (cam chữ đen), `secondary`, `ghost`, `danger` (đỏ). Kích thước `md` (mặc định) và `sm` (`min-h-[36px]`). |
| Ô nhập liệu | `TextField`, `SelectField`, `TextareaField`, `CurrencyInput`, `OtpInput` | Đồng bộ 1 style viền `border-border-strong` + nền `bg-bg-surface` + báo lỗi `role="alert"`. `TextareaField` có bộ đếm `N / maxLength`. `CurrencyInput` tự ngăn cách nghìn `1.690.000` + hậu tố `₫` và trả về số nguyên VND (`number \| null`). |
| Vùng rỗng / Lỗi ngoài bảng | `EmptyState` | Dùng cho biểu đồ, danh sách thẻ, dashboard (như `G15`, `M01`, `C01`, `R01`) — không bao giờ để khung đen trống trơn không có giải thích. |

### 2.1. Chuẩn Sidebar & Responsive Layout (`DashboardLayout` & `SidebarAccountFooter`)

- **Desktop (`>= 1024px`, `lg:`):**
  - Sidebar rộng `248px`, cố định `lg:sticky lg:top-0 lg:h-screen lg:overflow-hidden`.
  - Brand header ghim trên, `<nav>` cuộn độc lập (`min-h-0 flex-1 overflow-y-auto`), `SidebarAccountFooter` ghim đáy (chứa `Đổi mật khẩu` và `Đăng xuất` dạng nút rõ ràng cao `≥ 36px`).
  - Nhóm menu có từ 2 mục trở lên dùng dạng gập/mở (`accordion`, tự mở nhóm chứa route hiện tại).
- **Mobile & Tablet (`< 1024px`):**
  - **Không** đổ nguyên khối sidebar chiếm hết màn hình đầu tiên.
  - Thu gọn thành **Mobile Topbar** cao `56px` (`h-14`, nút hamburger `≥ 36×36px` `aria-label="Mở menu điều hướng"` + `BrandLogo` gọn + tên cổng).
  - Bấm hamburger mở **Slide-over Drawer** (`z-40`) có nền mờ `bg-black/70`; bấm mục menu, bấm backdrop hoặc nhấn `Escape` tự đóng drawer.
- **Không tràn ngang:** Mọi trang ở `390px`, `768px`, `1280px`, `1440px` phải giữ `document.documentElement.scrollWidth <= window.innerWidth`.

---

## 3. Chuẩn Utilities & Nguồn Enum Duy Nhất (`@/utils`)

### 3.1. Ngày giờ — Khóa cứng múi giờ Việt Nam (`frontend/src/utils/date.ts`)

Mọi logic ngày/giờ **bắt buộc** import từ `@/utils/date` (khóa `VN_TIME_ZONE = 'Asia/Ho_Chi_Minh'`, dùng `Intl.DateTimeFormat`). **Cấm** dùng `new Date().toISOString().slice(0, 10)` hoặc cắt chuỗi UTC `iso.slice(11, 16)` (gây lỗi lệch `-7 giờ` và lùi ngày `30/11`).

| Hàm chuẩn | Đầu vào → Đầu ra |
|---|---|
| `todayIsoVn()` / `todayIso()` | Ngày hôm nay theo giờ VN → `'YYYY-MM-DD'` |
| `firstDayOfMonthIsoVn()` | Ngày mùng 1 tháng hiện tại theo giờ VN → `'YYYY-MM-DD'` |
| `formatDateVn(value)` | ISO date/datetime hoặc `Date` → `'dd/mm/yyyy'` (ví dụ `06/12/2026`) |
| `formatDateTimeVn(value)` | ISO datetime hoặc `Date` → `'dd/mm/yyyy HH:mm'` (2 chữ số, không giây) |
| `formatTimeVn(value)` | ISO datetime hoặc `Date` → `'HH:mm'` (24 giờ theo giờ VN) |
| `formatWeekdayVn(value)` | ISO date/datetime → `'Thứ 2'` .. `'Thứ 7'`, `'Chủ nhật'` |
| `isoDateToVnDisplay(iso)` | `'2026-12-06'` → `'06/12/2026'` |
| `vnDisplayToIsoDate(text)` | `'06/12/2026'` → `'2026-12-06'` (kiểm tra ngày hợp lệ thật, từ chối `31/02/2026`) |

### 3.2. Tiền tệ & Đường dẫn ảnh (`currency.ts`, `assets.ts`)

- `formatVnd(amount)` (`@/utils/currency`): luôn xuất số nguyên ngăn cách bằng dấu chấm + **`₫`** (ví dụ `2.390.000 ₫`), **cấm** dùng chữ `đ`.
- `formatSignedVnd(amount)`: hỗ trợ số âm cho biên nhận điều chỉnh (ví dụ `-500.000 ₫`).
- `formatVndInput(n)` / `parseVndInput(raw)`: dùng cho `CurrencyInput`.
- `resolveAssetUrl(path)` (`@/utils/assets`): tự ghép `VITE_API_BASE_URL` khi Backend trả đường dẫn tương đối `/uploads/...`, giữ nguyên nếu đã là `http(s)://` hoặc `data:`.

### 3.3. Bảng Enum chuẩn khớp 1-1 với Backend (`@/utils/enumLabels.ts`)

Mọi màn hình **chỉ được** dùng đúng giá trị enum của Backend (`docs/db/v1.3-2026-12-06/scms.dbml` & `SCMS.Domain/Enums`) và map nhãn tiếng Việt + tone màu tập trung tại `frontend/src/utils/enumLabels.ts`.

> **Cảnh báo 5 nhóm Enum đã từng bị FE code lệch (bắt buộc sửa đồng bộ):**
> 1. Trạng thái đơn cần xử lý: dùng **`NEEDS_REVIEW`** *(KHÔNG phải `NEEDS_ACTION` hay `NEEDS_RESOLUTION`)*
> 2. Loại đơn lớp học: dùng **`CLASS`** và **`CLASS_DIFFERENCE`** *(KHÔNG phải `CLASS_ENROLLMENT` hay `CLASS_TRANSFER_DIFF`)*
> 3. Loại biên nhận (`Invoice.Kind`): dùng **`ORIGINAL`**, **`VOID`**, **`ADJUSTMENT`** *(KHÔNG phải `ISSUED` hay `ADJUSTED`)*
> 4. Trạng thái ghi danh chờ hoàn tiền: dùng **`AWAITING_REFUND`** *(KHÔNG phải `PENDING_REFUND`)*
> 5. Trạng thái lớp học: dùng **`ONGOING`** và **`FINISHED`** *(KHÔNG phải `IN_PROGRESS` hay `COMPLETED`)*

| Nhóm Enum | Giá trị BE chuẩn → Nhãn tiếng Việt (`StatusBadge` tone) |
|---|---|
| `AccountStatus` | `PENDING_ACTIVATION` → Chưa kích hoạt (`warning`) · `ACTIVE` → Hoạt động (`success`) · `LOCKED` → Đã khóa (`danger`) |
| `Gender` | `MALE` → Nam · `FEMALE` → Nữ · `OTHER` → Khác |
| `RoleCode` | `MANAGER` → Quản lý · `COACH` → Huấn luyện viên · `RECEPTIONIST` → Lễ tân · `MEMBER` → Học viên |
| `CourseLevel` | `BASIC` → Cơ bản (`info`) · `INTERMEDIATE` → Trung cấp (`orange`) · `ADVANCED` → Nâng cao (`danger`) |
| `CourseStatus` | `ACTIVE` → Đang mở (`success`) · `DISCONTINUED` → Ngừng mở (`neutral`) |
| `ActiveStatus` | `ACTIVE` → Hoạt động (`success`) · `INACTIVE` → Ngừng hoạt động (`neutral`) |
| `ClosureType` | `MAINTENANCE` → Bảo trì (`warning`) · `EVENT` → Sự kiện (`info`) · `OTHER` → Khác (`neutral`) |
| `ClosureStatus` | `ACTIVE` → Đang hiệu lực (`warning`) · `CANCELLED` → Đã hủy (`neutral`) |
| `ClassStatus` | `DRAFT` → Nháp (`neutral`) · `OPEN` → Mở đăng ký (`info`) · `ONGOING` → Đang diễn ra (`success`) · `FINISHED` → Đã kết thúc (`neutral`) · `CANCELLED` → Đã hủy (`danger`) |
| `SessionStatus` | `DRAFT` → Nháp (`neutral`) · `SCHEDULED` → Đã lên lịch (`info`) · `COMPLETED` → Đã hoàn thành (`success`) · `CANCELLED` → Đã hủy (`danger`) |
| `EnrollmentStatus` | `PENDING_PAYMENT` → Chờ thanh toán (`warning`) · `ENROLLED` → Đang theo học (`success`) · `EXPIRED` → Hết hạn (`neutral`) · `CANCELLED` → Đã hủy (`danger`) · `AWAITING_CHOICE` → Chờ chọn phương án (`orange`) · `PENDING_DECISION` → Quá hạn chọn (`warning`) · `TRANSFERRED` → Đã chuyển lớp (`info`) · `AWAITING_REFUND` → Chờ hoàn tiền (`warning`) · `REFUNDED` → Đã hoàn tiền (`neutral`) |
| `MembershipStatus` | `PENDING_PAYMENT` → Chờ thanh toán (`warning`) · `PENDING_START` → Chờ hiệu lực (`info`) · `ACTIVE` → Đang hiệu lực (`success`) · `EXPIRED` → Hết hạn (`neutral`) · `CANCELLED` → Đã hủy (`danger`) |
| `OrderType` | `MEMBERSHIP` → Gói thành viên · `CLASS` → Đăng ký lớp · `CLASS_DIFFERENCE` → Chênh lệch chuyển lớp |
| `OrderStatus` | `PENDING` → Chờ thanh toán (`warning`) · `PAID` → Đã thanh toán (`success`) · `EXPIRED` → Hết hạn (`neutral`) · `CANCELLED` → Đã hủy (`danger`) · `NEEDS_REVIEW` → Cần xử lý (`orange`) · `RESOLVED` → Đã xử lý (`info`) |
| `ReviewReason` | `LATE_NO_SEAT` → Tiền về trễ, lớp hết chỗ · `CANCELLED_ORDER` → Tiền về cho đơn đã hủy · `AMOUNT_MISMATCH` → Số tiền không khớp |
| `Resolution` | `ACCEPTED` → Chấp nhận & hoàn tất · `TRANSFERRED` → Đã chuyển lớp · `REFUNDED` → Đã hoàn tiền |
| `PaymentMethod` | `VIETQR` → Chuyển khoản VietQR · `CASH` → Tiền mặt |
| `ReceiptKind` | `ORIGINAL` → Bản gốc (`success`) · `VOID` → Bản hủy (`danger`) · `ADJUSTMENT` → Bản điều chỉnh (`warning`) |
| `AttendanceStatus` | `PRESENT` → Có mặt (`success`) · `LATE` → Đi trễ (`warning`) · `ABSENT` → Vắng mặt (`danger`) |
| `MeasurementMethod` | `SCALE` → Cân thông thường · `BODY_COMPOSITION` → Máy đo thành phần cơ thể · `TAPE` → Thước dây · `OTHER` → Khác |
| `AiStatus` | `PROCESSING` → Đang xử lý (`info`) · `DONE` → Hoàn tất (`success`) · `FAILED` → Thất bại (`danger`) |
| `TicketCategory` | `PAYMENT` → Thanh toán · `CLASS` → Lớp học · `ACCOUNT` → Tài khoản · `FACILITY` → Cơ sở vật chất · `OTHER` → Khác |
| `TicketStatus` | `NEW` → Mới (`info`) · `IN_PROGRESS` → Đang xử lý (`warning`) · `DONE` → Đã xong (`success`) |

---

## 4. Chuẩn Typography, Accessibility & UX Microcopy Tiếng Việt

Áp dụng nguyên tắc thiết kế giao diện tiếng Việt (`Be Vietnam Pro` + `Chakra Petch`):

1. **Chiều cao dòng (`line-height`) chống cắt dấu chồng (`Ệ`, `Ấ`, `Ộ`, `Ữ`):**
   - Tiêu đề (`h1`–`h6`, Hero): **`line-height >= 1.20`** (khuyến nghị `1.20`–`1.30`).
   - Nội dung văn bản (`p`, bảng, mô tả): **`line-height >= 1.50`**.
2. **Kích thước chữ & vùng chạm:**
   - Cỡ chữ nhỏ nhất cho nhãn đọc được là **`12px` (`text-xs`)** — không dùng `10px`–`11px` cho email, tiêu đề nhóm hay nhãn quan trọng.
   - Chiều cao tối thiểu nút bấm là **`36px`** (sàn WCAG 2.2 là `24px`, nút cảm ứng mobile ưu tiên `40px`–`44px`).
3. **Viết nhãn gọn, chủ động, đúng giọng giao diện:**
   - Nút bấm `≤ 24` ký tự, bắt đầu bằng động từ cụ thể (`Lưu thay đổi`, `Tạo lớp mới`, `Thu tiền mặt` — tránh `Gửi đi`, `OK`, `Đồng ý`).
   - Tab `≤ 18` ký tự (`Tổng quan`, `Đơn hàng`, `Biên nhận`).
   - Badge trạng thái `≤ 16` ký tự (`Đang hiệu lực`, `Chờ thanh toán`).
   - Toast `≤ 90` ký tự, khớp động từ với nút vừa bấm (`Đã lưu kế hoạch tập`).
   - **Không** đệm `"bạn"`, `"vui lòng"`, `"xin"` vào nhãn nút hoặc tab.
4. **Trạng thái Rỗng / Lỗi / Xóa:**
   - **Empty State:** Nêu rõ bối cảnh + nút hành động (`Chưa có lớp học nào khớp bộ lọc.` + nút `Xóa bộ lọc` hoặc `+ Tạo lớp mới`). Không để `"Không có dữ liệu"` cụt lủn hoặc khung đen trống trơn.
   - **Error State:** Giải thích ngắn nguyên nhân dễ hiểu + nút `Thử lại`.
   - **Destructive Modal:** Cảnh báo rõ hậu quả không hoàn tác + nút xác nhận ghi rõ hành động (`Xóa thiết bị`, `Hủy biên nhận`).

---

## 5. Checklist "CẤM" Khi Code & Review PR Frontend

Mọi PR vào `dev` vi phạm bất kỳ mục nào dưới đây sẽ bị yêu cầu sửa trước khi merge:

1. **CẤM** để lộ mã kỹ thuật lên giao diện người dùng cuối: `FR-*`, `BR-*`, `NFR-*`, `UC01`–`UC50`, `SCMS-*`, mã màn hình `(G01)`–`(G18)` / `(C01)`–`(C09)` / `(R01)`–`(R11)` / `(M01)`–`(M13)` / `(X01)`, tên bảng DB (`training_plan_versions`), key `localStorage`, hay đường dẫn API (`POST /api/refunds`).
2. **CẤM** tự viết `<table>` chay hoặc style bảng riêng — luôn dùng `DataTable` (`#14161b` / `#1d2128` / `#262626`).
3. **CẤM** dùng `<input type="date">` hoặc `<input type="time">` thô — luôn dùng `DateField` (`dd/mm/yyyy`) và `TimeField` (24h `HH:mm`).
4. **CẤM** dùng `<dialog>.showModal()` (đè mất Toast) hoặc tự chế overlay modal mới — luôn dùng `Modal` / `ConfirmDestructiveModal`.
5. **CẤM** đặt `text-white` trên nền `bg-brand-orange` — luôn dùng `text-text-inverse` (`#080808`).
6. **CẤM** tự nhân bản `todayIso`, `formatVnd`, `formatDateTime` trong file page hoặc cắt chuỗi `.toISOString().slice(...)` — luôn import từ `@/utils/date` và `@/utils/currency`.
7. **CẤM** hiển thị raw enum tiếng Anh (`MALE`, `COMPLETED`, `OPEN`, `RESOLVED`, `GENERAL`) — luôn dịch qua `@/utils/enumLabels`.
8. **CẤM** dùng ký hiệu `đ` — thống nhất 100% `₫` qua `formatVnd`.
9. **CẤM** âm thầm đổ dữ liệu giả (mock fallback) khi API lỗi ở bản build production; nếu tạm giữ mock ở `DEV`, phải kiểm `import.meta.env.DEV` và hiển thị banner báo rõ đang xem dữ liệu mẫu.
10. **CẤM** đánh dấu xong việc hoặc mở PR khi chưa chạy `npm run lint`, `npm run build` và Playwright E2E (`cd e2e && npm test`) trên stack local (`:5012` + `:5173`).

---

## 6. Khung Mẫu (Template) 1 Trang Cổng Nội Bộ Chuẩn

Khi tạo trang mới hoặc chuẩn hóa trang cũ, bám đúng bố cục và cách import sau:

```tsx
import { useState } from 'react'
import {
  Button,
  DataTable,
  DataTableCell,
  DataTableEmptyState,
  DataTablePagination,
  DataTableRow,
  DateField,
  Modal,
  PageHeader,
  StatusBadge,
  SurfaceCard,
  Tabs,
} from '@/components/ui'
import { formatVnd } from '@/utils/currency'
import { formatDateVn, todayIsoVn } from '@/utils/date'
import { getEnumMeta, ORDER_STATUS_META } from '@/utils/enumLabels'

export function ExamplePortalPage() {
  const [tab, setTab] = useState<'ALL' | 'PENDING' | 'NEEDS_REVIEW'>('ALL')
  const [fromDate, setFromDate] = useState(todayIsoVn())
  const [modalOpen, setModalOpen] = useState(false)

  // Dữ liệu lấy từ API thật, luôn có đủ trạng thái loading / error / empty
  const status: 'loading' | 'empty' | 'error' | 'ready' = 'ready'
  const rows: { id: number; code: string; status: string; amount: number; createdAt: string }[] = []

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Quản lý đơn hàng"
        description="Theo dõi đơn thanh toán VietQR, thu tiền mặt tại quầy và xử lý đơn lệch giao dịch."
        actions={
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            Tạo đơn mới
          </Button>
        }
      />

      <SurfaceCard padding="md">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Tabs
            ariaLabel="Lọc theo trạng thái đơn"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'ALL', label: 'Tất cả' },
              { value: 'PENDING', label: 'Chờ thanh toán' },
              { value: 'NEEDS_REVIEW', label: 'Cần xử lý' },
            ]}
          />
          <div className="w-full sm:w-[220px]">
            <DateField label="Từ ngày" value={fromDate} onChange={setFromDate} />
          </div>
        </div>
      </SurfaceCard>

      <DataTable
        label="Danh sách đơn hàng"
        headers={[
          'Mã đơn',
          'Ngày tạo',
          { label: 'Số tiền', align: 'right' },
          'Trạng thái',
        ]}
        footer={
          <DataTablePagination page={1} pageSize={20} totalCount={rows.length} onPage={() => {}} />
        }
      >
        {status !== 'ready' || rows.length === 0 ? (
          <DataTableEmptyState
            columns={4}
            status={status === 'ready' ? 'empty' : status}
            message={
              status === 'error'
                ? 'Không tải được danh sách đơn hàng.'
                : 'Chưa có đơn hàng nào khớp bộ lọc hiện tại.'
            }
            onRetry={() => {}}
            onClear={() => setTab('ALL')}
          />
        ) : (
          rows.map((row) => {
            const badge = getEnumMeta(ORDER_STATUS_META, row.status)
            return (
              <DataTableRow key={row.id}>
                <DataTableCell className="font-medium text-text-primary">{row.code}</DataTableCell>
                <DataTableCell>{formatDateVn(row.createdAt)}</DataTableCell>
                <DataTableCell numeric>{formatVnd(row.amount)}</DataTableCell>
                <DataTableCell>
                  <StatusBadge tone={badge.tone} label={badge.label} />
                </DataTableCell>
              </DataTableRow>
            )
          })
        )}
      </DataTable>

      <Modal
        open={modalOpen}
        title="Tạo đơn mới"
        size="md"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button variant="primary" onClick={() => setModalOpen(false)}>
              Xác nhận tạo
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-secondary">Nội dung biểu mẫu đặt trong đây.</p>
      </Modal>
    </div>
  )
}
```
