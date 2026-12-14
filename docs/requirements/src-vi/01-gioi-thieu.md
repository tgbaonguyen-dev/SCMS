# Giới thiệu {#gioi-thieu}

## Mục đích

Tài liệu đặc tả đầy đủ các yêu cầu của Hệ thống Quản lý Trung tâm Thể thao (SCMS): thành viên và gói thành viên, khóa học và lớp, phòng và lịch, thanh toán, theo dõi tập luyện, giao tiếp giữa huấn luyện viên và học viên, hỗ trợ khách hàng và gợi ý bài tập bằng AI.

Tài liệu là căn cứ chung cho các công việc sau:

- Thiết kế cơ sở dữ liệu, API và giao diện.
- Lập trình backend và frontend.
- Xây dựng kịch bản kiểm thử và nghiệm thu.

Người đọc gồm nhóm phát triển, người kiểm thử và giảng viên hướng dẫn.

## Phạm vi {#pham-vi}

SCMS phục vụ **một trung tâm thể thao duy nhất**. Trung tâm bán hai sản phẩm độc lập:

1. **Gói thành viên:** trả theo thời hạn, cho phép vào sử dụng hạ tầng để tự tập.
2. **Lớp học:** một đợt mở của một khóa học, có huấn luyện viên, lịch, phòng, sĩ số và học phí riêng. Đăng ký lớp không yêu cầu có gói thành viên.

Phạm vi theo các luồng của đề bài:

| Flow | Nội dung | Mức của đề bài | Phạm vi trong SRS |
|---|---|---|---|
| Flow 1 | Quản lý người dùng và gói thành viên | Bắt buộc | Trong phạm vi |
| Flow 2 | Đăng ký lớp và quản lý lịch | Bắt buộc | Trong phạm vi |
| Flow 3 | Thanh toán và báo cáo | Bắt buộc | Trong phạm vi |
| Flow 4 | Luyện tập và điểm danh | Tùy chọn | Trong phạm vi |
| Flow 5 | AI gợi ý bài tập | Tùy chọn | Trong phạm vi (Gemini API + File Search giáo trình, có bản giả lập dự phòng) |
| Flow 6 | Trợ lý AI hỏi đáp | Tùy chọn | Ngoài phạm vi |

{{BANG:Phạm vi theo luồng chức năng}}

**Ngoài phạm vi** của phiên bản này:

- Nhiều chi nhánh. Tập kèm 1-1 (PT). Trợ lý AI hỏi đáp (Flow 6).
- Thanh toán bằng thẻ hoặc ví khác ngoài VietQR. Ví, số dư, nạp tiền. Tự động chuyển tiền hoàn.
- Kiểm soát ra vào tại cổng (chặn người không có gói, ghi giờ ra), giới hạn sức chứa hạ tầng.
- Lộ trình học nhiều giai đoạn, quản lý trình độ từng học viên, đánh giá Đạt/Chưa đạt.
- Nộp và chấm bài tập về nhà.
- Đặt chỗ lớp theo từng buổi (mô hình phòng gym). Hệ thống chỉ bán lớp theo cả khóa.
- Hóa đơn điện tử, mã giảm giá, gói gia đình, tự gia hạn qua thẻ, xếp hạng hội viên, đăng ký tập thử.
- Xóa hoặc ẩn danh hóa dữ liệu cá nhân theo yêu cầu. Tự động lấy ngày nghỉ lễ.
- Quản lý tài sản đầy đủ (mã từng thiết bị, lịch bảo trì, kho, khấu hao).
- Tạo vai trò mới, cấp quyền riêng cho từng người.
- Hệ thống tự chọn, tự xếp hoặc xếp hạng gợi ý phòng cho lớp và buổi học. Quản lý luôn là người chọn phòng.

## Từ điển thuật ngữ

