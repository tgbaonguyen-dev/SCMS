# Các yêu cầu chức năng {#yeu-cau-chuc-nang}

## Các tác nhân {#tac-nhan}

Hệ thống có năm tác nhân là người và bốn tác nhân là hệ thống bên ngoài. Mỗi tài khoản có đúng một vai trò.

| Tác nhân | Loại | Mô tả |
|---|---|---|
| Khách | Người | Người chưa đăng nhập. Xem khóa học, lớp đang mở, gói thành viên, hồ sơ Huấn luyện viên, giờ mở cửa. Đăng ký tài khoản |
| Học viên (Member) | Người | Người đã có tài khoản. Mua gói, đăng ký hoặc hủy lớp, xem lịch, kế hoạch, kết quả, nhận xét, đánh giá lớp, gửi phiếu hỗ trợ |
| Huấn luyện viên (Coach) | Người | Dạy lớp được phân công. Điểm danh, lập kế hoạch, ghi kết quả, nhận xét, gửi thông báo, dùng AI gợi ý bài tập. Không tạo lớp, không đụng tới giá |
| Lễ tân (Receptionist) | Người | Làm việc tại quầy: đăng ký hộ, tra cứu, ghi nhận lượt vào, bán gói, đăng ký lớp hộ, thu tiền, xuất biên nhận, xử lý phiếu hỗ trợ |
| Quản lý (Center Manager) | Người | Toàn quyền: danh mục, khóa học, lớp, lịch, phòng, nhân sự, phân quyền, cấu hình, báo cáo, nhật ký |
| Dịch vụ thanh toán VietQR | Hệ thống | Tích hợp **payOS**: tạo/hủy mã QR, gọi webhook HMAC-SHA256 khi khách trả tiền, cho tra cứu giao dịch đối soát |
| Dịch vụ Email | Hệ thống | Tích hợp **Resend HTTP API / MailKit SMTP**: gửi OTP (đăng ký, kích hoạt, quên mật khẩu, đổi Email) và gửi email thông báo/biên nhận |
| Dịch vụ AI | Hệ thống | Trả gợi ý bài tập qua Gemini API + File Search trên bộ giáo trình chính thống (có bản giả lập dự phòng khi chạy cục bộ/kiểm thử) |
| Bộ lập lịch | Hệ thống | Chạy các tác vụ tự động theo thời gian (mục {{REF:tac-vu-tu-dong}}) |

{{BANG:Danh sách tác nhân}}

## Các chức năng của hệ thống {#chuc-nang-he-thong}

Mục này liệt kê toàn bộ yêu cầu chức năng theo từng Flow. Đặc tả chi tiết nằm ở các use case (mục {{REF:dac-ta-uc}}). Quy tắc nghiệp vụ dùng chung nằm ở mục {{REF:quy-tac}}.

### Flow 1: Tài khoản, gói thành viên và hỗ trợ {#flow-1}

