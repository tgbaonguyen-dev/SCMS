# Sai lệch Backend phát hiện khi làm SCMS-48 (lớp học và lịch)

Ngày kiểm: 09/12/2026. Backend tại `origin/dev` `42e46e3` (SCMS-48 không sửa Backend). Mọi mục ở phần 1 và 2 đã tái hiện bằng API trên PostgreSQL 17 dùng một lần (schema v1.4 + seed dev).

## 1. Khác với đặc tả

| # | Sai lệch | Mức đề xuất |
|---|---|---|
| 1 | Tạo lớp không kiểm tra lại xung đột | Cao |
| 2 | Tạo lớp nhận ngày đã qua và thời lượng ngoài 30–240 phút | Cao |
| 3 | Không sửa được lịch, phòng, Huấn luyện viên của lớp Nháp | Cao |
| 4 | Sửa được tên lớp đã mở, tên và sĩ số lớp đang diễn ra | Trung bình |
| 5 | Trả buổi dạy thay về Huấn luyện viên phụ trách vẫn bị coi là dạy thay | Trung bình |
| 6 | Hai học viên đăng ký cùng lúc, một người bị từ chối dù còn chỗ | Trung bình |
| 7 | Xem trước lịch thiếu kiểm tra và thông tin theo `UC23` | Trung bình |
| 8 | Thông báo xung đột chứa mã enum | Thấp |

### 1. `POST /api/classes` không kiểm tra lại xung đột

- **Đặc tả:** `UC23` bước 6 yêu cầu kiểm lại xung đột trong cùng giao dịch lưu; hậu điều kiện là lớp không có xung đột.
- **Thực tế:** tạo lớp trùng cả phòng và Huấn luyện viên với một lớp đang mở vẫn trả `201`.
- **Vị trí:** `ClassService.CreateAsync` không gọi `DetectConflicts`.
- **Ảnh hưởng:** sinh ra lớp Nháp không mở được. Chưa gây trùng lịch thật vì `OpenAsync` kiểm lại.
- **Giao diện hiện làm:** gọi xem trước lại ngay trước khi tạo (vẫn còn khoảng hở giữa hai request).

### 2. Không kiểm ngày khai giảng và thời lượng buổi

- **Đặc tả:** `UC23`: ngày bắt đầu từ ngày mai; thời lượng 30–240 phút.
- **Thực tế:** đều trả `201` với ngày bắt đầu `01/12/2026` (đã qua), buổi 10 phút và buổi 300 phút.
- **Vị trí:** `CreateClassRequestValidator`, `PreviewScheduleRequestValidator` chỉ kiểm giờ kết thúc sau giờ bắt đầu. (Dời buổi thì đã kiểm 30–240 phút.)
- **Giao diện hiện làm:** chặn ở form.

### 3. `PUT /api/classes/{id}` chỉ nhận tên, học phí, sĩ số

- **Đặc tả:** `UC24`: lớp Nháp sửa được mọi thông tin rồi sinh lại lịch.
- **Thực tế:** gửi `coachId`, `roomId`, `startTime` cho lớp Nháp trả `200` nhưng không đổi gì, không báo lỗi.
- **Vị trí:** `UpdateClassRequest`.
- **Giao diện hiện làm:** chỉ cho sửa ba trường; muốn đổi lịch phải xóa lớp Nháp rồi tạo lại.

### 4. `PUT` không khóa theo trạng thái lớp

- **Đặc tả:** `UC24`: lớp Mở đăng ký chỉ được tăng sĩ số; lớp Đang diễn ra không được sửa.
- **Thực tế:** đổi tên lớp Mở đăng ký trả `200`; đổi tên và tăng sĩ số lớp Đang diễn ra trả `200`.
- **Vị trí:** `ClassService.UpdateAsync` chỉ chặn lớp Kết thúc và Đã hủy.
- **Giao diện hiện làm:** không hiện các thao tác này.

### 5. Trả về Huấn luyện viên phụ trách

