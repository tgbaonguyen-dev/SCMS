# Các yêu cầu phi chức năng {#phi-chuc-nang}

## Giao diện người dùng

| Mã | Yêu cầu |
|---|---|
| NFR-8 | Giao diện dùng tiếng Việt. Ngày theo định dạng dd/mm/yyyy, tiền theo VND có dấu chấm phân cách hàng nghìn, giờ theo giờ Việt Nam |
| NFR-9 | Giao diện của Khách và Học viên dùng tốt trên điện thoại (màn hình rộng từ 360 px) và máy tính. Giao diện của Lễ tân, Huấn luyện viên, Quản lý tối ưu cho máy tính, vẫn dùng được trên máy tính bảng |
| NFR-10 | Giao diện quản trị (Lễ tân, Huấn luyện viên, Quản lý) dùng bố cục thanh menu bên trái, mỗi mục ứng với một nhóm chức năng mà vai trò và quyền cho phép. Chức năng không có quyền thì không hiển thị |
| NFR-11 | Lỗi nhập liệu hiển thị ngay tại trường bị lỗi. Thao tác không hoàn tác được (hủy lớp, hủy đăng ký đã trả, khóa tài khoản, hủy biên nhận) phải có bước xác nhận |
| NFR-12 | Màn hình thanh toán QR hiển thị đồng hồ đếm ngược, tự cập nhật khi thanh toán thành công mà người dùng không phải tải lại trang |

{{BANG:Yêu cầu về giao diện người dùng}}

## Bảo mật

| Mã | Yêu cầu |
|---|---|
| NFR-1 | Mật khẩu được băm bằng thuật toán chuyên dụng cho mật khẩu, không lưu dạng đọc được. Phân quyền theo quyền chi tiết gắn với vai trò (mục {{REF:phan-quyen}}). Mỗi người chỉ thấy dữ liệu được phép: Huấn luyện viên chỉ thấy lớp mình, Học viên chỉ thấy dữ liệu của mình |
| NFR-13 | Mọi giao tiếp giữa trình duyệt, ứng dụng và máy chủ dùng HTTPS |
| NFR-14 | Phiên đăng nhập có thời hạn và thu hồi được (đăng xuất, đổi mật khẩu, khóa tài khoản, đổi Email) |
| NFR-15 | Giới hạn tần suất cho đăng nhập, gửi OTP và webhook để chống dò mật khẩu và gửi OTP hàng loạt |
| NFR-16 | Mọi kiểm tra quyền và phạm vi được thực hiện ở máy chủ. Ẩn nút trên giao diện chỉ để thuận tiện, không thay cho kiểm tra quyền. Ảnh minh chứng chỉ được trả về khi người dùng có quyền xem chi tiết phiếu hỗ trợ. |

{{BANG:Yêu cầu về bảo mật}}

## Toàn vẹn dữ liệu và độ tin cậy

| Mã | Yêu cầu |
|---|---|
| NFR-2 | Đăng ký đồng thời không vượt sĩ số. Chống trùng phòng và trùng Huấn luyện viên ở mức cơ sở dữ liệu. Webhook thanh toán xử lý idempotent |
| NFR-3 | Nhật ký thao tác không sửa, không xóa được |
| NFR-17 | Số tiền lưu dạng số nguyên VND. Thời điểm lưu ở dạng UTC |
| NFR-18 | Lỗi khi gửi email không làm hỏng nghiệp vụ chính: thông báo được xếp hàng và gửi lại |

{{BANG:Yêu cầu về toàn vẹn dữ liệu và độ tin cậy}}

## Hiệu năng

| Mã | Yêu cầu |
|---|---|
| NFR-19 | Với 50 người dùng đồng thời trong môi trường demo, 95% yêu cầu thông thường phản hồi dưới 2 giây |
| NFR-20 | Trong vòng 10 giây kể từ khi nhận webhook hợp lệ của giao dịch mới đủ điều kiện hoàn tất, đơn được cập nhật sang "Đã thanh toán" (webhook gửi lại cùng giao dịch không tạo thêm khoản thu; giao dịch mới trả trùng xử lý theo FR-3.6(c)) |

{{BANG:Yêu cầu về hiệu năng}}

## Quyền riêng tư

| Mã | Yêu cầu |
|---|---|
| NFR-4 | Dữ liệu gửi cho AI được ẩn danh (không tên, SĐT, email) và chỉ dùng khi Học viên đã đồng ý |
| NFR-21 | Ghi chú chấn thương, khai báo sức khỏe và chỉ số cơ thể chỉ Học viên đó, Huấn luyện viên phụ trách (Huấn luyện viên dạy thay chỉ trong ngày dạy) và Quản lý xem được |
| NFR-22 | Hệ thống chỉ thu thập thông tin sức khỏe gồm mục tiêu tập luyện, ghi chú chấn thương, khai báo bệnh lý nền và chỉ số cơ thể, do Học viên hoặc Huấn luyện viên phụ trách nhập |

{{BANG:Yêu cầu về quyền riêng tư}}

## Tích hợp và cấu hình

| Mã | Yêu cầu |
|---|---|
| NFR-5 | Thanh toán, email và AI được tích hợp qua giao diện lập trình riêng, mỗi loại có bản giả lập để phát triển và kiểm thử. Thay nhà cung cấp không phải sửa nghiệp vụ |
| NFR-6 | Các giá trị ở Phụ lục B đổi được trong hệ thống mà không cần sửa mã nguồn |

{{BANG:Yêu cầu về tích hợp và cấu hình}}

## Ràng buộc

| Mã | Ràng buộc |
|---|---|
| NFR-7 | Phát triển cục bộ dùng Docker Compose cho PostgreSQL 17 (`compose.yaml`), còn Backend (.NET 10) và Frontend (Vite) chạy trực tiếp; triển khai production dạng single-container trên Railway (kèm volume bền vững cho ảnh tải lên & khóa DataProtection). Webhook payOS thật dùng địa chỉ HTTPS công khai |
| NFR-23 | Backend: ASP.NET Core 10 (.NET 10) Web API, EF Core, PostgreSQL 17, Hangfire, ClosedXML/QuestPDF. Frontend: React 19 + TypeScript + Vite + Tailwind CSS v4 giao tiếp qua REST API |
| NFR-24 | Người dùng cần thiết bị có kết nối Internet và trình duyệt hiện đại (Chrome, Edge, Firefox, Safari, hai phiên bản mới nhất). Thanh toán QR cần ứng dụng ngân hàng hỗ trợ VietQR |
| NFR-25 | Hệ thống phục vụ một trung tâm, một múi giờ (UTC+7), một đơn vị tiền tệ (VND) |

{{BANG:Ràng buộc}}