| Mã | Yêu cầu |
|---|---|
| FR-1.1 | Học viên tự đăng ký bằng **Email** (định danh duy nhất, không phân biệt hoa thường), xác minh bằng **OTP qua Email**, có thể khai báo sức khỏe rồi đặt mật khẩu |
| FR-1.2 | Lễ tân đăng ký hộ khách bằng Email. Hệ thống gửi **email hướng dẫn kích hoạt** để khách chủ động mở liên kết, yêu cầu OTP qua Email và tự đặt mật khẩu (UC02). Tài khoản chưa kích hoạt không đăng nhập được, nhưng vẫn mua gói và đăng ký lớp tại quầy được |
| FR-1.3 | Đăng nhập bằng Email và mật khẩu. OTP gồm 6 chữ số, gửi qua Email, dùng cho đăng ký, kích hoạt, quên mật khẩu và đổi Email. OTP hết hạn sau 5 phút (mặc định), nhập sai đến lần thứ 5 (theo cấu hình, mặc định 5 lần) thì mã bị hủy. Gửi lại OTP sau ít nhất 60 giây. Đăng nhập sai mật khẩu 5 lần liên tiếp (mặc định) thì tạm khóa đăng nhập 15 phút |
| FR-1.4 | Số điện thoại (SĐT) là thông tin liên hệ **tùy chọn** (không bắt buộc, không dùng để đăng nhập hay gửi SMS) |
| FR-1.5 | Học viên cập nhật hồ sơ: họ tên, ngày sinh, giới tính, số điện thoại (tùy chọn), ảnh, **mục tiêu tập luyện**, ghi chú chấn thương, người liên hệ khẩn cấp. Người dưới 16 tuổi bắt buộc có người liên hệ khẩn cấp |
| FR-1.6 | Học viên đồng ý (ô tick) cho phép dùng dữ liệu tập luyện đã ẩn danh cho gợi ý AI. Đổi được trong hồ sơ |
| FR-1.7 | Quản lý tạo, khóa, mở khóa tài khoản Huấn luyện viên, Lễ tân, Quản lý. Tài khoản mới có mật khẩu tạm, bắt đổi ở lần đăng nhập đầu. Quản lý đầu tiên được tạo sẵn bằng dữ liệu khởi tạo. Không ai tự khóa được tài khoản của mình, hệ thống luôn còn ít nhất một Quản lý hoạt động. Không khóa được Huấn luyện viên còn buổi chưa diễn ra: hệ thống liệt kê các buổi đó để Quản lý đổi Huấn luyện viên (FR-2.20, FR-2.21) trước |
| FR-1.8 | Quản lý **phân quyền** cho Huấn luyện viên và Lễ tân: bật hoặc tắt từng quyền trong danh mục (mục {{REF:danh-muc-quyen}}), có quyền lõi, quyền phụ thuộc và khôi phục mặc định |
| FR-1.9 | Quản lý tạo và cập nhật danh mục gói thành viên: tên, giá, thời hạn (số ngày), mô tả, trạng thái đang bán |
| FR-1.10 | Học viên hoặc Lễ tân mua gói. Gói bán **theo thời hạn**, trả bằng QR hoặc tiền mặt |
| FR-1.11 | Lễ tân tra cứu thành viên theo Email, SĐT, họ tên hoặc mã thành viên: thông tin, gói hiện tại, ngày hết hạn, các lớp đang học |
| FR-1.12 | Mỗi Học viên có tối đa một gói đang hiệu lực. Mua thêm khi còn hạn thì gói mới ở trạng thái "Chờ hiệu lực" và **nối tiếp** ngay sau ngày hết hạn của gói cũ. Khi **xét mua gói mới**, tổng thời gian từ hôm nay đến ngày hết hạn cuối cùng không vượt trần cấu hình, mặc định **180 ngày** (BR-10; ngoại lệ cộng bù ngày tại FR-1.16 và không xét lại khi đơn gói thanh toán muộn tự hoàn tất tại FR-3.6). Không tự gia hạn |
| FR-1.13 | Nhắc gói sắp hết hạn một lần, trước **7 ngày**, qua email và thông báo trong ứng dụng. Không nhắc nếu Học viên đã có gói nối tiếp |
| FR-1.14 | **Phiếu hỗ trợ:** Học viên tạo trong ứng dụng hoặc Lễ tân tạo hộ. Phiếu có tiêu đề, nội dung, loại (Thanh toán, Lớp học, Tài khoản, Cơ sở vật chất, Khác). Loại Cơ sở vật chất dùng để **báo hỏng thiết bị** (chọn phòng và thiết bị), Huấn luyện viên và Lễ tân đều tạo được. Lễ tân hoặc Quản lý xử lý, ghi phản hồi, đổi trạng thái. Học viên xem phiếu của mình. Khi tạo có thể kèm tối đa 3 ảnh JPG, PNG hoặc WebP, 5 MB/ảnh, theo quyền xem phiếu. |
| FR-1.15 | Quản lý **quản lý thành viên**: xem danh sách (lọc theo trạng thái gói, lớp đang học), sửa hồ sơ, **khóa hoặc mở khóa** tài khoản Học viên kèm lý do. Lễ tân làm được nếu có quyền `member.edit`, `member.lock`. Học viên bị khóa không đăng nhập được, gói và lớp đã trả vẫn giữ nguyên |
| FR-1.16 | **Cộng bù ngày gói:** Quản lý (hoặc Lễ tân có quyền `membership.adjust`) cộng N ngày vào hạn gói, bắt buộc nhập lý do. Được vượt trần cấu hình. Ghi nhật ký |
| FR-1.17 | **Ghi nhận lượt vào:** trên màn hình tra cứu (FR-1.11), Lễ tân bấm "Ghi nhận lượt vào". Hệ thống lưu thời điểm và người ghi, hiển thị trạng thái gói để Lễ tân tự quyết định. Chặn tài khoản bị khóa, không chặn theo trạng thái gói, không ghi giờ ra (BR-13) |
| FR-1.18 | **Đổi Email đăng nhập:** Học viên tự đổi bằng mật khẩu hiện tại và OTP gửi tới **Email mới**. Mất Email cũ thì Lễ tân đổi hộ tại quầy sau khi kiểm tra giấy tờ. Lễ tân cũng sửa được Email của tài khoản Chưa kích hoạt (nhập nhầm khi đăng ký hộ), có OTP tới Email mới. Email mới phải chưa được dùng. Ghi nhật ký |
| FR-1.19 | **Hồ sơ Huấn luyện viên công khai:** ảnh, giới thiệu ngắn, số năm kinh nghiệm, chuyên môn, chứng chỉ. Chỉ Quản lý được sửa trong Quản lý nhân sự. Hiện điểm đánh giá trung bình (FR-4.12) khi có ít nhất 3 lượt đánh giá |
| FR-1.20 | **Khách** (chưa đăng nhập) xem được danh sách lớp đang mở (kèm lọc theo môn, khóa học, cấp độ, ngày; khóa chưa có lớp mở không hiển thị ở danh sách lớp công khai), gói thành viên, hồ sơ Huấn luyện viên, giờ mở cửa. Muốn mua gói hoặc đăng ký lớp phải đăng nhập |
| FR-1.21 | **Đổi mật khẩu:** người dùng đã đăng nhập nhập mật khẩu cũ và mật khẩu mới. Đổi xong thì các phiên đăng nhập khác bị thu hồi |
| FR-1.22 | **Đăng xuất:** thu hồi phiên đăng nhập hiện tại |
| FR-1.23 | **Chỉ số cơ thể:** lưu lịch sử đo theo ngày. **Mọi chỉ số đều không bắt buộc**, mỗi lần đo cần ít nhất một chỉ số. Nhóm cơ bản: cân nặng, chiều cao. Nhóm thành phần cơ thể (khi đo bằng máy như InBody): % mỡ cơ thể, khối lượng cơ xương, mức mỡ nội tạng, chuyển hóa cơ bản (BMR). Nhóm vòng đo: eo, hông, ngực, bắp tay, đùi. Nhóm sinh hiệu: nhịp tim lúc nghỉ, huyết áp. Kèm phương pháp đo và ghi chú. Hệ thống tự tính BMI (khi có cân nặng và chiều cao) và tỷ lệ eo/hông (khi có cả hai vòng). Học viên tự nhập; Huấn luyện viên phụ trách nhập được cho học viên lớp mình (quyền `health.record`). Mỗi lần đo ghi người nhập; chỉ chính người nhập được sửa hoặc xóa trong 24 giờ. **Quản lý chỉ xem (không tạo/sửa/xóa)**; Lễ tân không xem và không nhập. Học viên xem lịch sử và biểu đồ theo thời gian |
| FR-1.24 | **Khai báo sức khỏe** (dựa trên bộ câu hỏi PAR-Q+, **không bắt buộc**): sau khi xác minh OTP đăng ký hoặc trong hồ sơ, Học viên trả lời Có/Không cho các câu: bệnh tim hoặc huyết áp cao; đau ngực khi nghỉ, sinh hoạt hoặc tập; chóng mặt mất thăng bằng hoặc ngất trong 12 tháng qua; bệnh mạn tính khác (hen suyễn, tiểu đường…); đang dùng thuốc điều trị bệnh mạn tính; vấn đề xương, khớp, cột sống; bác sĩ khuyên chỉ tập khi có giám sát y tế; đang mang thai hoặc mới sinh; phẫu thuật trong 6 tháng gần đây. Kèm ghi chú. Có ít nhất một câu Có thì Huấn luyện viên phụ trách thấy cảnh báo trên danh sách học viên, và Học viên được khuyến nghị hỏi ý kiến bác sĩ. Hệ thống không chặn đăng ký lớp |

