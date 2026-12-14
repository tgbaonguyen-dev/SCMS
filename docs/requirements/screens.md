# Danh sách màn hình – SCMS (theo SRS v0.7)

✔ = đã có. Modal = hộp thoại mở trên màn hình khác, không phải trang riêng.

## 1. Công khai (Khách và Học viên)

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| P01 | Landing | Giới thiệu, môn nổi bật, gói, giờ mở cửa | UC19 |
| P02 | Danh sách lớp ✔ | Lọc theo môn, khóa, cấp độ, ngày; thẻ lớp có giá, lịch, chỗ còn, nhãn "Sắp đầy"/"Đã đầy" | UC19 |
| P03 | Chi tiết lớp ✔ | Mục tiêu, đề cương, lịch các buổi, Huấn luyện viên, phòng, giá, chỗ còn, kiểm tra điều kiện trước khi đăng ký (`booking-check`); nút "Đăng ký" | UC19, UC27 |
| P04 | Bảng giá gói thành viên | Các gói đang bán, giá, thời hạn; nút "Mua gói" | UC19, UC15 |
| P05 | Hồ sơ Huấn luyện viên | Ảnh, giới thiệu, kinh nghiệm, chứng chỉ, điểm đánh giá, lớp đang mở | UC19 |

## 2. Tài khoản

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| A01 | Đăng nhập ✔ | Email, mật khẩu; liên kết Đăng ký, Quên mật khẩu, Kích hoạt | UC03 |
| A02 | Đăng ký ✔ | 3 bước: thông tin → OTP (Email) → đặt mật khẩu | UC01 |
| A03 | Kích hoạt tài khoản ✔ | Email → OTP → đặt mật khẩu | UC02 |
| A04 | Quên mật khẩu ✔ | Email → OTP → mật khẩu mới | UC05 |
| A05 | Đổi mật khẩu ✔ | Mật khẩu cũ, mới; bắt buộc ở lần đăng nhập đầu của nhân sự | UC06 |
| – | Đăng xuất ✔ | Nút trên thanh menu, không phải màn hình | UC04 |

## 3. Học viên

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| M01 | Trang chủ Học viên ✔ | Buổi học sắp tới, gói hiện tại và ngày hết hạn, đơn chờ thanh toán, việc cần làm (đánh giá lớp, chọn phương án lớp bị hủy) | – |
| M02 | Hồ sơ của tôi | Thông tin cá nhân, mục tiêu, ghi chú chấn thương, khai báo sức khỏe (9 câu Có/Không theo PAR-Q+, không bắt buộc), người liên hệ khẩn cấp, ô đồng ý AI | UC07 |
| M13 | Chỉ số cơ thể | Lần đo gần nhất, BMI, tỷ lệ eo/hông, biểu đồ theo thời gian (chọn chỉ số), lịch sử các lần đo, thêm lần đo (4 nhóm chỉ số, đều không bắt buộc) | UC50 |
| M03 | Đổi Email đăng nhập (modal) | Mật khẩu, Email mới, OTP | UC08 |
| M04 | Gói của tôi ✔ | Gói hiện tại, gói nối tiếp, lịch sử gói; nút "Mua thêm" | UC15 |
| M05 | Xác nhận mua gói ✔ | Gói, ngày bắt đầu, ngày hết hạn, giá; chọn thanh toán | UC15 |
| M06 | Thanh toán QR ✔ | Mã QR, số tiền, nội dung chuyển khoản, đồng hồ 15 phút, tự chuyển "Thành công" | UC35 |
| M07 | Lịch học của tôi ✔ | Lịch tuần/tháng các buổi; tab đơn chờ thanh toán; nút "Hủy đăng ký" (trước 24h chuyển Chờ hoàn tiền theo `BR-5`) | UC29, UC28 |
| M08 | Lớp của tôi (chi tiết) | Tab: điểm danh, kế hoạch tập, kết quả từng buổi, nhận xét, tin và bài tập của Huấn luyện viên | UC47 |
| M09 | Đánh giá lớp (modal) | Sao cho lớp, sao cho Huấn luyện viên, nhận xét | UC48 |
| M10 | Chọn phương án lớp bị hủy ✔ | Hoàn tiền hoặc chọn lớp khác, hiển thị chênh lệch | UC33 |
| M11 | Biên nhận của tôi ✔ | Danh sách, xem chi tiết, tải PDF | UC38 |
| M14 | Lịch sử và chi tiết giao dịch ✔ | Giao dịch VietQR, tiền mặt và mã QR chờ, hủy, hết hạn của học viên đang đăng nhập | UC35, UC36 |
| M12 | Phiếu hỗ trợ của tôi ✔ | Danh sách, tạo phiếu, chi tiết và phản hồi | UC17 |

