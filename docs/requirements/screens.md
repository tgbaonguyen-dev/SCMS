# Danh sách màn hình – SCMS (theo SRS v0.8)

✔ = đã có. Modal = hộp thoại mở trên màn hình khác, không phải trang riêng.

Các trường chọn ngày cho phép gõ ngày theo dạng `dd/mm/yyyy` hoặc mở lịch bằng biểu tượng lịch. Khi nhập 8 chữ số, hệ thống tự thêm dấu gạch chéo. Trường ngày giờ trong Nhật ký dùng bộ chọn của trình duyệt.

Mỗi bảng dữ liệu trên giao diện hiển thị tối đa 5 dòng mỗi trang, không tính hàng tiêu đề. Bảng có dữ liệu hiển thị thanh phân trang riêng, kể cả khi chỉ có một trang. Quy tắc này áp dụng cả với bảng trình bày bằng lưới. Bản in và tệp xuất vẫn giữ đầy đủ dữ liệu.

## 1. Công khai (Khách và Học viên)

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| P01 | Landing | Giới thiệu, môn nổi bật, gói, giờ mở cửa | UC19 |
| P02 | Danh sách lớp ✔ | Lọc theo môn, khóa, cấp độ, ngày; thẻ lớp có giá, lịch, chỗ còn, nhãn "Sắp đầy"/"Đã đầy" | UC19 |
| P03 | Chi tiết lớp ✔ | Mục tiêu, đề cương, lịch các buổi, Huấn luyện viên, phòng, giá, chỗ còn, kiểm tra điều kiện trước khi đăng ký (`booking-check`); nút "Đăng ký". Hiển thị hạn hủy để được hoàn tiền cho lớp có phí trước khi ghi danh. | UC19, UC27 |
| P04 | Bảng giá gói thành viên | Các gói đang bán, giá, thời hạn; nút "Mua gói" | UC19, UC15 |
| P05 | Hồ sơ Huấn luyện viên | Ảnh, giới thiệu, kinh nghiệm, chứng chỉ, điểm đánh giá, lớp đang mở | UC19 |

## 2. Tài khoản

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| A01 | Đăng nhập ✔ | Email, mật khẩu; liên kết Đăng ký, Quên mật khẩu, Kích hoạt | UC03 |
| A02 | Đăng ký ✔ | 4 bước: thông tin → OTP (Email) → khai báo PAR-Q+ (có thể bỏ qua) → đặt mật khẩu | UC01 |
| A03 | Kích hoạt tài khoản ✔ | Email → OTP → đặt mật khẩu | UC02 |
| A04 | Quên mật khẩu ✔ | Email → OTP → mật khẩu mới | UC05 |
| A05 | Đổi mật khẩu ✔ | Mật khẩu cũ, mới; bắt buộc ở lần đăng nhập đầu của nhân sự | UC06 |
| – | Đăng xuất ✔ | Nút trên thanh menu, không phải màn hình | UC04 |