{{BANG:Yêu cầu chức năng Flow 1}}

### Flow 2: Môn học, khóa học, lớp, phòng và lịch {#flow-2}

| Mã | Yêu cầu |
|---|---|
| FR-2.1 | Quản lý tạo và cập nhật **môn học** (danh mục cố định) |
| FR-2.2 | Quản lý tạo và cập nhật **phòng**: tên, loại, **sức chứa**, diện tích (m²), vị trí, mô tả, ảnh, **danh sách môn phù hợp**, trạng thái `Hoạt động` hoặc `Ngừng sử dụng`. Phòng ngừng sử dụng không chọn được cho lớp hoặc buổi mới. Quản lý thêm, đổi tên và xóa loại phòng chưa được sử dụng theo UC21 |
| FR-2.3 | Quản lý tạo **lớp** từ một khóa học: Huấn luyện viên đã được gán môn của khóa, sĩ số, học phí bắt buộc nhập (0 nếu miễn phí), ngày bắt đầu (sau ngày hiện tại), quy tắc lặp (thời lượng mỗi buổi từ **30–240 phút**, nằm trong giờ mở cửa trung tâm), phòng. **Quản lý chọn phòng** kèm xem lịch phòng bận 7 ngày tới. Hệ thống chỉ hiện các phòng Hoạt động và phù hợp môn (BR-15), kiểm tra sức chứa (BR-14), giờ mở cửa và xung đột lịch, không tự chọn hay xếp hạng phòng. Chỉ Quản lý đặt giá |
| FR-2.4 | Hệ thống sinh các **buổi** từ ngày bắt đầu theo quy tắc lặp **cho đến khi đủ số buổi chuẩn** của khóa, bỏ qua ngày nghỉ lễ, rồi tự tính ngày kết thúc. Không sinh lịch cả năm |
| FR-2.5 | Không cho trùng phòng hoặc trùng Huấn luyện viên theo từng buổi, không cho đặt phòng đang bị chặn |
| FR-2.6 | Quản lý chặn phòng để bảo trì, tổ chức sự kiện hoặc vì lý do khác. Chọn bắt đầu ngay theo giờ máy chủ hoặc thời điểm tương lai. Không đổi hoặc hủy buổi đang diễn ra |
| FR-2.7 | Trước khi lưu lần chặn mới hoặc điều chỉnh khoảng chặn, Quản lý chọn đổi phòng, dời giờ hoặc hủy cho từng buổi trùng. Chỉ ghi toàn bộ khi mọi phương án hợp lệ. Không tự khôi phục buổi đã hủy. Thông báo cho người liên quan |
| FR-2.8 | Lịch sinh mới bỏ qua ngày nghỉ. Khi thêm hoặc sửa ngày nghỉ, Quản lý chọn hủy, dời ngày hoặc chuyển buổi xuống cuối khóa. Chỉ lưu ngày nghỉ cùng toàn bộ phương án hợp lệ. Học viên và Huấn luyện viên xem ngày nghỉ, nhận thông báo về lịch của mình |
| FR-2.9 | Quản lý cấu hình **giờ mở cửa** theo thứ trong tuần (`center.opening_hours`, mặc định 06:00–21:00 T2–CN). Hệ thống hiển thị công khai và **bắt buộc kiểm tra** mọi buổi học khi xem trước lịch, tạo/cập nhật/mở lớp hoặc dời buổi phải nằm trong giờ mở cửa của thứ tương ứng |
| FR-2.10 | Khách và Học viên xem danh sách lớp, lọc theo môn, khóa học, cấp độ, ngày. Mỗi lớp hiển thị mục tiêu đầu ra, đề cương, Huấn luyện viên, lịch, giá, số chỗ còn lại và nhãn **"Sắp đầy"** (còn ≤ 20% chỗ) hoặc **"Đã đầy"**. Lớp đã đầy không nhận đăng ký mới |
| FR-2.11 | Học viên đăng ký **cả lớp** một lần, tự có tất cả buổi của lớp. Hệ thống hỗ trợ kiểm tra điều kiện trước khi đăng ký (`booking-check`): không được trùng giờ với lớp đang có (BR-2), không có hai lớp cùng môn đang học hoặc sắp học (BR-9), và đủ liên hệ khẩn cấp nếu dưới 16 tuổi |
| FR-2.12 | **Học viên tự hủy** (Lễ tân/Quản lý hủy hộ được): hủy đơn chưa thanh toán bất cứ lúc nào. Hủy đăng ký đã thanh toán chỉ được làm **trước khi buổi đầu tiên bắt đầu** và có cảnh báo trước khi xác nhận: hủy trước `policy.member_cancel_refund_hours` (mặc định **24 giờ**) chuyển `AWAITING_REFUND` để hoàn 100% thủ công; hủy sát giờ hơn hoặc lớp 0đ chuyển `CANCELLED` và không hoàn tiền (BR-5) |
| FR-2.13 | Học viên xem lịch học cá nhân và thông tin Huấn luyện viên của lớp |
| FR-2.14 | Quản lý đổi, hủy, thêm buổi bổ sung hoặc xếp học bù theo UC30. Cờ khẩn cấp chỉ vượt mốc báo trước, không vượt quy tắc trùng lịch, phù hợp môn và sức chứa. Hủy và xếp bù cùng lúc phải thành công toàn bộ. Ghi nhật ký và thông báo cho người liên quan |
| FR-2.15 | Quản lý hủy cả lớp. Mỗi Học viên đã trả tiền chọn hoàn tiền hoặc chuyển lớp khác (BR-6) |
| FR-2.16 | Vòng đời lớp: `Nháp → Mở đăng ký → Đang diễn ra → Kết thúc`, và `Đã hủy` từ `Mở đăng ký`. Lớp `Nháp` thì xóa thẳng. Đăng ký đóng khi buổi đầu bắt đầu. Giá chỉ sửa khi còn `Nháp`. Sau khi mở đăng ký chỉ được tăng sĩ số (không vượt sức chứa). Chỗ trống (do tăng sĩ số, đơn hết hạn hoặc Học viên hủy) mở lại cho bất kỳ ai đăng ký trước. Đơn đang chờ thanh toán khi đăng ký đóng vẫn trả được nếu QR còn hạn |
| FR-2.17 | **Nhắc buổi học sắp tới** qua thông báo trong ứng dụng, trước `class.session_reminder_hours` (mặc định **2 giờ**). Nếu buổi đã nhắc được dời sang thời điểm khác còn cách quá ngưỡng nhắc này (qua UC25, UC26 hoặc UC30), hệ thống đặt lại để nhắc lại trước giờ mới |
| FR-2.18 | Quản lý tạo và cập nhật **khóa học**: môn, cấp độ (tùy chọn), số buổi chuẩn, sĩ số tối thiểu (tùy chọn), mục tiêu đầu ra, đề cương |
| FR-2.19 | Không sửa được khóa học khi đang có lớp của khóa ở trạng thái `Mở đăng ký` hoặc `Đang diễn ra`. Khóa đã từng có lớp thì không xóa được, chỉ chuyển sang `Ngừng mở` |
| FR-2.20 | **Đổi Huấn luyện viên của cả lớp:** Quản lý gán Huấn luyện viên khác đã được gán môn của lớp cho mọi buổi chưa diễn ra. Kiểm tra trùng lịch Huấn luyện viên, thông báo học viên, ghi nhật ký. Không bị giới hạn giờ quy định |
| FR-2.21 | **Dạy thay một buổi:** Quản lý chỉ gán dạy thay cho Huấn luyện viên Hoạt động đã được gán bộ môn của lớp tại UC12, kể cả khi thêm buổi học bù hoặc bổ sung. Huấn luyện viên dạy thay điểm danh và ghi kết quả cho buổi đó. Kiểm tra trùng lịch, thông báo học viên, ghi nhật ký. Không bị giới hạn giờ quy định |
| FR-2.22 | **Cảnh báo thiếu sĩ số:** nếu khóa có sĩ số tối thiểu và trước buổi đầu theo cấu hình (`class.min_capacity_warning_hours`, mặc định 48 giờ) lớp chưa đủ học viên có đăng ký ở trạng thái `Đã đăng ký` (kể cả lớp miễn phí 0đ), hệ thống cảnh báo Quản lý. Quản lý tự quyết định hủy hoặc vẫn mở |
| FR-2.23 | Huấn luyện viên luôn chỉ xem **lịch dạy** của chính mình (gồm buổi dạy thay) và danh sách học viên có đăng ký ở trạng thái `Đã đăng ký` (kể cả lớp miễn phí 0đ) của từng lớp mình phụ trách (không xem lịch hay danh sách học viên lớp do Huấn luyện viên khác dạy) |
| FR-2.24 | **Thiết bị:** Quản lý tạo, cập nhật và xóa mềm danh mục thiết bị (tên, nhóm cố định theo UC21, đơn vị chọn từ danh mục riêng theo UC21; chỉ cho xóa mềm khi thiết bị không còn gán phòng nào và chưa có phiếu báo hỏng liên quan, ghi nhật ký) và quản lý số lượng theo phòng: số lượng tổng và số đang hỏng. Mọi vai trò xem được thiết bị của phòng. Báo hỏng qua phiếu hỗ trợ (FR-1.14). Hỏng cần sửa lâu thì Quản lý chặn phòng loại Bảo trì (FR-2.6) |