> **Hiện trạng triển khai M02, M03 (`SCMS-24`, PR `#63`, 04/12/2026).** Bảng trên vẫn là yêu cầu, không thay đổi.
> - **M02:** hồ sơ, người liên hệ khẩn cấp, đồng ý AI và khai báo PAR-Q+ (Có / Không / Bỏ trống; câu 8 chỉ hiện với Nữ) đã nối API thật. Backend đã có `POST /api/uploads/images` (PR `#75`), chờ FE tích hợp ở `SCMS-72`.
> - **M03:** đã có giao diện; **chưa đổi được Email** vì backend chưa có hai endpoint tự đổi Email (`SCMS-20`).
> - Chi tiết và tiêu chí còn lại: `docs/HANDOFF.md` mục 3b.

> **Hiện trạng triển khai P04, M04, M05, M12 (`SCMS-32`, PR `#72`, 05/12/2026).** Bảng trên vẫn là yêu cầu, không thay đổi.
> - **P04, M04:** đọc API thật, có trạng thái tải/lỗi/rỗng.
> - **M05:** xem trước ngày và giá bằng API thật; **chưa mua được gói bằng API thật** vì chưa có QR thanh toán (`SCMS-49`).
> - **M12:** danh sách, tạo phiếu, chi tiết và phản hồi dùng API thật theo giới hạn `UC17`; phiếu đã xong chỉ đọc; không tự cập nhật theo thời gian thực.
> - Chi tiết và phần còn lại: `docs/HANDOFF.md` mục 3c.

## 4. Lễ tân

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| R01 | Quầy: tra cứu thành viên | Ô tìm Email/SĐT/mã/tên; thẻ kết quả có trạng thái gói; nút "Ghi nhận lượt vào". **Chờ API tìm thành viên.** | UC10 |
| R02 | Hồ sơ thành viên (không hiện thông tin sức khỏe) | Thông tin, gói, lớp, đơn, lượt vào; nút Bán gói, Đăng ký lớp, Đổi Email, Cộng bù ngày, Khóa. **Chờ API hồ sơ, sửa, khóa/mở khóa và đổi Email tại quầy.** | UC10, UC08, UC11, UC16 |
| R03 | Thêm thành viên | Tạo tài khoản Chưa kích hoạt, gửi email hướng dẫn kích hoạt qua UC02, chọn bán gói hoặc đăng ký lớp ngay tại quầy | UC09 |
| R04 | Bán gói | Chọn học viên và gói, chọn VietQR hoặc tiền mặt. Hiển thị mã ngay tại quầy khi khách chọn VietQR. | UC15 |
| R05 | Đăng ký lớp hộ | Chọn lớp, kiểm tra trùng giờ/môn, chọn QR hoặc tiền mặt | UC27 |
| R06 | Thu tiền mặt (modal) | Số phải thu, tiền khách đưa, tiền thối | UC36 |
| R07 | Đơn và biên nhận | Danh sách đơn theo ngày, trạng thái; mở chi tiết và QR qua mã đơn. Nhân viên có quyền tương ứng được tiếp nhận đơn khi giao ca. In, xuất, hủy/điều chỉnh biên nhận | UC38 |
| R08 | Cần xử lý | Đơn cần xử lý, giao dịch trả trùng, đăng ký chờ hoàn tiền; chấp nhận, chuyển lớp, ghi nhận hoàn và lịch sử hoàn tiền (`GET /api/refunds`) | UC37 |
| R09 | Điểm danh hộ | Chọn buổi, danh sách học viên, trạng thái | UC42 |
| R10 | Phiếu hỗ trợ | Chỉ đọc. Hàng đợi có phân trang, lọc theo loại/trạng thái, làm mới danh sách và chi tiết đang chọn, xem lịch sử phản hồi. Xử lý phiếu và tạo hộ còn ngoài phạm vi triển khai hiện tại. | UC17 |
| R11 | Chốt quỹ trong ngày | Tiền mặt mình thu hôm nay | UC39 |

