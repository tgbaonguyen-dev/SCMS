# Phụ lục A – Ma trận truy vết đề bài {.appendix #phu-luc-a}

Mỗi dòng yêu cầu của đề bài được ánh xạ tới yêu cầu chức năng và use case.

| Vai trò | Yêu cầu của đề bài | Yêu cầu | Use case |
|---|---|---|---|
| Quản lý | Quản lý danh sách thành viên, huấn luyện viên và nhân viên | FR-1.7, FR-1.15, FR-1.19 | UC11, UC12, UC18 |
| Quản lý | Quản lý các lớp học, bộ môn, phòng tập và lịch hoạt động | FR-2.1–FR-2.9, FR-2.14–FR-2.16, FR-2.18, FR-2.19, FR-2.24 | UC20–UC26, UC30, UC32 |
| Quản lý | Phân công huấn luyện viên phụ trách từng lớp | FR-2.3, FR-2.20, FR-2.21 | UC23, UC31 |
| Quản lý | Xem báo cáo thành viên, đăng ký lớp, doanh thu theo thời gian | FR-3.11 | UC39 |
| Quản lý | Quản lý gói thành viên, học phí, thời hạn sử dụng | FR-1.9, FR-1.16, FR-2.3 | UC14, UC16, UC23 |
| Quản lý | Phân quyền truy cập hệ thống cho từng vai trò | FR-1.8 | UC13 |
| Quản lý | Xem lịch sử thao tác quan trọng | FR-3.12 | UC40 |
| Huấn luyện viên | Xem lịch dạy và danh sách học viên lớp phụ trách | FR-2.23 | UC34 |
| Huấn luyện viên | Xem thông tin cơ bản và mục tiêu tập luyện của học viên | FR-4.8, FR-1.23 | UC45, UC50 |
| Huấn luyện viên | Tạo kế hoạch tập luyện cho cá nhân hoặc cả lớp | FR-4.3–FR-4.5 | UC44 |
| Huấn luyện viên | Ghi nhận kết quả tập luyện sau mỗi buổi | FR-4.6 | UC43 |
| Huấn luyện viên | Đánh giá tiến độ và ghi nhận nhận xét | FR-4.7 | UC45 |
| Huấn luyện viên | Điểm danh học viên trong từng buổi | FR-4.1, FR-4.2 | UC42 |
| Huấn luyện viên | Gửi thông báo hoặc bài tập về nhà | FR-4.9 | UC46 |
| Huấn luyện viên | Dùng AI gợi ý bài tập theo mục tiêu, trình độ, lịch sử | FR-5.1–FR-5.8 | UC49 |
| Học viên | Đăng ký tài khoản và cập nhật thông tin cá nhân | FR-1.1–FR-1.6, FR-1.18, FR-1.21 | UC01–UC08 |
| Học viên | Xem gói thành viên và đăng ký, gia hạn gói | FR-1.10, FR-1.12, FR-1.20 | UC15, UC19 |
| Học viên | Xem danh sách lớp học và lịch học | FR-2.10, FR-2.13 | UC19, UC29 |
| Học viên | Đăng ký hoặc hủy đăng ký lớp | FR-2.11–FR-2.12 | UC27–UC28 |
| Học viên | Xem lịch tập cá nhân và thông tin huấn luyện viên | FR-2.13, FR-1.19 | UC29, UC19 |
| Học viên | Xem lịch sử điểm danh và kết quả tập luyện | FR-4.10 | UC47 |
| Học viên | Xem kế hoạch tập luyện và nhận xét của huấn luyện viên | FR-4.5, FR-4.10 | UC47 |
| Học viên | Hỏi AI về lịch tập, bài tập, dịch vụ (Flow 6) | Ngoài phạm vi | — |
| Học viên | Nhận thông báo về lịch học, thay đổi lịch, thời hạn gói | FR-1.13 (nhắc hạn gói), FR-2.17 (nhắc buổi học), mục {{REF:thong-bao}} (thay đổi lịch) | — |
| Lễ tân | Tìm kiếm và xem thông tin thành viên | FR-1.11 | UC10 |
| Lễ tân | Đăng ký thành viên mới tại quầy | FR-1.2 | UC09 |
| Lễ tân | Quản lý đăng ký, gia hạn gói thành viên | FR-1.10, FR-1.12, FR-1.16 | UC15, UC16 |
| Lễ tân | Kiểm tra trạng thái và thời hạn gói | FR-1.11 | UC10 |
| Lễ tân | Điểm danh thành viên khi đến trung tâm | FR-1.17 (ghi nhận lượt vào trung tâm) | UC10 |
| Lễ tân | Đăng ký lớp hoặc hỗ trợ hủy lớp cho thành viên | FR-2.11, FR-2.12 | UC27, UC28 |
| Lễ tân | Ghi nhận thanh toán và in, xuất hóa đơn | FR-3.3, FR-3.7, FR-3.8 | UC36, UC38 |
| Lễ tân | Tiếp nhận và ghi nhận yêu cầu hỗ trợ | FR-1.14 | UC17 |