{{BANG:Yêu cầu chức năng Flow 2}}

### Flow 3: Thanh toán, biên nhận và báo cáo {#flow-3}

| Mã | Yêu cầu |
|---|---|
| FR-3.1 | Mua gói hoặc đăng ký lớp có giá thì tạo **đơn** "Chờ thanh toán" kèm QR. Đơn thường có hạn **15 phút**, hiển thị rõ hạn, **không có nút làm mới**. Hết hạn thì đơn chuyển "Hết hạn", QR bị hủy ở phía dịch vụ thanh toán, chỗ được nhả. Mỗi tài khoản Học viên tự thanh toán được cấp tối đa 3 mã mới trong 15 phút gần nhất, kể cả mã của đơn đã hủy. Khi vượt hạn mức, tài khoản phải chờ ít nhất 5 phút như quy định tại UC35 |
| FR-3.2 | Thanh toán bằng **QR VietQR**. Khách trả xong thì đơn **tự chuyển** "Đã thanh toán" qua webhook, không cần Lễ tân xác nhận |
| FR-3.3 | Lễ tân tạo QR cho khách quét hoặc ghi nhận thanh toán **tiền mặt** tại quầy |
| FR-3.4 | Webhook phải kiểm tra chữ ký và xử lý idempotent (một giao dịch chỉ được ghi nhận một lần) |
| FR-3.5 | **Đối soát:** tác vụ định kỳ (5 phút) hỏi lại dịch vụ thanh toán cho các đơn đã quá hạn mà chưa nhận webhook. Dịch vụ báo đã trả thì xử lý như webhook. Nhà cung cấp không có API tra cứu thì chỉ đánh dấu hết hạn |
| FR-3.6 | **Khoản tiền bất thường.** (a) Tiền về sau khi đơn hết hạn: gói thành viên tự hoàn tất (tính lại ngày theo chuỗi gói lúc nhận tiền, không kiểm tra lại trần cấu hình); đơn lớp tự hoàn tất nếu lớp vẫn đang `Mở đăng ký` (chưa khai giảng, còn buổi hoạt động), còn chỗ và không trùng giờ/môn (BR-2, BR-9). (b) Lớp đã hết chỗ, đã khai giảng (`Đang diễn ra`), đơn đã bị hủy (Học viên hủy hay lớp bị hủy), hoặc số tiền nhận không khớp đơn: đơn chuyển **"Chờ đối soát"**. Đăng ký kèm theo vẫn hết hạn và nhả chỗ như bình thường. (c) Đơn đã thanh toán mà nhận thêm một giao dịch khác (trả trùng): đơn giữ nguyên, giao dịch được đánh dấu **"Trả trùng"** và vào danh sách cần xử lý. Đơn Chờ đối soát và giao dịch Trả trùng chỉ được hoàn toàn bộ số tiền thực nhận hợp lệ ngoài hệ thống. Ghi kết quả, mã tham chiếu và ghi nhật ký |
| FR-3.7 | Thanh toán thành công thì hệ thống phát hành **biên nhận thanh toán**. Lễ tân in hoặc xuất PDF, Học viên xem của mình |
| FR-3.8 | Biên nhận đã phát hành không sửa, không xóa. Chỉ hủy hoặc điều chỉnh kèm lý do và ghi nhật ký |
| FR-3.9 | Lớp có giá bằng 0 thì đăng ký thành công ngay, không tạo đơn |
| FR-3.10 | Hoàn tiền (khi trung tâm hủy lớp theo BR-6, Học viên hủy lớp đã thanh toán trước mốc `policy.member_cancel_refund_hours` mặc định 24 giờ theo BR-5, hoặc đơn "Chờ đối soát"/trả trùng theo FR-3.6): chuyển khoản **ngoài hệ thống** toàn bộ số tiền đủ điều kiện hoàn của mục (bằng tổng khoản thực nhận hợp lệ; riêng đăng ký đã chuyển lớp áp trần theo giá lớp đích BR-6, lớp miễn phí 0đ không hoàn), hệ thống ghi nhận "Đã hoàn" kèm ngày chuyển khoản, mã tham chiếu và ghi chú (không hoàn một phần). Hỗ trợ tra cứu lịch sử các khoản đã hoàn (`GET /api/refunds`) lọc theo ngày và loại nguồn. Ngày hoàn phải từ ngày nhận tiền đến hôm nay. Mã tham chiếu không trùng trong ngày theo UC37. |
| FR-3.11 | **Báo cáo** cho Quản lý, lọc theo khoảng ngày (tối đa 366 ngày), xuất Excel hoặc PDF: **Thành viên** (mới, gói đang hiệu lực, sắp hết hạn theo `membership.expiry_reminder_days`, lượt vào), **Lớp** (môn, HLV, tỷ lệ lấp đầy, lớp ít người, số buổi chuẩn, thực tế không tính buổi hủy, đã học, buổi chưa ghi kết quả, điểm đánh giá), **Doanh thu** (theo ngày/tháng gồm gộp/đã hoàn/ròng, theo loại đơn, theo phương thức, theo từng gói thành viên kèm lượt gia hạn, theo từng môn học, tiền mặt theo người thu theo ngày), **Điểm danh** (môn, HLV, tỷ lệ có mặt theo lớp). Kèm màn hình tổng quan cho phép xem danh sách gói đang hiệu lực, số gói mua trong tháng kể cả gói chờ hiệu lực và báo cáo chốt quỹ tiền mặt trong ngày của Lễ tân (đầy đủ học viên, nội dung, mã biên nhận, ghi chú thu) |
| FR-3.12 | **Nhật ký thao tác** chỉ thêm, chỉ Quản lý xem (mục {{REF:nhat-ky}}) |