## 5. Huấn luyện viên

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| C01 | Lịch dạy | Lịch tuần/tháng của chính Huấn luyện viên, gồm buổi dạy thay (không xem lịch lớp HLV khác theo `D04`) | UC34 |
| C02 | Lớp của tôi (danh sách và chi tiết) | Danh sách học viên (mục tiêu, chấn thương, biểu tượng cảnh báo nếu có khai báo sức khỏe), các buổi, kế hoạch, tin đã gửi, điểm đánh giá TB | UC34 |
| C03 | Buổi học: điểm danh và kết quả | Danh sách học viên, Có mặt/Đi trễ/Vắng; mức hoàn thành, ghi chú, chỉ số | UC42, UC43 |
| C04 | Kế hoạch tập | Soạn kế hoạch cả lớp hoặc cá nhân, lịch sử phiên bản; tab Tất cả/Cả lớp/Cá nhân kèm số đếm, lọc học viên; xóa mềm (chỉ Coach, lớp chưa kết thúc/hủy; Manager chỉ đọc). Hiển thị bài tập có cấu trúc chờ `TrainingPlanContent` dùng chung với M08 | UC44 |
| C05 | Gợi ý bài tập AI | Chọn phạm vi, bộ lọc 3 chiều ẩn danh (cấp độ, độ tuổi, ca tập), trọng tâm, số bài (3–10), yêu cầu thêm, giải thích đối tượng phù hợp (`i`), duyệt từng bài, đưa vào kế hoạch; lịch sử gợi ý | UC49 |
| C06 | Hồ sơ học viên (trong lớp) | Cảnh báo khai báo sức khỏe; tab Chỉ số cơ thể (biểu đồ, thêm lần đo — Quản lý chỉ đọc theo `D05`); kết quả, điểm danh, nhận xét tiến độ; viết nhận xét | UC45, UC50 |
| C07 | Gửi thông báo, bài tập (modal) | Người nhận, tiêu đề, nội dung, bài tập về nhà, hạn (chỉ gửi thông báo trong ứng dụng theo `D16`) | UC46 |
| C08 | Hồ sơ Huấn luyện viên của tôi ✔ | `/coach/profile` (đã merge `#62`). Xem hồ sơ qua API thật, sửa giới thiệu, kinh nghiệm, chuyên môn và chứng chỉ khi có quyền `coach_profile.edit_own`. Hiển thị ảnh hiện có; BE đã có `POST /api/uploads/images` (`#75`, FE nối ở `SCMS-72`), điểm đánh giá TB lấy từ `GET /api/coaches/me/reviews/summary`, chỉ hiện từ 3 lượt (SRS `UC18`/`UC48`) | UC18 |
| C09 | Báo hỏng thiết bị (modal) | Modal tái sử dụng gửi phiếu FACILITY, bắt buộc phòng và thiết bị thuộc phòng. Đã chốt tiêu đề nhập tay (1–150 ký tự), nội dung 1–2.000 ký tự và điểm mở ở sidebar Cổng HLV theo quyền `ticket.facility` (đã gắn ở SCMS-78). Màn "Phiếu báo hỏng của tôi" chờ thiết kế Figma được duyệt. | UC17 |

