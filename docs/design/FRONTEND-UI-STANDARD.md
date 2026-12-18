# Chuẩn giao diện frontend Kinetra

Áp dụng cho các cổng Quản lý, Huấn luyện viên, Lễ tân và Học viên. Dùng bộ token và thành phần chung của React, Tailwind CSS v4 và Base UI. Dùng Lucide cho biểu tượng, Sonner cho thông báo, Recharts cho biểu đồ và thành phần lịch của dự án cho lịch nghiệp vụ.

## Màu và chữ

Token được khai báo trong `frontend/src/styles/tokens.css`. `frontend/src/index.css` đặt `color-scheme: dark` và kiểu focus bàn phím cho điều khiển tương tác.

| Vai trò | Utility Tailwind | Giá trị |
|---|---|---|
| Nền trang, nền sidebar | `bg-bg-canvas`, `bg-bg-sidebar` | `#080808`, `#0a0a0a` |
| Nền điều khiển | `bg-bg-surface` | `#121212` |
| Thẻ, bảng | `bg-bg-card`, `bg-bg-table` | `#14161b` |
| Đầu bảng và phân trang | `bg-bg-table-head` | `#1d2128` |
| Viền thẻ và phân cách | `border-border-default`, `border-border-divider` | `#262626` |
| Viền điều khiển | `border-border-strong` | `#3d3d3d` |
| Nút chính và focus | `bg-brand-orange`, `outline-brand-orange` | `#ff7a00` |
| Chữ trên nền cam | `text-text-inverse` | `#080808` |
| Chữ chính, phụ, mờ | `text-text-primary`, `text-text-secondary`, `text-text-muted` | `#ffffff`, `#c8c8c8`, `#949494` |
| Trạng thái | `status-success`, `status-warning`, `status-danger`, `status-info` | `#38d173`, `#f5ad24`, `#f04747`, `#479efa` |

Dùng Be Vietnam Pro (`font-sans`) cho tiêu đề nghiệp vụ, điều hướng, bảng, form và số liệu. Chỉ giữ Chakra Petch (`font-display`) cho logo Kinetra và khẩu hiệu thương hiệu; không dùng cho tiêu đề trang, bảng hay số liệu. `font-mono` được trỏ về Be Vietnam Pro, không có font thứ ba và không tự khai báo `font-family` ở từng màn hình.

| Nội dung | Utility và kích thước | Độ đậm và chiều cao dòng |
|---|---|---|
| Tiêu đề trang | `text-page-heading`, 28px | 700, 1.25 |
| Tiêu đề khu vực, hộp thoại | `text-section-heading`, 20px | 600, từ 1.25 |
| KPI | `text-kpi`, 30px | 700, 1.2, `tabular-nums` |
| Nội dung, ô bảng, điều khiển | `text-sm`, 14px | 400–600, từ 1.5 |
| Chữ phụ, nhãn trạng thái | `text-xs` hoặc 13px | Từ 1.5 |

Dùng nút và điều khiển cao tối thiểu 40px, nút `size="sm"` và nút biểu tượng 36px. Bo 8px cho điều khiển và 12px cho thẻ, bảng và hộp thoại. Cách các khu vực 24px. Cách các trường liên quan 12–16px.

## Thành phần và đường dẫn import