- **Đặc tả:** `UC31` có thao tác "Trả về Huấn luyện viên phụ trách"; người dạy thay phải khác Huấn luyện viên phụ trách.
- **Thực tế:** `POST /api/sessions/{id}/substitute-coach` nhận cả Huấn luyện viên phụ trách (`200`) và đặt `is_substitute = true`, kể cả trên buổi chưa từng dạy thay. Không có cách đưa cờ về `false`.
- **Vị trí:** `SessionService.SubstituteCoachAsync`.
- **Ảnh hưởng:** `ChangeCoachAsync` bỏ qua buổi có `IsSubstitute`, nên khi đổi Huấn luyện viên cả lớp, buổi đó vẫn giữ người cũ.
- **Giao diện hiện làm:** không có nút trả về.

### 6. Đăng ký đồng thời bị từ chối dù còn chỗ

- **Thực tế:** lớp 12 chỗ còn trống, hai học viên khác nhau đăng ký cùng lúc: một `201`, một `409 CONCURRENCY_CONFLICT`.
- **Vị trí:** `EnrollmentService.EnrollAsync` cập nhật `Class.UpdatedAt` để dùng `xmin` chống bán vượt chỗ, còn khóa advisory chỉ theo học viên.
- **Đề xuất:** khóa theo lớp, hoặc tự thử lại khi còn chỗ.
- **Giao diện hiện làm:** hiện thông báo lỗi để Lễ tân thử lại.

### 7. `POST /api/classes/preview-schedule`

- Không kiểm môn của phòng (`BR-15`): phòng khác môn vẫn trả 0 xung đột. Không nhận sĩ số nên không kiểm sức chứa (`BR-14`). `POST /api/classes` có kiểm cả hai.
- Không đánh dấu ngày lễ đã bỏ qua (`UC23` luồng phụ): response chỉ có `endDate`, `sessions`, `conflicts`.
- Không cho đổi giờ hoặc phòng của riêng một buổi (`UC23` luồng phụ).
- **Giao diện hiện làm:** lọc phòng bằng `eligible-rooms`; không hiển thị ngày lễ; không cho sửa từng buổi.

### 8. Mã enum trong thông báo

- `detail` của xung đột `ROOM_CLOSURE` là `Trùng lịch chặn phòng (MAINTENANCE).`; thông báo lỗi khi mở lớp ghép lại chuỗi này.
- **Vị trí:** `ClassService.DetectConflicts`.
- **Giao diện hiện làm:** tự thay mã bằng nhãn tiếng Việt.

## 2. Tài liệu mâu thuẫn, cần chốt

**Buổi của lớp Nháp có giữ phòng và Huấn luyện viên không?**

- `UC23` ghi lớp Nháp có các buổi "Đã lên lịch" và không xung đột; vòng đời buổi học trong `02f` không có trạng thái Nháp.
- Schema v1.4 ghi buổi Nháp (`DRAFT`) chưa khóa phòng và Huấn luyện viên; Backend làm theo schema.
- Hệ quả đã tái hiện: tạo được hai lớp Nháp giống hệt nhau; xung đột chỉ lộ khi mở lớp thứ hai.

Nên chốt một cách rồi sửa tài liệu còn lại. Nếu giữ theo schema, mục 1 vẫn nên kiểm xung đột với các buổi đã lên lịch.

## 3. Hành vi cần biết và đề nghị thêm

Không phải sai đặc tả.

- `startDate` của lớp được lưu bằng ngày của buổi đầu, không phải ngày đã gửi (gửi Thứ 4 `03/03/2027`, học Thứ 6, lưu `05/03/2027`).
- `PUT` lớp và các thao tác buổi học không nhận phiên bản/ETag. Giao diện đọc lại trước khi ghi, không chống được ghi đè đồng thời.
- `POST /api/classes` không có khóa idempotency. Sau lỗi mạng, giao diện tìm lớp trùng thông tin trước khi gửi lại; đây không phải bảo đảm.
- Chưa có API kiểm tra trước khi dời buổi, đổi Huấn luyện viên hoặc đăng ký lớp, nên người dùng chỉ biết xung đột sau khi gửi.