## 3. Học viên

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| M01 | Trang chủ Học viên ✔ | Gói thành viên và ngày hết hạn, buổi học sắp tới, lịch học tuần này | – |
| M02 | Hồ sơ của tôi | Thông tin cá nhân, mục tiêu, ghi chú chấn thương, khai báo sức khỏe (9 câu Có/Không theo PAR-Q+, không bắt buộc), người liên hệ khẩn cấp, ô đồng ý AI | UC07 |
| M13 | Chỉ số cơ thể | 5 thẻ của lần đo gần nhất (cân nặng, chiều cao, BMI, % mỡ cơ thể, tỷ lệ eo/hông), biểu đồ theo thời gian (chọn chỉ số), lịch sử các lần đo, thêm lần đo (4 nhóm chỉ số, đều không bắt buộc) | UC50 |
| M03 | Đổi Email đăng nhập (modal) | Mật khẩu, Email mới, OTP | UC08 |
| M04 | Gói của tôi ✔ | Gói hiện tại, gói nối tiếp, lịch sử gói phân trang 5 dòng; nút "Mua thêm" | UC15 |
| M05 | Xác nhận mua gói ✔ | Gói, ngày bắt đầu, ngày hết hạn, giá; chọn thanh toán | UC15 |
| M06 | Thanh toán QR ✔ | Mã QR, số tiền, nội dung chuyển khoản, đồng hồ 15 phút, tự chuyển "Thành công" | UC35 |
| M07 | Lịch học của tôi ✔ | Lịch tuần/tháng và danh sách buổi học; tab đơn chờ thanh toán; nút "Hủy đăng ký lớp" trong chi tiết buổi học (hiện mốc hoàn theo buổi đầu chưa hủy và cấu hình tại `BR-5`) | UC29, UC28 |
| M08 | Lớp của tôi (chi tiết) | Tab: điểm danh, kế hoạch tập, kết quả từng buổi, nhận xét, tin và bài tập của Huấn luyện viên | UC47 |
| M09 | Đánh giá lớp (modal) | Sao cho lớp, sao cho Huấn luyện viên, nhận xét | UC48 |
| M10 | Chọn phương án lớp bị hủy ✔ | Hoàn tiền hoặc chọn lớp khác, hiển thị chênh lệch | UC33 |
| M11 | Biên nhận của tôi ✔ | Danh sách, xem chi tiết, tải PDF | UC38 |
| M14 | Lịch sử và chi tiết giao dịch ✔ | Giao dịch VietQR, tiền mặt và mã QR chờ, hủy, hết hạn của học viên đang đăng nhập. Thời điểm tạo QR chỉ hiện trong chi tiết khi có dữ liệu | UC35, UC36 |
| M12 | Phiếu hỗ trợ của tôi ✔ | Danh sách, tạo phiếu, chi tiết và phản hồi. Chọn tối đa 3 ảnh khi tạo, xem ảnh trong chi tiết. | UC17 |

> **Hiện trạng triển khai M02, M03 (`SCMS-24`, PR `#63`, 04/12/2026).** Bảng trên vẫn là yêu cầu, không thay đổi.
> - **M02:** hồ sơ, người liên hệ khẩn cấp, đồng ý AI và khai báo PAR-Q+ (Có / Không / Bỏ trống; câu 8 chỉ hiện với Nữ) đã nối API thật. Backend đã có `POST /api/uploads/images` (PR `#75`), chờ FE tích hợp ở `SCMS-72`.
> - **M03:** đã có giao diện; **chưa đổi được Email** vì backend chưa có hai endpoint tự đổi Email (`SCMS-20`).
> - Chi tiết và tiêu chí còn lại: `docs/HANDOFF.md` mục 3b.

> **Hiện trạng triển khai P04, M04, M05, M12 (`SCMS-32`, PR `#72`, 05/12/2026).** Bảng trên vẫn là yêu cầu, không thay đổi.
> - **P04, M04:** đọc API thật, có trạng thái tải/lỗi/rỗng.
> - **M05:** xem trước ngày và giá bằng API thật; **chưa mua được gói bằng API thật** vì chưa có QR thanh toán (`SCMS-49`).
> - **M12:** danh sách, tạo phiếu, chi tiết và phản hồi dùng API thật theo giới hạn `UC17`; tự cập nhật danh sách và phiếu đang mở khi có phản hồi hoặc đổi trạng thái. Phiếu đã xong chỉ đọc.
> - Chi tiết và phần còn lại: `docs/HANDOFF.md` mục 3c.