| Thành phần | Import | Props và cách dùng |
|---|---|---|
| `PageHeader` | `@/components/ui` | `title`, `description?`, `actions?`, `className?`. `ManagementHeading` nhận `action` và dùng lại `PageHeader`. |
| `SurfaceCard` | `@/components/ui` | Thẻ `section` nhận các thuộc tính HTML, kể cả `aria-labelledby`. Dùng cho biểu đồ, thông tin và nhóm hành động. |
| `Button` | `@/components/ui` | `variant="primary" \| "secondary" \| "ghost" \| "danger"`, `size="md" \| "sm"`, `fullWidth?`, `isLoading?`, `loadingText?`. Mặc định `type="button"`. |
| `TextField` | `@/components/ui` | `label`, `error?`, `rightAdornment?` và thuộc tính của input. `type="date"` dùng `DatePicker`. |
| `Select` | `@/components/ui` | `value`, `onValueChange(value)` hoặc `onChange(event)`, `options` hoặc các thẻ `option`, `disabled`, `required`, nhãn qua `id` hoặc ARIA. |
| `DatePicker`, `TimeField` | `@/components/ui` | Nhập ngày và giờ theo quy ước bên dưới. |
| `ManagementTable`, `ManagementTableState`, `ManagementPagination` | `@/components/management/ManagementTable` | Phân trang cỡ cố định 10 dòng, không có ô chọn dòng mỗi trang; có ô nhập số trang (Enter hoặc rời ô để nhảy, vượt trang cuối thì lấy trang cuối). Bảng có `label`, `headers`, `busy?`, `footer?`, `stickyActions?`, `columnSorts?`, `sort?` và các dòng. Thành phần trạng thái nhận `columns`, `resource`, `unavailable`, `empty`, `onRetry?`, `onClear?`. |
| `TableIconAction`, `TableActionGroup`, `ManagementFilters` | `@/components/management/ManagementTable` | Nút biểu tượng nhận `label`, `icon`, `tone?` và thuộc tính nút. Nhóm lọc nhận `label`, `options`, `value`, `onChange`, và dùng `aria-pressed`. |
| `PaginatedRows` | `@/components/management/PaginatedRows` | Nhận tập `rows` đầy đủ, render qua `children(visibleRows)`. `resetKey` đặt lại trang khi thay đổi bộ lọc. `fixedPageSize` phù hợp với nơi có cỡ trang cố định. Thanh phân trang luôn hiển thị khi có dữ liệu, kể cả khi chỉ có một trang. `searchText(row)` bật ô tìm không phân biệt hoa thường và dấu (qua `normalizeSearch`), `sorts` (`{key,label,compare}`, mục đầu là mặc định) bật sắp xếp, `sortInHeaders` chuyển sắp xếp lên tiêu đề cột của bảng; cả hai chạy trên toàn bộ tập trước khi chia trang. |
| `ListToolbar`, `SearchField`, `SortControl`, `ToolbarField`, `StatusFilter` | `@/components/management/*` | `ListToolbar` là một form chứa toàn bộ khu vực tìm kiếm, lọc và sắp xếp của một danh sách: `label`, `placeholder`, `searchText`, `onSearchText`, `onSubmit`, `onClear`, `children` (các bộ lọc), và tùy chọn `sort`, `instant`, `isFiltered`, `resultCount`, `tabs`, `error`, `submitLabel`, `submitDisabled`, `searchMaxLength`, `noSearch` cùng các `data-testid` cho tìm kiếm, nút gửi và nút xóa. Các màn danh mục cũ dùng cùng thành phần qua tên `CatalogFilterBar`; `BillingFilters` của Lễ tân là lớp bọc mỏng quanh nó. `ToolbarField` đặt tên hiển thị phía trên một bộ lọc. `StatusFilter` hiện từng trạng thái thành nút khi có tối đa 3 lựa chọn và thành danh sách thả xuống khi nhiều hơn, nhãn "Tất cả" suy ra từ `title`. |
| `ManagementDialog` | `@/components/management/ManagementDialog` | `title`, `onClose`, `size?`, `description?`, `footer?`. Hộp thoại giữa màn hình có ba cỡ `compact` 500px, `standard` 640px (mặc định) và `wide` 960px. Dùng `footer` để giữ nút thao tác trong tầm nhìn khi cuộn nội dung. |
| `Drawer` | `@/components/ui` | Chi tiết có trạng thái điều khiển qua `open`, `onOpenChange`, và tùy chọn `side`, `title`, `description`, `footer`. Dùng cho bảng chi tiết hoặc điều hướng. |
| `ConfirmDestructiveModal` | `@/components/feedback/ConfirmDestructiveModal` | `open`, `title`, `description`, `confirmLabel`, `onConfirm`, `onCancel`, `busy?`. Giải thích hệ quả và dùng động từ cụ thể trên nút xác nhận. |
| `StatusBadge` | `@/components/domain/StatusBadge` | Nhãn gọn nhận `children`, `tone?` và `className?`. Dùng cho loại, cấp độ hoặc nhóm dữ liệu. |
| `StatusDot`, `InlineBanner`, `LoadErrorState` | `@/components/domain/StatusDot` và `@/components/feedback/*` | Trạng thái luôn có nhãn. Dùng banner cho phản hồi hoặc lỗi có nút thử lại và skeleton tương ứng khi đang tải. |