{{BANG:Ma trận truy vết đề bài}}

Ghi chú: đề bài dùng chữ "hóa đơn". Trong tài liệu này là "biên nhận thanh toán", vì hệ thống không phát hành hóa đơn điện tử theo Nghị định 123/2020/NĐ-CP. Đề bài dùng chữ "trình độ". Trong tài liệu này là cấp độ của khóa học, vì hệ thống không theo dõi trình độ từng học viên.

# Phụ lục B – Danh mục cấu hình {.appendix #phu-luc-b}

Quy ước: mọi con số gắn với khóa cấu hình trong bảng này (và khi được nhắc lại ở các chương khác) là **giá trị mặc định**; hệ thống áp dụng giá trị đang cấu hình tại UC41 (các quy tắc cố định không gắn khóa cấu hình vẫn giữ nguyên).

| Nhóm | Cấu hình | Mặc định | Yêu cầu |
|---|---|---|---|
| Tài khoản | Thời hạn OTP | 5 phút | FR-1.3 |
| Tài khoản | Số lần nhập sai OTP tối đa | 5 | FR-1.3 |
| Tài khoản | Thời gian chờ gửi lại OTP | 60 giây | FR-1.3 |
| Tài khoản | Số lần sai mật khẩu trước khi tạm khóa (`auth.login_max_failed_attempts`) | 5 lần | FR-1.3 |
| Tài khoản | Thời gian tạm khóa khi sai mật khẩu (`auth.login_lockout_minutes`) | 15 phút | FR-1.3 |
| Gói | Trần tổng thời hạn gói còn lại khi mua | Mặc định 180 ngày, cho phép 30–730 ngày | BR-10 |
| Gói | Nhắc gói sắp hết hạn trước | 7 ngày | FR-1.13 |
| Thanh toán | Thời hạn đơn | 15 phút | BR-4 |
| Thanh toán | Chu kỳ đối soát | 5 phút | FR-3.5 |
| Lớp | Ngưỡng nhãn "Sắp đầy" | Còn ≤ 20% chỗ | FR-2.10 |
| Lớp | Nhắc buổi học trước | 2 giờ | FR-2.17 |
| Lớp | Cảnh báo thiếu sĩ số trước buổi đầu | 48 giờ | FR-2.22 |
| Lớp | Hạn chọn phương án khi lớp bị hủy | 7 ngày | BR-6 |
| Giờ quy định | Hủy cả lớp trước buổi đầu | 48 giờ | mục {{REF:gio-quy-dinh}} |
| Giờ quy định | Hủy, đổi giờ, đổi phòng một buổi trước khi bắt đầu | 12 giờ | mục {{REF:gio-quy-dinh}} |
| Giờ quy định | Số giờ tối thiểu trước buổi đầu để hủy lớp đã thanh toán được hoàn 100% (`policy.member_cancel_refund_hours`) | 24 giờ | BR-5, FR-2.12 |
| Đào tạo | Giờ chốt điểm danh và kết quả | 23:59 ngày diễn ra buổi | BR-12 |
| Đào tạo | Thời gian mở đánh giá lớp | 14 ngày | FR-4.12 |
| Đào tạo | Số lượt đánh giá tối thiểu để hiện điểm Huấn luyện viên | 3 | FR-1.19 |
| AI | Bật hoặc tắt chức năng gợi ý AI toàn trung tâm (`ai.enabled`) | `true` (Bật) | FR-5.6 |
| AI | Số lần gợi ý tối đa mỗi Huấn luyện viên mỗi ngày (`ai.daily_limit_per_coach`) | 20 lượt/ngày | FR-5.6 |
| AI | Tổng số lần gợi ý tối đa toàn trung tâm mỗi ngày (`ai.daily_limit_global`) | 100 lượt/ngày | FR-5.6 |
| Trung tâm | Giờ mở cửa theo thứ trong tuần (`center.opening_hours`) | 06:00–21:00 (T2–CN, ISO 8601) | FR-2.9 |

{{BANG:Danh mục cấu hình}}

# Phụ lục C – Dữ liệu chính {.appendix #phu-luc-c}

Danh sách thực thể ở mức nghiệp vụ. ERD chi tiết (46 bảng, 7 phân hệ, cột, khóa, ràng buộc) ở thư mục phiên bản mới nhất trong `docs/db/` (hiện là `docs/db/v1.9-2026-12-17/scms.dbml`), mở bằng dbdiagram.io.