| Thuật ngữ | Định nghĩa |
|---|---|
| SRS | Software Requirements Specification, tài liệu đặc tả yêu cầu phần mềm |
| SCMS | Sports Center Management System, tên hệ thống |
| Use case (UC) | Một tương tác có mục đích giữa tác nhân và hệ thống |
| FR, BR, NFR | Yêu cầu chức năng, quy tắc nghiệp vụ, yêu cầu phi chức năng |
| OTP | Mã xác thực dùng một lần, gửi qua Email |
| VietQR | Chuẩn mã QR chuyển khoản liên ngân hàng tại Việt Nam |
| Webhook | Lời gọi từ dịch vụ thanh toán tới hệ thống để báo một giao dịch đã xảy ra |
| RBAC | Phân quyền dựa trên vai trò |
| Gói thành viên | Quyền vào sử dụng hạ tầng để tự tập, bán theo số ngày |
| Môn học | Danh mục môn cố định do Quản lý phụ trách (Yoga, Bơi, Boxing…) |
| Khóa học | Mẫu do Quản lý soạn: môn, cấp độ, số buổi chuẩn, sĩ số tối thiểu, mục tiêu đầu ra, đề cương, giá gợi ý |
| Cấp độ | Nhãn tùy chọn của khóa học (Cơ bản, Trung cấp, Nâng cao), dùng để lọc lớp công khai (FR-2.10) và làm mặc định cho bộ lọc AI (UC49) |
| Đề cương | Nội dung chính của khóa học theo buổi hoặc theo tuần |
| Lớp | Một đợt mở của một khóa học, có Huấn luyện viên, lịch, phòng, sĩ số và giá |
| Buổi | Một lần diễn ra cụ thể của lớp: ngày, giờ, phòng, Huấn luyện viên |
| Dạy thay | Một Huấn luyện viên khác dạy một buổi cụ thể thay Huấn luyện viên phụ trách |
| Đơn | Yêu cầu thanh toán cho một gói hoặc một đăng ký lớp, có thời hạn |
| Thanh toán cần xử lý | Đơn phát sinh khoản tiền bất thường cần nhân sự xử lý: tiền về trễ khi lớp đã hết chỗ, tiền về cho đơn đã hủy, số tiền chuyển không khớp đơn, hoặc giao dịch chuyển khoản trùng |
| Biên nhận thanh toán | Chứng từ nội bộ xác nhận đã thu tiền. Không phải hóa đơn điện tử |
| Lượt vào | Ghi nhận một lần hội viên đến trung tâm, do Lễ tân bấm tại quầy |
| Kế hoạch tập | Nội dung tập luyện do Huấn luyện viên lập cho một học viên hoặc cả lớp |
| Nhận xét tiến độ | Nhận xét tự do của Huấn luyện viên về học viên, không có thang điểm |
| Chỉ số cơ thể | Một lần đo các chỉ số tùy chọn của Học viên (cân nặng, thành phần cơ thể, vòng đo, sinh hiệu), lưu theo ngày để xem tiến bộ |
| Khai báo sức khỏe | Các câu hỏi sàng lọc sức khỏe trước khi tập (dựa trên PAR-Q+) Học viên tự trả lời trong hồ sơ, để Huấn luyện viên lưu ý khi dạy |
| PAR-Q+ | Physical Activity Readiness Questionnaire for Everyone, bộ câu hỏi sàng lọc sức khỏe trước khi tham gia vận động |
| Đánh giá lớp | Số sao và nhận xét của học viên cho lớp và Huấn luyện viên sau khi lớp kết thúc |
| Quyền | Một hành động có mã (ví dụ `payment.cash`) mà Quản lý bật hoặc tắt cho Huấn luyện viên và Lễ tân |
| Khẩn cấp | Cờ cho phép Quản lý vượt giờ quy định, bắt buộc kèm lý do và được ghi nhật ký |
| Cấu hình được | Giá trị mặc định đổi được trong hệ thống, không cần sửa mã nguồn (Phụ lục B) |

{{BANG:Từ điển thuật ngữ}}

## Tài liệu tham khảo