## Bảng, tìm kiếm và phân trang

Dùng `managementRow` và `managementCell` trong `@/components/management/managementPresentation`. Khai báo cột số bằng `{ label: 'Doanh thu', align: 'right' }` và thêm `text-right tabular-nums` vào ô dữ liệu. Đặt các thao tác của dòng về bên phải và cung cấp tên hành động gắn với bản ghi. Đưa mô tả dài vào hộp thoại chi tiết hoặc `details` có tiêu đề thao tác rõ ràng.

`ManagementTable` có vùng cuộn ngang riêng, nhận focus bằng bàn phím. Giảm cột bằng cách xếp dữ liệu liên quan trong một ô. Dùng `min-w-0` cho phần tử grid hoặc flex chứa bảng. Dùng `stickyActions` nếu bảng rộng cần giữ cột thao tác cuối luôn trong tầm bấm trên điện thoại. Dùng skeleton, trạng thái rỗng, lỗi hoặc chưa khả dụng qua `ManagementTableState`.

### Tìm kiếm, lọc và sắp xếp

Mọi danh sách có dữ liệu để tra cứu dùng `ListToolbar`, không tự viết khung lọc riêng. Khung này luôn có cùng thứ tự: (1) ô tìm kiếm cùng ô sắp xếp, luôn là dòng trên cùng của mọi danh sách; (1b) ngay dưới đó là nhóm nút chuyển chế độ nếu có, ví dụ Đơn hàng và Biên nhận; (2) các bộ lọc, mỗi bộ lọc có tên hiển thị phía trên; (3) thông báo lỗi nếu tổ hợp lọc không hợp lệ. Số kết quả và nút Xóa bộ lọc không có hàng riêng: chúng nằm ở cuối hàng bộ lọc cuối cùng (hoặc cuối hàng đầu nếu danh sách không có bộ lọc), và các bộ lọc tự giãn để lấp đầy hàng, nên không hàng nào bị bỏ trống một nửa. Danh sách mà máy chủ không hỗ trợ tìm kiếm (ví dụ Đánh giá lớp và HLV) dùng `noSearch`: khung bỏ hàng tìm kiếm và chỉ hiện các bộ lọc. Cả khung là một form, nên Enter áp dụng tìm kiếm cùng mọi bộ lọc. Phím Escape trong ô tìm kiếm xóa nội dung. Nút Xóa bộ lọc bị vô hiệu hóa khi chưa có gì để xóa, và số kết quả nằm trong vùng `aria-live`. Trên màn hẹp, ô tìm kiếm và ô sắp xếp chiếm cả chiều ngang.

Chọn cách tìm và lọc theo loại dữ liệu đang hiển thị:

| Loại dữ liệu | Tìm kiếm | Bộ lọc | Sắp xếp |
|---|---|---|---|
| Danh mục có tên (môn, khóa học, phòng, thiết bị, gói thành viên) | Một ô tìm theo tên và các trường mô tả ngắn, tìm ngay khi gõ (`instant`) | Thuộc tính phân loại: môn, cấp độ, loại phòng, nhóm thiết bị; trạng thái dùng `StatusFilter` | Tên A đến Z mặc định, rồi các cột số (số lớp, số buổi, đã lắp, hư hỏng) |
| Người (thành viên, nhân sự, huấn luyện viên) | Tên, email, số điện thoại và mã; gửi lên server bằng nút Tìm | Trạng thái tài khoản, vai trò (nhân sự), gói thành viên và lớp đang học (thành viên) | Tên, email, ngày hết hạn |
| Giao dịch tài chính (đơn hàng, biên nhận, giao dịch, hoàn tiền) | Mã chứng từ, tên hoặc mã học viên, mã giao dịch; server hoặc toàn bộ tập đã tải | Khoảng ngày (Từ ngày, Đến ngày), phương thức, trạng thái, nguồn | Ngày mới nhất mặc định, rồi số tiền và mã |
| Nhật ký và sự kiện theo thời gian | Người thực hiện; mã đối tượng là bộ lọc riêng | Khoảng thời điểm có giờ, loại hành động, đối tượng, nhóm thao tác | Theo thời điểm, mới nhất trước |
| Lịch và buổi học | Tên lớp, khóa, huấn luyện viên, phòng | Môn, trạng thái, còn chỗ hay đã đầy, khoảng ngày | Ngày bắt đầu, ngày kết thúc, sĩ số |
| Hàng đợi xử lý (đối soát, phiếu hỗ trợ) | Mã, học viên, lý do | Loại mục, trạng thái | Thời điểm phát sinh, số tiền, mã đơn, tên học viên |