## 6. Quản lý

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| G01 | Tổng quan (dashboard) | Thẻ số liệu: thành viên mới, doanh thu, lấp đầy, việc cần xử lý, cảnh báo thiếu sĩ số | UC39 |
| G02 | Thành viên ✔ | Danh sách, lọc, hồ sơ, sửa, khóa/mở khóa; xem khai báo sức khỏe và chỉ số cơ thể (chỉ xem) | UC11, UC50 |
| G03 | Nhân sự ✔ | Danh sách, thêm, khóa, đặt lại mật khẩu | UC12 |
| G04 | Phân quyền ✔ | Bảng quyền theo nhóm, cột Huấn luyện viên và Lễ tân, khôi phục mặc định | UC13 |
| G05 | Gói thành viên | Đã nối danh mục thật, tìm, phân trang, thêm, sửa, ngừng/mở bán và xóa mềm gói chưa có bản ghi thành viên. Giá là số nguyên VND dương. | UC14 |
| G06 | Môn học ✔ | Danh mục môn | UC20 |
| G07 | Phòng ✔ | Danh sách phòng, chi tiết (ảnh, môn phù hợp, thiết bị, lịch chặn chỉ xem; BE 2 bước cho `G13` đã xong ở `#75`, FE `G13` thuộc `SCMS-40`, upload ảnh thật thuộc `SCMS-72`) | UC21, UC25 |
| G08 | Danh mục thiết bị ✔ | Thêm, sửa thiết bị | UC21 |
| G09 | Khóa học ✔ | Danh sách, chi tiết (đề cương, mục tiêu, số buổi, giá gợi ý); BE đã bổ sung `POST /api/courses/{id}/reopen` (`#75`), chờ FE gắn nút "Mở lại" ở `SCMS-72` | UC22 |
| G10 | Tạo lớp | Form và bản xem trước lịch, báo xung đột | UC23 |
| G11 | Lớp (danh sách và chi tiết) | Trạng thái, học viên, buổi; mở đăng ký, tăng sĩ số, đổi Huấn luyện viên, hủy lớp, xem đào tạo (chỉ xem kế hoạch/nhận xét/tin theo `FR-4.11`) | UC24, UC31, UC32 |
| G12 | Lịch trung tâm | Lịch theo phòng hoặc Huấn luyện viên; đổi giờ, đổi phòng, hủy buổi, dạy thay | UC30, UC31 |
| G13 | Chặn phòng | Danh sách, tạo/sửa/hủy chặn, hàng đợi buổi cần xử lý (BE 2 bước `UC25` đã xong ở `#75`, sẵn sàng cho FE `SCMS-40`) | UC25 |
| G14 | Ngày nghỉ lễ | Danh sách, thêm/sửa/xóa, xử lý buổi bị ảnh hưởng gồm dời xuống cuối khóa (BE 2 bước `UC26` đã xong ở `#75`, sẵn sàng cho FE `SCMS-40`) | UC26 |
| G15 | Báo cáo | 4 tab: Thành viên, Lớp, Doanh thu (gồm phân tách theo gói + gia hạn và theo môn), Điểm danh; lọc ngày; xuất Excel/PDF | UC39 |
| G19 | Lịch sử và chi tiết giao dịch ✔ | Lọc giao dịch theo học viên, ngày, phương thức và trạng thái mã QR của toàn trung tâm | UC35, UC36 |
| G16 | Nhật ký thao tác | Lọc theo thời gian, người, loại (gồm AI), đối tượng | UC40 |
| G17 | Cấu hình hệ thống | 23 cấu hình theo nhóm (gồm `ai.enabled`, `ai.daily_limit_global`, `policy.member_cancel_refund_hours`) và giờ mở cửa | UC41 |
| G18 | Đánh giá lớp và Huấn luyện viên | Danh sách đánh giá chi tiết | UC48 |

G02–G04 đã có giao diện Quản lý. Tích hợp danh sách và hồ sơ thành viên, nhân sự chờ SCMS-21. G04 đọc ma trận quyền từ API, cho xem trước và xác nhận lưu hoặc khôi phục mặc định theo vai trò. SCMS-26 là CRUD danh mục gói thành viên.

Quản lý cũng dùng được các màn hình của Lễ tân (R01–R11) và màn hình phiếu hỗ trợ.

## 7. Dùng chung

| Mã | Màn hình | Nội dung chính |
|---|---|---|
| X01 | Trung tâm thông báo (đã merge `#53`) | Danh sách thông báo, đánh dấu đã đọc (`GET /api/notifications/me`) |
| X02 | Trang lỗi (đã merge `#57`) | `/403` không có quyền, `/404` hoặc URL không khớp, `/500` và lỗi dựng trang không thể phục hồi. Có đường về trang chính hoặc hỗ trợ. |