{{BANG:Yêu cầu chức năng Flow 3}}

### Flow 4: Điểm danh, kế hoạch, kết quả và giao tiếp {#flow-4}

| Mã | Yêu cầu |
|---|---|
| FR-4.1 | **Điểm danh từng buổi:** Có mặt, Đi trễ, Vắng. Huấn luyện viên (hoặc Huấn luyện viên dạy thay) ghi. Chỉ học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ) có trong danh sách. Ghi hoặc sửa từ lúc buổi bắt đầu đến **23:59 ngày diễn ra buổi** (BR-12). Quá hạn thì chỉ Quản lý sửa, ghi nhật ký |
| FR-4.2 | Vắng mặt chỉ được ghi để thống kê, không có hậu quả khác |
| FR-4.3 | Huấn luyện viên lập **kế hoạch tập** cho từng học viên hoặc cả lớp mình phụ trách, bám theo mục tiêu và đề cương của khóa. Kế hoạch cả lớp được điền sẵn đề cương để Huấn luyện viên sửa. Không cần Quản lý duyệt |
| FR-4.4 | Kế hoạch có tiêu đề, nội dung (chia theo buổi hoặc tuần), ngày hiệu lực. Huấn luyện viên sửa được, hệ thống lưu lịch sử phiên bản |
| FR-4.5 | Kế hoạch cả lớp thì mọi học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ) của lớp xem được. Kế hoạch cá nhân chỉ học viên đó xem |
| FR-4.6 | Huấn luyện viên ghi **kết quả từng buổi** cho từng học viên có mặt: ghi chú, mức hoàn thành (1–5), các chỉ số dạng tên – giá trị – đơn vị (ví dụ "Plank: 90 giây"). Cùng hạn chốt với điểm danh |
| FR-4.7 | Huấn luyện viên viết **nhận xét tiến độ** tự do cho học viên lớp mình, bất cứ lúc nào |
| FR-4.8 | Huấn luyện viên xem thông tin cơ bản, mục tiêu, **ghi chú chấn thương**, **khai báo sức khỏe** và **chỉ số cơ thể** của học viên lớp mình (quyền `injury.view`, `health.view`). Huấn luyện viên dạy thay chỉ xem được trong ngày dạy. Lễ tân không xem các thông tin này |
| FR-4.9 | Huấn luyện viên **gửi thông báo** cho cả lớp hoặc một học viên lớp mình **qua thông báo trong ứng dụng** (không gửi kèm email). Đánh dấu được là **"Bài tập về nhà"** kèm hạn tùy chọn. Không nộp bài, không chấm điểm. Học viên đánh dấu "đã xem" |
| FR-4.10 | Học viên xem lịch sử điểm danh, kế hoạch, kết quả, nhận xét và tin của Huấn luyện viên gửi cho mình |
| FR-4.11 | Quản lý xem (không sửa) kế hoạch, nhận xét, tin của Huấn luyện viên và chỉ số cơ thể của học viên ở mọi lớp; riêng điểm danh (UC42) và kết quả buổi học (UC43), Quản lý được sửa sau hạn chốt khi nhập lý do bắt buộc và hệ thống ghi nhật ký |
| FR-4.12 | **Đánh giá lớp:** khi lớp `Kết thúc`, mỗi học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ) được đánh giá một lần: sao cho lớp (1–5), sao cho Huấn luyện viên (1–5), nhận xét tùy chọn. Huấn luyện viên được chấm là Huấn luyện viên phụ trách lúc lớp kết thúc. Mở trong **14 ngày**, nhắc một lần. Quản lý xem chi tiết, tổng lượt và điểm trung bình của lớp và Huấn luyện viên trên toàn bộ đánh giá khớp bộ lọc trước khi phân trang. Huấn luyện viên chỉ xem điểm trung bình lớp mình và nhận xét ẩn danh khi đạt ngưỡng tối thiểu (`training.coach_rating_min_reviews`, mặc định 3 lượt) |