Quy tắc chung: ô tìm kiếm chỉ chứa văn bản; thuộc tính có tập giá trị rõ ràng là bộ lọc, không bắt người dùng gõ. Tìm kiếm không phân biệt hoa thường và dấu (`normalizeSearch`). Tập dữ liệu nhỏ hoặc đã tải đủ thì tìm và sắp xếp ở trình duyệt; tập lớn thì gửi lên server và dùng nút gửi. Khoảng ngày phải kiểm tra Từ ngày không lớn hơn Đến ngày, báo qua `error` và chặn gửi. Mỗi bộ lọc đặt `aria-label` trùng tên hiển thị; ô sắp xếp có thể đặt `sort.label` khi "Sắp xếp" quá chung.

**Sắp xếp bằng tiêu đề cột.** Danh sách hiển thị dạng bảng không dùng ô chọn "Sắp xếp" trên màn từ `sm` trở lên: người dùng bấm vào tiêu đề cột. Lần bấm đầu sắp xếp theo cột đó (chữ và số tăng dần, ngày và số lượng như sĩ số, số tiền giảm dần trước), lần thứ hai đảo chiều, lần thứ ba trở về thứ tự mặc định của danh sách. Cột đang sắp xếp hiện mũi tên lên hoặc xuống màu cam, các cột còn lại hiện biểu tượng mờ để báo có thể bấm; ô tiêu đề mang `aria-sort`. Cột trạng thái (đã có bộ lọc riêng) và cột thao tác không sắp xếp. Trên điện thoại (dưới `sm`) và ở danh sách dạng thẻ (lịch học của học viên, kết quả buổi tập, chế độ lưới của phòng và môn) vẫn giữ ô chọn "Sắp xếp". Cách nối:

- `ManagementTable` nhận `columnSorts` (khóa là nhãn tiêu đề, giá trị `{ asc?, desc?, first? }` là khóa của tùy chọn sắp xếp) và `sort` (`{ value, defaultKey, onChange }`).
- `PaginatedRows` với `sortInHeaders` tự truyền `sort` xuống bảng qua context và ẩn ô chọn trên màn rộng; trang chỉ cần thêm `columnSorts` cho bảng.
- `useCatalogList` nhận `columnSorts` và trả về `toolbarSort`, `tableSort`, `columnSorts`.
- Danh sách sắp xếp ở server dùng `ListToolbar` với `sort.inHeaders: true` và truyền cùng `value`, `onChange` vào `sort` của bảng.
- Mỗi cột sắp xếp được cần đủ hai chiều trong danh sách tùy chọn để ô chọn trên điện thoại và tiêu đề cột luôn khớp nhau.

### Danh sách có phân trang từ API

`useCatalogList` trong `@/features/catalog/hooks/useCatalogList` nhận hàm tải ổn định và bộ lọc ban đầu. Hook gửi `search`, `page` và `pageSize` cùng bộ lọc. Tìm kiếm, đổi bộ lọc hoặc đổi cỡ trang đưa về trang 1. Nút xóa bộ lọc giữ cỡ trang. Khi số bản ghi giảm, dùng `lastPage(totalCount, pageSize)` để tải lại trang hợp lệ cuối cùng. Khi tự quản lý query, cập nhật các tham số trong cùng lần đổi trạng thái.