| Nhóm | Thực thể | Mô tả |
|---|---|---|
| Tài khoản và phân quyền | `User`, `MemberProfile`, `CoachProfile` | Tài khoản, hồ sơ Học viên (kèm khai báo sức khỏe), hồ sơ Huấn luyện viên |
| | `Role`, `Permission`, `RolePermission` | Vai trò, danh mục quyền (vai trò được phép, quyền lõi, quyền cha), quyền đang bật |
| | `OtpCode`, `RefreshToken` | Mã OTP, phiên đăng nhập |
| Danh mục | `Sport`, `Course`, `CoachSport` | Môn học, khóa học và danh sách môn dạy chính và dạy thay được gán cho từng Huấn luyện viên |
| | `Room`, `RoomType`, `RoomSport`, `Equipment`, `EquipmentUnit`, `RoomEquipment` | Phòng (kèm danh sách ảnh), môn phù hợp của phòng, danh mục thiết bị, thiết bị theo phòng |
| Lịch | `Class`, `Session` | Lớp, buổi thường, bổ sung hoặc học bù. Buổi học bù tham chiếu buổi gốc đã hủy |
| | `RoomClosure`, `HolidayClosure` | Chặn phòng, ngày nghỉ. Giờ mở cửa lưu trong `SystemSetting` |
| Đăng ký | `Enrollment` | Đăng ký lớp |
| Gói và lượt vào | `MembershipPlan`, `Membership`, `MembershipAdjustment`, `CheckIn` | Danh mục gói, gói của Học viên, cộng bù ngày, lượt vào |
| Thanh toán | `Order`, `Payment`, `Invoice`, `RefundRecord` | Đơn, giao dịch, biên nhận, ghi nhận hoàn tiền |
| Đào tạo | `Attendance`, `SessionResult`, `BodyMeasurement` | Điểm danh, kết quả buổi (kèm các chỉ số), lịch sử chỉ số cơ thể |
| | `TrainingPlan`, `TrainingPlanVersion`, `ProgressNote` | Kế hoạch tập và phiên bản, nhận xét tiến độ |
| | `CoachMessage`, `CoachMessageRecipient`, `ClassReview` | Tin của Huấn luyện viên và người nhận, đánh giá lớp |
| AI | `AIRecommendation` | Lần gợi ý, ngữ cảnh đã ẩn danh, kết quả, trạng thái |
| Hỗ trợ | `SupportTicket`, `SupportTicketImage`, `SupportTicketReply` | Phiếu hỗ trợ và phản hồi |
| Hệ thống | `Notification`, `AuditLog`, `SystemSetting` | Thông báo trong ứng dụng, nhật ký, cấu hình (gửi email kèm thử lại chạy qua Hangfire) |

{{BANG:Danh sách thực thể chính}}

# Phụ lục D – Câu hỏi còn mở {.appendix #phu-luc-d}

| STT | Nội dung | Ghi chú |
|:-:|---|---|
| 1 | Nhà cung cấp VietQR có webhook | **Đã chốt & triển khai:** **payOS** (`PayOsGateway`, tạo/hủy QR, tra cứu đối soát và xác thực webhook HMAC-SHA256; có `FakePayOsGateway` khi kiểm thử) |
| 2 | Nhà cung cấp Email SMTP/API gửi OTP thật | **Đã chốt & triển khai:** **Resend HTTP API** (`ResendEmailSender`, dùng trên Railway) và **MailKit SMTP** (`SmtpEmailSender`), kèm chế độ `Pickup` / `Disabled` khi phát triển/kiểm thử, thử lại qua Hangfire |
| 3 | Nhà cung cấp và khóa API của LLM | **Đã chốt & triển khai:** **Gemini API** (`gemini-3.5-flash-lite` + File Search Store với **13 giáo trình PDF chính thống**); có `MockAiClient` dự phòng |
| 4 | Biểu đồ use case, biểu đồ hoạt động, biểu đồ trạng thái | Đang để chỗ trống, nhóm bổ sung sau |
| 5 | Các giả định thiết kế ở Phụ lục E | Cần nhóm duyệt. Giả định nào bị bác thì sửa use case tương ứng |

{{BANG:Câu hỏi còn mở}}

# Phụ lục E – Giả định thiết kế {.appendix #phu-luc-e}

Các chi tiết dưới đây SRS chưa quy định, được chọn khi đặc tả use case để mỗi use case đủ rõ cho thiết kế và kiểm thử. Mỗi giả định cần nhóm xác nhận. Giả định bị bác thì sửa use case tương ứng.

{{ASSUMPTIONS}}

{{BANG:Danh sách giả định thiết kế}}