1. IEEE Std 830-1998, *IEEE Recommended Practice for Software Requirements Specifications*.
2. ISO/IEC/IEEE 29148:2018, *Systems and software engineering — Life cycle processes — Requirements engineering*.
3. Đề bài môn học: *Hệ thống Quản lý Trung tâm Thể thao* (4 vai trò, Flow 1–6).
4. Nghị định 123/2020/NĐ-CP về hóa đơn, chứng từ (để phân biệt biên nhận nội bộ với hóa đơn điện tử).
5. PAR-Q+ Collaboration, *The Physical Activity Readiness Questionnaire for Everyone (PAR-Q+)*, phiên bản 2024. Bản do City of Vancouver phát hành: https://vancouver.ca/files/cov/parq-plus.pdf. Bản 01/2022 của Brock University: https://brocku.ca/recreation-new/wp-content/uploads/sites/280/ParQ-Plus-Jan-2022-Fillable.pdf. Nguồn gốc: https://eparmedx.com.
6. National Strength and Conditioning Association (NSCA), *Personal Training Client Assessment Form*: https://dxpprod.nsca.com/contentassets/e89aee52590848eebf7cb3d7e4c11dca/pt_clientassessmentform.pdf.
7. National Federation of Professional Trainers (NFPT), *Fitness Assessments: How to Do Client Intake Sessions*: https://nfpt.com/fitness-assessments-how-to-do-client-intake-sessions/.
8. Pabau, *Fitness Assessment Form Template*: https://pabau.com/templates/fitness-assessment-form/.
9. Carepatron, *Fitness Assessment Form Sample*: https://carepatron.com/files/fitness-assessment-form-sample.pdf.
10. Radford University Recreation, *Fitness Assessment Results Form*: https://www.radford.edu/content/dam/departments/administrative/recreation/Fitness/Paperwork/9-AssessmentResultsForm.pdf.
11. Bệnh viện Đa khoa Tâm Anh, *Đo InBody: các chỉ số thành phần cơ thể*: https://tamanhhospital.vn/do-inbody/.
12. VnExpress, *Kiểm tra InBody để làm gì?*: https://vnexpress.net/kiem-tra-inbody-de-lam-gi-4797090.html.
13. Tài liệu tích hợp **payOS** (tạo/hủy VietQR, tra cứu đối soát, webhook HMAC-SHA256) và dịch vụ gửi Email (**Resend HTTP API** / **MailKit SMTP**, Phụ lục D).
14. U.S. Department of Health and Human Services (HHS), *Physical Activity Guidelines for Americans, 2nd Edition*: https://health.gov/sites/default/files/2019-09/Physical_Activity_Guidelines_2nd_edition.pdf.
15. Bộ **13 giáo trình huấn luyện chính thống** (nguồn tri thức ràng buộc cho AI gợi ý bài tập `UC49` qua Gemini File Search): 4 tài liệu nền tảng chung (HHS *Physical Activity Guidelines*, F-MARC *FIFA 11+ Warm-Up & Injury Prevention*, Special Olympics *Fit 5 Guide*, Special Olympics *School of Strength Coaches Playbook*) và 9 giáo trình theo môn (Ministry of AYUSH *Common Yoga Protocol*; FIBA/WABC *Basketball*; FIVB *Volleyball Level I & II*; Special Olympics *Swimming 2020, Powerlifting 2022, Badminton 2026, Table Tennis, Tennis*).

Tài liệu 5 đến 12 là căn cứ cho bộ chỉ số cơ thể và khai báo sức khỏe (FR-1.23, FR-1.24). Các đường dẫn và thông số được cập nhật ngày 14/12/2026.

## Tổng quát

Tài liệu được viết theo cấu trúc của IEEE 830 và chia thành các phần:

1. **Chương 1 – Giới thiệu:** mục đích, phạm vi, thuật ngữ, tài liệu tham khảo.
2. **Chương 2 – Các yêu cầu chức năng:**
    - Tác nhân và danh sách yêu cầu chức năng.
    - Biểu đồ use case và quy trình nghiệp vụ.
    - Đặc tả use case.
    - Quy tắc nghiệp vụ, phân quyền, vòng đời trạng thái, thông báo, nhật ký và tác vụ tự động.
3. **Chương 3 – Các yêu cầu phi chức năng:** giao diện, bảo mật, toàn vẹn dữ liệu, quyền riêng tư, tích hợp, cấu hình và ràng buộc.
4. **Phụ lục:**
    - A: ma trận truy vết đề bài.
    - B: danh mục cấu hình.
    - C: dữ liệu chính.
    - D: câu hỏi còn mở và trạng thái chốt.
    - E: giả định thiết kế.

Các yêu cầu được đánh mã để tham chiếu chéo:

- `FR-x.y`: yêu cầu chức năng thứ y của Flow x.
- `BR-n`: quy tắc nghiệp vụ.
- `NFR-n`: yêu cầu phi chức năng.
- `UCnn`: use case.

Mã đã cấp không đổi nghĩa giữa các phiên bản.