```tsx
const list = useCatalogList(listSports, { status: '' })

<ListToolbar label="Tìm môn học" placeholder="Tìm theo tên môn"
  searchText={list.searchText} onSearchText={list.setSearchText}
  onSubmit={list.submitSearch} onClear={list.clear}>
  <Select aria-label="Trạng thái môn học" value={list.query.status}
    onValueChange={(status) => list.setFilter({ status })}>
    <option value="">Tất cả trạng thái</option>
    <option value="ACTIVE">Đang sử dụng</option>
  </Select>
</ListToolbar>

<ManagementPagination page={list.query.page} pageSize={list.query.pageSize}
  totalCount={list.data?.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} />
```

Mặc định lấy 10 dòng cho danh sách mới. Cho chọn 10, 20 và 50 khi API hỗ trợ. Các API gói đang hoạt động và gói đã mua của dashboard cố định 5 dòng, nên dùng `pageSize` từ response. Các caller cũ bỏ qua `pageSize` vẫn dùng hằng tương thích `MANAGEMENT_PAGE_SIZE` bằng 5. Thanh phân trang luôn hiển thị số trang khi có dữ liệu, kể cả khi chỉ có một trang (các nút chuyển trang bị vô hiệu hóa). Giữ `totalCount` từ API và gửi bộ lọc lên server cho các tập phân trang. Trường tìm kiếm phía client chỉ áp dụng cho tập đã tải đủ.

### Danh sách tải toàn bộ

Dùng `PaginatedRows` cho lịch theo lớp, danh sách học viên của lớp, bảng báo cáo và dữ liệu trả về cùng lúc. Nếu có bộ lọc phía client, lọc toàn bộ tập trước khi đưa vào `rows` và truyền tiêu chí vào `resetKey`. Dữ liệu chỉnh sửa lưu theo ID ở thành phần sở hữu và giữ nguyên khi đổi trang. `fixedPageSize` giữ cỡ trang cũ khi chuyển các màn Lễ tân, Học viên và công khai sang kiểu bảng mới.

## Lịch tuần và lịch tháng

Mọi trang có lịch dùng `WeekCalendar` và `MonthCalendar`. Ô lịch chỉ hiện giờ, tên lớp và nhãn trạng thái bằng chữ, không chỉ dùng màu. Nền ô luôn trung tính. Mỗi buổi chỉ có một màu, là màu của trạng thái: thanh cạnh trái và nhãn trạng thái dùng cùng một màu, lấy từ `sessionColor`, giống nhau trên mọi lịch. Màu không phụ thuộc môn. Màu đỏ dành riêng cho buổi đã hủy và khóa phòng. Phòng, huấn luyện viên và ghi chú nằm trong hộp thoại chi tiết mở khi bấm ô, dùng `SessionDetailDialog` cùng các nút hành động theo vai trò. Khối chỉ đọc như lịch khóa phòng không có hộp thoại nên giữ dòng phòng và lý do. Thanh trên cùng của lịch gồm ô tìm kiếm, rồi `CalendarViewSwitch` bên trái và `CalendarNavigator` bên phải.

## Hộp thoại và bàn phím

| Trường hợp | Cỡ |
|---|---|
| Xác nhận ngắn, thông tin tạm | `compact`, tối đa 500px |
| Form một nhóm thông tin | `standard`, tối đa 640px |
| Form có lưới, bước xem trước, lịch hoặc nhiều nhóm trường | `wide`, tối đa 960px |
| Xem chi tiết bên cạnh danh sách | `ManagementDialog size="wide"` |
| Quy trình nhiều bước cần xem song song với lịch | Trang riêng |

Hộp thoại giữa màn hình dùng Base UI, giới hạn chiều cao theo `dvh`, cuộn phần nội dung và đặt focus vào tiêu đề khi mở. Kiểm tra vòng Tab, Escape, trả focus và khóa cuộn khi thay đổi hộp thoại. Hộp thoại quản lý dùng lớp 40, `Drawer` dùng lớp 50 và xác nhận phá hủy dùng lớp 50. Popup của `DatePicker` và `Select` dùng lớp 95. Sonner hiển thị thông báo trên các lớp này. Dùng portal của Base UI cho hộp thoại và popup mới.

## Ngày, giờ, tiền và trạng thái