## 4. Lễ tân

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| R01 | Quầy: tra cứu thành viên ✔ | Ô tìm Email/SĐT/mã/tên (`GET /api/desk/members`); thẻ kết quả có trạng thái gói; ẩn nút "Ghi nhận lượt vào" khi tài khoản bị khóa, vô hiệu hóa và nêu lý do khi thiếu cả gói còn hiệu lực lẫn đăng ký thành công lớp sắp khai giảng hoặc đang học | UC10 |
| R02 | Hồ sơ thành viên ✔ (không hiện thông tin sức khỏe) | Thông tin, gói, lớp, đơn, lượt vào (`GET /api/desk/members/{id}`); nút Bán gói, Đăng ký lớp, Đổi Email, Cộng bù ngày, Khóa/mở khóa | UC10, UC08, UC11, UC16 |
| R03 | Đăng ký học viên mới | Mở từ menu Vận hành hoặc nút đăng ký ở Quầy lễ tân. Tạo tài khoản Chưa kích hoạt, gửi email hướng dẫn kích hoạt qua UC02, chọn bán gói hoặc đăng ký lớp ngay tại quầy | UC09 |
| R04 | Bán gói | Chọn học viên và gói, chọn VietQR hoặc tiền mặt. Hiển thị mã ngay tại quầy khi khách chọn VietQR. | UC15 |
| R05 | Đăng ký lớp hộ | Chọn lớp, kiểm tra trùng ghi danh và lịch, chọn QR hoặc tiền mặt. Lễ tân chỉ xem các lớp đã đăng ký, không được hủy hộ | UC27 |
| R06 | Thu tiền mặt (modal) | Số phải thu, tiền khách đưa, tiền thối | UC36 |
| R07 | Đơn và biên nhận | Tìm đơn và biên nhận theo mã hoặc học viên. Lọc đơn theo ngày tạo và trạng thái, biên nhận theo khoảng ngày. Mở chi tiết và QR qua mã đơn. Lễ tân không được hủy hộ đơn mua gói đang chờ thanh toán. Nhân viên có quyền tương ứng được tiếp nhận đơn khi giao ca. In, xuất, hủy/điều chỉnh biên nhận | UC15, UC38 |
| R08 | Đối soát | Tra cứu theo mã đơn hoặc thông tin học viên. Khi không có mã đơn, hiển thị mã đăng ký lớp. Đơn chờ đối soát, giao dịch trả trùng, đăng ký chờ hoàn tiền; chỉ ghi nhận hoàn và xem lịch sử hoàn tiền (`GET /api/refunds`). Kiểm tra ngày nhận tiền và mã tham chiếu duy nhất trong ngày. | UC37 |
| R10 | Phiếu hỗ trợ | Lễ tân có quyền xử lý và Quản lý xem hàng đợi, lọc theo loại/trạng thái, xem ảnh, trả lời và đổi trạng thái. Hàng đợi và phiếu đang mở tự cập nhật khi có thay đổi. | UC17 |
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
| C07 | Gửi thông báo, bài tập (modal) | Cả lớp hoặc một học viên, tiêu đề, nội dung, bài tập về nhà, hạn hoàn thành (chỉ gửi thông báo trong ứng dụng theo `D16`) | UC46 |
| C09 | Báo hỏng thiết bị (modal) | Modal tái sử dụng gửi phiếu FACILITY, bắt buộc phòng và thiết bị thuộc phòng. Đã chốt tiêu đề nhập tay (1–150 ký tự), nội dung 1–2.000 ký tự và điểm mở ở sidebar Cổng HLV theo quyền `ticket.facility` (đã gắn ở SCMS-78). Màn "Phiếu đã gửi" tự cập nhật trạng thái và phản hồi cho HLV. Có thể kèm tối đa 3 ảnh khi tạo. | UC17 |

## 6. Quản lý