{{BANG:Yêu cầu chức năng Flow 4}}

### Flow 5: AI gợi ý bài tập {#flow-5}

| Mã | Yêu cầu |
|---|---|
| FR-5.1 | Huấn luyện viên chọn một học viên hoặc cả lớp (trạng thái `Mở đăng ký` hoặc `Đang diễn ra` và có ≥ 1 học viên có đăng ký hợp lệ), chọn **bộ lọc đối tượng 3 chiều** (cấp độ lớp, nhóm độ tuổi, khung giờ tập), trọng tâm buổi tập, số bài tập (`3–10`, mặc định `5`) và yêu cầu thêm tùy chọn (≤ 500 ký tự), rồi bấm "Gợi ý bài tập" |
| FR-5.2 | Hệ thống gom ngữ cảnh đã ẩn danh: **mục tiêu** của học viên, **cấp độ, mục tiêu đầu ra và đề cương** của khóa, **nhóm độ tuổi** (tự suy ẩn danh từ ngày sinh học viên đồng ý AI), **khung giờ tập** (tự suy từ giờ bắt đầu lớp), **lịch sử tập luyện** (điểm danh, kết quả, nhận xét gần nhất), **chỉ số cơ thể gần nhất** (cân nặng, chiều cao, BMI, % mỡ, khối lượng cơ, vòng eo), và **danh sách bài tập từ 2 lần gợi ý gần nhất** của lớp để chống lặp. Không gửi ngày sinh gốc, khai báo sức khỏe và sinh hiệu |
| FR-5.3 | AI trả về danh sách bài tập có cấu trúc: tên, số hiệp hoặc thời lượng, mức độ, lý do gợi ý, **nhãn đối tượng phù hợp** (`targetAudience`), **giải thích mức độ phù hợp** (`suitabilityReason`) và **trích dẫn nguồn giáo trình** (`sourceReference`) |
| FR-5.4 | Huấn luyện viên xem, sửa hoặc bỏ từng bài, rồi áp dụng để tạo kế hoạch mới hoặc cập nhật kế hoạch đích thành phiên bản mới (`UC44`). **AI không tự lưu** |
| FR-5.5 | Mỗi lần gọi AI lưu trạng thái `Đang xử lý → Xong` hoặc `Lỗi` kèm ngữ cảnh đã ẩn danh và kết quả để đối chiếu; ghi nhật ký thao tác không chứa PII (`AI_RECOMMENDATION_CREATED`, `AI_RECOMMENDATION_APPLIED`) cho Quản lý giám sát |
| FR-5.6 | Quản lý kiểm soát AI qua 3 cấu hình trên `G17`: công tắc bật/tắt toàn trung tâm (`ai.enabled`), hạn mức mỗi Huấn luyện viên/ngày (`ai.daily_limit_per_coach`, mặc định 20), và trần toàn trung tâm/ngày (`ai.daily_limit_global`, mặc định 100) |
| FR-5.7 | Không gửi tên, SĐT, email, ngày sinh gốc, khai báo sức khỏe, sinh hiệu ra ngoài. Chỉ dùng dữ liệu của học viên đã đồng ý (FR-1.6) |
| FR-5.8 | Tích hợp **Gemini API** (`gemini-3.5-flash-lite`) + **File Search** trên bộ **13 giáo trình thể thao chính thống** (4 tài liệu nền tảng chung + 9 giáo trình theo môn), có bản giả lập dự phòng (`MockAiClient`) khi chưa cấu hình khóa API |