- `DatePicker` hiển thị và nhận `dd/mm/yyyy`, trả chuỗi ngày `YYYY-MM-DD`. Dùng `value`, `onValueChange`, `min`, `max`, `required`, `disabled` và `readOnly` theo ngữ cảnh. `Alt+↓` mở lịch. Hôm nay dùng `todayIsoVn()` theo `Asia/Ho_Chi_Minh`.
- `TimeField` nhận `value` và `onValueChange`. Truyền `label` để dùng giao diện `TextField`, hoặc chỉ định `id` hay nhãn ARIA nếu ô đã có nhãn ngoài. Ô cho nhập, chọn đoạn và dán văn bản. Khi rời ô, `7` thành `07:00` và `7:5` hoặc `0705` thành `07:05`. Form tạo lớp và dời buổi giữ bộ chọn giờ nhanh trên cùng ô nhập. `24:00` và `12:60` là lỗi. Trên đường lưu hoặc xem trước, đọc bản nháp hiện tại qua `normalizeTimeInput` từ `@/utils/date` và dừng nếu trả `null`. Với form dùng `noValidate` hoặc nút lưu ngoài form, bước này bắt buộc. Giữ tùy chọn `required`, `disabled`, `readOnly` và `error` từ màn sử dụng.
- Dùng `formatDateVn`, `formatDateTimeVn`, `formatTimeVn`, `todayIsoVn` từ `@/utils/date`. Dữ liệu khóa phòng, nghỉ lễ và phiên học dùng định dạng ISO theo hợp đồng hiện có. Nhật ký gửi `YYYY-MM-DDTHH:mm` theo giờ địa phương Việt Nam để API diễn giải đúng phút. Tránh cắt chuỗi UTC để lấy giờ địa phương.
- Dùng `formatVnd` hoặc `formatSignedVnd` từ `@/utils/currency`. Dùng `resolveAssetUrl` từ `@/utils/assets` cho đường dẫn ảnh API. Dùng nhãn và tone từ `@/utils/enumLabels` để hiển thị trạng thái.
- Dùng nhãn hành động tiếng Việt ngắn, đúng ngữ cảnh. Giữ mã kỹ thuật, tên trường lưu trữ và đường dẫn API trong code.

## Bố cục và áp dụng cho Lễ tân, Học viên

`DashboardLayout` dùng sidebar từ 1024px và thanh trên cùng với menu thu gọn trên màn nhỏ. Trường và thao tác cho phép xuống dòng. Đặt form một cột trên điện thoại, nhóm trường liên quan thành hai cột khi đủ rộng. Bảng vẫn giữ nhãn cột và thao tác trong vùng cuộn riêng ở 390px. Lịch tuần dùng danh sách theo ngày khi khung hẹp.

1. Đổi tiêu đề, nút và trạng thái sang thành phần chung, giữ quyền, điều kiện hiển thị và handler của màn.
2. Đổi khung bảng và thanh lọc, rồi kiểm tra API trước khi thêm cỡ trang mới. Giữ phân trang độc lập cho từng bảng.
3. Thay ô ngày giờ và kiểm thử dữ liệu cũ, trường bắt buộc, giá trị sai và payload sau chuẩn hóa.
4. Kiểm tra 390, 768, 1280 và 1440px. Kiểm tra thao tác hàng, focus, Escape, popup trong hộp thoại và thông báo.
5. Chạy lint, build và E2E theo `frontend/AGENTS.md`. Với thay đổi Coach hoặc workspace buổi học, dùng `npm run test:all` trong `e2e/` trên stack do runner sở hữu.

### Danh sách dùng PaginatedRows

`PaginatedRows` dựng cùng khung tìm kiếm và sắp xếp cho danh sách tìm kiếm trên máy khách. Truyền `toolbarFrame` để vẽ khung dạng thẻ giống `ListToolbar`, `toolbarExtra` để thêm hàng bộ lọc riêng (bọc từng bộ lọc trong `ToolbarField`), `extraFiltered` để báo bộ lọc riêng đang bật, và `onClear` để đặt lại các bộ lọc riêng khi người dùng bấm Xóa bộ lọc. Nút này luôn đặt lại ô tìm kiếm và cách sắp xếp.