| Mã | Màn hình | Nội dung chính | Use case |
|---|---|---|---|
| G01 | Tổng quan (dashboard) | Doanh thu thuần theo kỳ 7/14/30 ngày và hôm nay, gói đang hoạt động (mở danh sách) và gói mua trong tháng (chọn số màu cam để mở danh sách), sĩ số các lớp, điểm danh 30 ngày. Mục Sĩ số từng lớp hiển thị các lớp mở đăng ký và đang diễn ra, độc lập với khoảng ngày báo cáo. Nút Xem tất cả và thẻ sĩ số mở cùng danh sách. Thẻ doanh thu và điểm danh mở báo cáo G15 theo kỳ tương ứng. Biểu đồ và sĩ số từng lớp nằm dưới các thẻ | UC39 |
| G02 | Thành viên ✔ | Danh sách có cột gói thành viên và ngày hết hạn riêng, lọc, sửa, khóa/mở khóa. Xem khai báo sức khỏe và chỉ số cơ thể trong hồ sơ (chỉ đọc) | UC11, UC50 |
| G03 | Nhân sự ✔ | Danh sách, thêm, sửa, gán môn giảng dạy cho HLV, xem và sửa hồ sơ HLV, khóa và đặt lại mật khẩu | UC12, UC18 |
| G04 | Phân quyền ✔ | Bảng quyền theo nhóm, cột Huấn luyện viên và Lễ tân, khôi phục mặc định | UC13 |
| G05 | Gói thành viên | Đã nối danh mục thật, tìm, phân trang, thêm, sửa, ngừng/mở bán và xóa mềm gói chưa có bản ghi thành viên. Giá là số nguyên VND dương. | UC14 |
| G06 | Môn học ✔ | Danh mục môn | UC20 |
| G07 | Phòng ✔ | Tạo và sửa phòng, chọn loại phòng từ danh mục, quản lý loại phòng riêng, tải ảnh, chọn môn, tìm thiết bị theo tên và nhóm, xem lịch khóa | UC21, UC25 |
| G08 | Danh mục thiết bị ✔ | Nhập tên thiết bị, chọn đơn vị tính từ danh mục, quản lý đơn vị tính riêng, quản lý thiết bị theo nhóm, số lượng lắp đặt và còn sử dụng được theo phòng | UC21 |
| G09 | Khóa học ✔ | Danh sách, chi tiết mục tiêu và đề cương, thêm, sửa, ngừng và mở lại khóa | UC22 |
| G10 | Tạo lớp | Form và bản xem trước lịch, báo xung đột | UC23 |
| G11 | Lớp (danh sách và chi tiết) | Trạng thái, học viên, buổi; mở đăng ký, tăng sĩ số, đổi Huấn luyện viên, hủy lớp, xem đào tạo (chỉ xem kế hoạch/nhận xét/tin theo `FR-4.11`) | UC24, UC31, UC32 |
| G12 | Lịch trung tâm | Lịch theo phòng hoặc Huấn luyện viên; đổi giờ, đổi phòng, hủy buổi, thêm buổi bổ sung, học bù, dạy thay | UC30, UC31 |
| G13 | Khóa phòng | Tạo, sửa và hủy khóa phòng. Phân biệt đã lên lịch, đang khóa, đã kết thúc và đã hủy. Xem lịch và xử lý hết buổi trùng trước khi lưu | UC25 |
| G14 | Ngày nghỉ lễ | Xem trước, xử lý tất cả buổi trùng trước khi lưu kỳ nghỉ, có thể dời sau buổi cuối | UC26 |
| G15 | Báo cáo | 4 tab: Thành viên, Lớp (gồm số buổi chuẩn, thực tế và đã học), Doanh thu (gồm phân tách theo gói + gia hạn và theo môn), Điểm danh; lọc ngày; xuất Excel/PDF | UC39 |
| G19 | Lịch sử và chi tiết giao dịch ✔ | Lọc giao dịch theo học viên, ngày, phương thức và trạng thái mã QR của toàn trung tâm. Thời điểm tạo QR chỉ hiện trong chi tiết khi có dữ liệu. Quản lý xem lịch sử hoàn tiền bên dưới, lọc riêng theo ngày chuyển tiền và nguồn hoàn | UC35, UC36, UC37 |
| G16 | Nhật ký thao tác | Lọc theo thời gian, người, loại (gồm AI), đối tượng | UC40 |
| G17 | Cấu hình hệ thống | 23 cấu hình theo nhóm (gồm `ai.enabled`, `ai.daily_limit_global`, `policy.member_cancel_refund_hours`) và giờ mở cửa | UC41 |
| G18 | Đánh giá lớp và Huấn luyện viên | Danh sách chi tiết, tổng lượt và hai điểm trung bình trên toàn bộ kết quả lọc | UC48 |

G02–G04 đã có giao diện Quản lý. Tích hợp danh sách và hồ sơ thành viên, nhân sự chờ SCMS-21. G04 đọc ma trận quyền từ API, cho xem trước và xác nhận lưu hoặc khôi phục mặc định theo vai trò. SCMS-26 là CRUD danh mục gói thành viên.

Quản lý cũng dùng được các màn hình của Lễ tân (R01–R11) và màn hình phiếu hỗ trợ.

## 7. Dùng chung

| Mã | Màn hình | Nội dung chính |
|---|---|---|
| X01 | Trung tâm thông báo (đã merge `#53`) | Danh sách thông báo, đánh dấu đã đọc (`GET /api/notifications/me`) |
| X02 | Trang lỗi (đã merge `#57`) | `/403` không có quyền, `/404` hoặc URL không khớp, `/500` và lỗi dựng trang không thể phục hồi. Có đường về trang chính hoặc hỗ trợ. |