{{BANG:Yêu cầu chức năng Flow 5}}

### Danh sách use case {#danh-sach-uc}

Mọi use case đều được đặc tả đầy đủ ở mục {{REF:dac-ta-uc}}. Độ ưu tiên theo thang MoSCoW: Must Have (Flow 1–3), Should Have (Flow 4 và bổ sung vận hành), Could Have (Flow 5).

| Mã | Tên use case | Tác nhân chính | Yêu cầu liên quan | Độ ưu tiên |
|---|---|---|---|---|
| UC01 | Đăng ký tài khoản | Khách | FR-1.1, FR-1.3, FR-1.24 | Must Have |
| UC02 | Kích hoạt tài khoản do Lễ tân tạo | Học viên | FR-1.2 | Must Have |
| UC03 | Đăng nhập | Mọi người dùng | FR-1.3, FR-1.7 | Must Have |
| UC04 | Đăng xuất | Mọi người dùng | FR-1.22 | Must Have |
| UC05 | Quên mật khẩu | Mọi người dùng | FR-1.3 | Must Have |
| UC06 | Đổi mật khẩu | Mọi người dùng | FR-1.21 | Must Have |
| UC07 | Cập nhật hồ sơ cá nhân | Học viên | FR-1.4, FR-1.5, FR-1.6, FR-1.24 | Must Have |
| UC08 | Đổi Email đăng nhập | Học viên, Lễ tân | FR-1.18 | Must Have |
| UC09 | Đăng ký tài khoản hộ | Lễ tân | FR-1.2 | Must Have |
| UC10 | Tra cứu thành viên và ghi nhận lượt vào | Lễ tân, Quản lý | FR-1.11, FR-1.17 | Must Have |
| UC11 | Quản lý thành viên | Quản lý | FR-1.15 | Must Have |
| UC12 | Quản lý tài khoản nhân sự | Quản lý | FR-1.7 | Must Have |
| UC13 | Phân quyền vai trò | Quản lý | FR-1.8 | Must Have |
| UC14 | Quản lý danh mục gói thành viên | Quản lý | FR-1.9 | Must Have |
| UC15 | Mua gói thành viên | Học viên, Lễ tân | FR-1.10, FR-1.12, FR-1.13 (nhắc hạn tự động) | Must Have |
| UC16 | Cộng bù ngày gói | Quản lý, Lễ tân | FR-1.16 | Should Have |
| UC17 | Gửi và xử lý phiếu hỗ trợ | Học viên, Huấn luyện viên, Lễ tân, Quản lý | FR-1.14 | Must Have |
| UC18 | Quản lý hồ sơ Huấn luyện viên | Quản lý | FR-1.19 | Should Have |
| UC19 | Xem thông tin công khai | Khách, Học viên | FR-1.20, FR-2.10 | Must Have |
| UC20 | Quản lý môn học | Quản lý | FR-2.1 | Must Have |
| UC21 | Quản lý phòng và thiết bị | Quản lý | FR-2.2, FR-2.24 | Must Have |
| UC22 | Quản lý khóa học | Quản lý | FR-2.18, FR-2.19 | Must Have |
| UC23 | Tạo lớp và sinh lịch | Quản lý | FR-2.3, FR-2.4, FR-2.5 | Must Have |
| UC24 | Mở đăng ký và cập nhật lớp | Quản lý | FR-2.16 | Must Have |
| UC25 | Chặn phòng | Quản lý | FR-2.6, FR-2.7 | Must Have |
| UC26 | Quản lý ngày nghỉ lễ | Quản lý | FR-2.8 | Must Have |
| UC27 | Đăng ký lớp | Học viên, Lễ tân | FR-2.11, FR-3.1, FR-3.9 | Must Have |
| UC28 | Hủy đăng ký lớp | Học viên, Lễ tân | FR-2.12, FR-3.10 | Must Have |
| UC29 | Xem lịch học cá nhân | Học viên | FR-2.13, FR-2.17 | Must Have |
| UC30 | Quản lý lịch từng buổi và học bù | Quản lý | FR-2.14 | Must Have |
| UC31 | Đổi Huấn luyện viên và gán dạy thay | Quản lý | FR-2.20, FR-2.21 | Must Have |
| UC32 | Hủy cả lớp | Quản lý | FR-2.15, FR-2.22 | Must Have |
| UC33 | Chọn phương án khi lớp bị hủy | Học viên | FR-2.15 | Must Have |
| UC34 | Xem lịch dạy | Huấn luyện viên | FR-2.23 | Must Have |
| UC35 | Thanh toán bằng QR | Học viên, Lễ tân | FR-3.1 đến FR-3.6 | Must Have |
| UC36 | Thu tiền mặt | Lễ tân, Quản lý | FR-3.3 | Must Have |
| UC37 | Đối soát và ghi nhận hoàn tiền | Lễ tân, Quản lý | FR-3.6, FR-3.10 | Must Have |
| UC38 | Xem và xuất biên nhận | Học viên, Lễ tân | FR-3.7, FR-3.8 | Must Have |
| UC39 | Xem báo cáo | Quản lý | FR-3.11 | Must Have |
| UC40 | Xem nhật ký thao tác | Quản lý | FR-3.12 | Must Have |
| UC41 | Cấu hình hệ thống | Quản lý | FR-2.9, NFR-6 | Must Have |
| UC42 | Điểm danh buổi học | Huấn luyện viên, Quản lý | FR-4.1, FR-4.2, FR-4.11 | Should Have |
| UC43 | Ghi kết quả buổi học | Huấn luyện viên, Quản lý | FR-4.6, FR-4.11 | Should Have |
| UC44 | Lập kế hoạch tập | Huấn luyện viên | FR-4.3, FR-4.4, FR-4.5, FR-4.11 | Should Have |
| UC45 | Viết nhận xét tiến độ | Huấn luyện viên | FR-4.7, FR-4.8, FR-4.11 | Should Have |
| UC46 | Gửi thông báo, bài tập về nhà | Huấn luyện viên | FR-4.9, FR-4.11 | Should Have |
| UC47 | Xem lịch sử tập luyện | Học viên | FR-4.10 | Should Have |
| UC48 | Đánh giá lớp | Học viên | FR-4.12 | Should Have |
| UC49 | Gợi ý bài tập bằng AI | Huấn luyện viên | FR-5.1 đến FR-5.8 | Could Have |
| UC50 | Ghi nhận chỉ số cơ thể | Học viên, Huấn luyện viên | FR-1.23, FR-4.11 | Should Have |

{{BANG:Danh sách use case}}

## Biểu đồ use case tổng quan {#uc-tong-quan}

> **[Chỗ chèn hình]** Biểu đồ use case tổng quan gồm 5 tác nhân người (Khách, Học viên, Huấn luyện viên, Lễ tân, Quản lý), các tác nhân hệ thống (Dịch vụ thanh toán, Email, AI) và các use case ở mục {{REF:danh-sach-uc}}.

{{HINH:Biểu đồ use case tổng quan}}

## Biểu đồ use case phân rã {#uc-phan-ra}

### Phân rã use case "Khách" và "Học viên"

> **[Chỗ chèn hình]** UC01–UC08, UC15, UC17, UC19, UC27–UC29, UC33, UC35, UC38, UC47, UC48, UC50.

{{HINH:Biểu đồ use case Khách và Học viên}}

### Phân rã use case "Lễ tân"

> **[Chỗ chèn hình]** UC08–UC10, UC15–UC17, UC27, UC28, UC35–UC39.

{{HINH:Biểu đồ use case Lễ tân}}

### Phân rã use case "Huấn luyện viên"

> **[Chỗ chèn hình]** UC17, UC18, UC34, UC39 (theo quyền), UC42–UC46, UC49, UC50.

{{HINH:Biểu đồ use case Huấn luyện viên}}

### Phân rã use case "Quản lý"

> **[Chỗ chèn hình]** UC11–UC14, UC16, UC18, UC20–UC26, UC28 (hủy hộ), UC30–UC32, UC37, UC39–UC43 (sửa sau hạn chốt).

{{HINH:Biểu đồ use case Quản lý}}
