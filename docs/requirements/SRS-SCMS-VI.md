<div align="center">

# TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM
### (Software Requirements Specification – SRS)

<br>

## HỆ THỐNG QUẢN LÝ TRUNG TÂM THỂ THAO
### Sports Center Management System (SCMS / Kinetra)

<br>

**Phiên bản 0.9**

<br>

| | |
|---|---|
| Trường / Khoa | Đại học FPT (FPTU) |
| Môn học | SWP391 – Lớp 3W_SWP391_01 |
| Giảng viên hướng dẫn | longt5 |
| Nhóm thực hiện | Group 5 (G5-SCMS / Kinetra) |

**Thành viên nhóm**

| STT | Họ và tên | MSSV | Vai trò trong dự án |
|:-:|---|---|---|
| 1 | Nguyễn Trần Gia Bảo | SE183271 | Nhóm trưởng, Backend, Thiết kế DB & Figma |
| 2 | Nguyễn Huỳnh Đạt | | Backend (Xác thực, Thanh toán, Báo cáo, Tác vụ nền) |
| 3 | Trương Đặng Thảo My | | Frontend (Công khai, Xác thực, Cổng Học viên) |
| 4 | Lê Quang Hải | | Frontend (Lễ tân, Cổng HLV, Cổng Quản lý, SQA/E2E) |

<br>

TP. Hồ Chí Minh, tháng 12 năm 2026

</div>

<div style="page-break-after: always;"></div>

## Lịch sử phiên bản

| Phiên bản | Ngày | Người cập nhật | Nội dung thay đổi |
|---|---|---|---|
| 0.1 | 30/11/2026 | | Bản nháp đầu, tổng hợp từ các vòng làm rõ yêu cầu |
| 0.2 | 30/11/2026 | | Chốt gói thành viên, lớp, hàng chờ, thanh toán, hoàn tiền. Bỏ lộ trình và trình độ |
| 0.3 | 30/11/2026 | | Thêm khóa học và đề cương, đánh giá lớp, Quản lý xem hoạt động đào tạo |
| 0.4 | 30/11/2026 | | Đối chiếu đề bài: quản lý thành viên, lượt vào, đổi SĐT, dạy thay, biên nhận, hồ sơ Huấn luyện viên |
| 0.5 | 30/11/2026 | | Thông tin phòng, quản lý thiết bị, các quy tắc về sức chứa, ngày nghỉ, khóa Huấn luyện viên |
| 0.6 | 30/11/2026 | | Phân quyền theo quyền chi tiết (35 quyền) |
| 0.7 | 30/11/2026 | | Trình bày lại theo mẫu SRS chuẩn IEEE 830. Thêm tác nhân Khách, đổi mật khẩu, đăng xuất, hồ sơ Học viên chi tiết, quy tắc dữ liệu chung. Đặc tả đầy đủ 50 use case theo khuôn Basic, Alternative, Exception Flow. Bỏ hàng chờ. Bổ sung quy tắc khoản tiền bất thường (tiền về trễ, lệch tiền, trả trùng). Thêm Phụ lục E giả định thiết kế. Thêm chỉ số cơ thể và khai báo sức khỏe (UC50). Chốt Quản lý tự chọn phòng |
| 0.8 | 14/12/2026 | | Đồng bộ toàn bộ SRS theo bản triển khai thực tế (.NET 10, React 19, PostgreSQL 17, DB v1.5): chính sách hoàn tiền 24h khi hủy lớp (`BR-5`, `UC28`) và tra cứu lịch sử hoàn tiền (`GET /api/refunds`); ràng buộc giờ mở cửa & thời lượng buổi 30–240 phút; kiểm tra trước khi đăng ký lớp; nâng cấp AI lọc 3 chiều ẩn danh + giải thích đối tượng + 13 giáo trình PDF + `ai.enabled`/`ai.daily_limit_global`; chốt D04 (HLV chỉ xem lịch mình), D05 (Quản lý chỉ đọc chỉ số cơ thể), D06 (`UC49`), D07 (`UC17`), D16 (`UC46` chỉ thông báo ứng dụng); cập nhật tích hợp payOS, Resend/SMTP và 23 cấu hình hệ thống |
| 0.9 | 15/12/2026 | | Quản lý thành viên, gói nối tiếp, danh mục, môn dạy thay và lịch học. Xử lý lịch chặn trước khi lưu, thêm buổi bổ sung và học bù. DB v1.6 |

<div style="page-break-after: always;"></div>

## Mục lục

- [1 Giới thiệu](#gioi-thieu)
    - [1.1 Mục đích](#sec-1-1)
    - [1.2 Phạm vi](#pham-vi)
    - [1.3 Từ điển thuật ngữ](#sec-1-3)
    - [1.4 Tài liệu tham khảo](#sec-1-4)
    - [1.5 Tổng quát](#sec-1-5)
- [2 Các yêu cầu chức năng](#yeu-cau-chuc-nang)
    - [2.1 Các tác nhân](#tac-nhan)
    - [2.2 Các chức năng của hệ thống](#chuc-nang-he-thong)
        - [2.2.1 Flow 1: Tài khoản, gói thành viên và hỗ trợ](#flow-1)
        - [2.2.2 Flow 2: Môn học, khóa học, lớp, phòng và lịch](#flow-2)
        - [2.2.3 Flow 3: Thanh toán, biên nhận và báo cáo](#flow-3)
        - [2.2.4 Flow 4: Điểm danh, kế hoạch, kết quả và giao tiếp](#flow-4)
        - [2.2.5 Flow 5: AI gợi ý bài tập](#flow-5)
        - [2.2.6 Danh sách use case](#danh-sach-uc)
    - [2.3 Biểu đồ use case tổng quan](#uc-tong-quan)
    - [2.4 Biểu đồ use case phân rã](#uc-phan-ra)
        - [2.4.1 Phân rã use case "Khách" và "Học viên"](#sec-2-4-1)
        - [2.4.2 Phân rã use case "Lễ tân"](#sec-2-4-2)
        - [2.4.3 Phân rã use case "Huấn luyện viên"](#sec-2-4-3)
        - [2.4.4 Phân rã use case "Quản lý"](#sec-2-4-4)
    - [2.5 Quy trình nghiệp vụ](#quy-trinh)
        - [2.5.1 Quy trình đăng ký và kích hoạt tài khoản](#sec-2-5-1)
        - [2.5.2 Quy trình mua gói thành viên](#sec-2-5-2)
        - [2.5.3 Quy trình mở lớp và sinh lịch](#sec-2-5-3)
        - [2.5.4 Quy trình đăng ký lớp và thanh toán](#sec-2-5-4)
        - [2.5.5 Quy trình thanh toán QR và đối soát](#sec-2-5-5)
        - [2.5.6 Quy trình trung tâm hủy lớp](#sec-2-5-6)
        - [2.5.7 Quy trình buổi học: điểm danh, kết quả, nhận xét](#sec-2-5-7)
        - [2.5.8 Quy trình gợi ý bài tập bằng AI](#sec-2-5-8)
    - [2.6 Đặc tả use case](#dac-ta-uc)
        - [2.6.1 Quy ước đặc tả và quy tắc dữ liệu chung](#quy-tac-du-lieu)
        - [2.6.2 UC01 – Đăng ký tài khoản](#sec-2-6-2)
        - [2.6.3 UC02 – Kích hoạt tài khoản do Lễ tân tạo](#sec-2-6-3)
        - [2.6.4 UC03 – Đăng nhập](#sec-2-6-4)
        - [2.6.5 UC04 – Đăng xuất](#sec-2-6-5)
        - [2.6.6 UC05 – Quên mật khẩu](#sec-2-6-6)
        - [2.6.7 UC06 – Đổi mật khẩu](#sec-2-6-7)
        - [2.6.8 UC07 – Cập nhật hồ sơ cá nhân](#sec-2-6-8)
        - [2.6.9 UC08 – Đổi Email đăng nhập](#sec-2-6-9)
        - [2.6.10 UC09 – Đăng ký tài khoản hộ](#sec-2-6-10)
        - [2.6.11 UC10 – Tra cứu thành viên và ghi nhận lượt vào](#sec-2-6-11)
        - [2.6.12 UC11 – Quản lý thành viên](#sec-2-6-12)
        - [2.6.13 UC12 – Quản lý tài khoản nhân sự](#sec-2-6-13)
        - [2.6.14 UC13 – Phân quyền vai trò](#sec-2-6-14)
        - [2.6.15 UC14 – Quản lý danh mục gói thành viên](#sec-2-6-15)
        - [2.6.16 UC15 – Mua gói thành viên](#sec-2-6-16)
        - [2.6.17 UC16 – Cộng bù ngày gói](#sec-2-6-17)
        - [2.6.18 UC17 – Gửi và xử lý phiếu hỗ trợ](#sec-2-6-18)
        - [2.6.19 UC18 – Quản lý hồ sơ Huấn luyện viên](#sec-2-6-19)
        - [2.6.20 UC19 – Xem thông tin công khai](#sec-2-6-20)
        - [2.6.21 UC20 – Quản lý môn học](#sec-2-6-21)
        - [2.6.22 UC21 – Quản lý phòng và thiết bị](#sec-2-6-22)
        - [2.6.23 UC22 – Quản lý khóa học](#sec-2-6-23)
        - [2.6.24 UC23 – Tạo lớp và sinh lịch](#sec-2-6-24)
        - [2.6.25 UC24 – Mở đăng ký và cập nhật lớp](#sec-2-6-25)
        - [2.6.26 UC25 – Chặn phòng](#sec-2-6-26)
        - [2.6.27 UC26 – Quản lý ngày nghỉ lễ](#sec-2-6-27)
        - [2.6.28 UC27 – Đăng ký lớp](#sec-2-6-28)
        - [2.6.29 UC28 – Hủy đăng ký lớp](#sec-2-6-29)
        - [2.6.30 UC29 – Xem lịch học cá nhân](#sec-2-6-30)
        - [2.6.31 UC30 – Quản lý lịch từng buổi và học bù](#sec-2-6-31)
        - [2.6.32 UC31 – Đổi Huấn luyện viên và gán dạy thay](#sec-2-6-32)
        - [2.6.33 UC32 – Hủy cả lớp](#sec-2-6-33)
        - [2.6.34 UC33 – Chọn phương án khi lớp bị hủy](#sec-2-6-34)
        - [2.6.35 UC34 – Xem lịch dạy](#sec-2-6-35)
        - [2.6.36 UC35 – Thanh toán bằng QR](#sec-2-6-36)
        - [2.6.37 UC36 – Thu tiền mặt](#sec-2-6-37)
        - [2.6.38 UC37 – Xử lý thanh toán cần xử lý và hoàn tiền](#sec-2-6-38)
        - [2.6.39 UC38 – Xem và xuất biên nhận](#sec-2-6-39)
        - [2.6.40 UC39 – Xem báo cáo](#sec-2-6-40)
        - [2.6.41 UC40 – Xem nhật ký thao tác](#sec-2-6-41)
        - [2.6.42 UC41 – Cấu hình hệ thống](#sec-2-6-42)
        - [2.6.43 UC42 – Điểm danh buổi học](#sec-2-6-43)
        - [2.6.44 UC43 – Ghi kết quả buổi học](#sec-2-6-44)
        - [2.6.45 UC44 – Lập kế hoạch tập](#sec-2-6-45)
        - [2.6.46 UC45 – Viết nhận xét tiến độ](#sec-2-6-46)
        - [2.6.47 UC46 – Gửi thông báo, bài tập về nhà](#sec-2-6-47)
        - [2.6.48 UC47 – Xem lịch sử tập luyện](#sec-2-6-48)
        - [2.6.49 UC48 – Đánh giá lớp](#sec-2-6-49)
        - [2.6.50 UC49 – Gợi ý bài tập bằng AI](#sec-2-6-50)
        - [2.6.51 UC50 – Ghi nhận chỉ số cơ thể](#sec-2-6-51)
    - [2.7 Quy tắc nghiệp vụ](#quy-tac)
        - [2.7.1 Danh sách quy tắc](#sec-2-7-1)
        - [2.7.2 Giờ quy định cho thao tác của Quản lý](#gio-quy-dinh)
    - [2.8 Phân quyền](#phan-quyen)
        - [2.8.1 Cơ chế](#sec-2-8-1)
        - [2.8.2 Quyền cố định](#sec-2-8-2)
        - [2.8.3 Việc chỉ Quản lý làm](#sec-2-8-3)
        - [2.8.4 Danh mục quyền cấu hình được](#danh-muc-quyen)
    - [2.9 Vòng đời trạng thái](#vong-doi)
    - [2.10 Thông báo](#thong-bao)
    - [2.11 Nhật ký thao tác](#nhat-ky)
    - [2.12 Tác vụ tự động](#tac-vu-tu-dong)
- [3 Các yêu cầu phi chức năng](#phi-chuc-nang)
    - [3.1 Giao diện người dùng](#sec-3-1)
    - [3.2 Bảo mật](#sec-3-2)
    - [3.3 Toàn vẹn dữ liệu và độ tin cậy](#sec-3-3)
    - [3.4 Hiệu năng](#sec-3-4)
    - [3.5 Quyền riêng tư](#sec-3-5)
    - [3.6 Tích hợp và cấu hình](#sec-3-6)
    - [3.7 Ràng buộc](#sec-3-7)
- [Phụ lục A – Ma trận truy vết đề bài](#phu-luc-a)
- [Phụ lục B – Danh mục cấu hình](#phu-luc-b)
- [Phụ lục C – Dữ liệu chính](#phu-luc-c)
- [Phụ lục D – Câu hỏi còn mở](#phu-luc-d)
- [Phụ lục E – Giả định thiết kế](#phu-luc-e)

## Danh mục hình ảnh

- [Hình 2-1: Biểu đồ use case tổng quan](#figure-2-1)
- [Hình 2-2: Biểu đồ use case Khách và Học viên](#figure-2-2)
- [Hình 2-3: Biểu đồ use case Lễ tân](#figure-2-3)
- [Hình 2-4: Biểu đồ use case Huấn luyện viên](#figure-2-4)
- [Hình 2-5: Biểu đồ use case Quản lý](#figure-2-5)
- [Hình 2-6: Biểu đồ hoạt động đăng ký và kích hoạt tài khoản](#figure-2-6)
- [Hình 2-7: Biểu đồ hoạt động mua gói thành viên](#figure-2-7)
- [Hình 2-8: Biểu đồ hoạt động mở lớp và sinh lịch](#figure-2-8)
- [Hình 2-9: Biểu đồ hoạt động đăng ký lớp và thanh toán](#figure-2-9)
- [Hình 2-10: Biểu đồ thanh toán QR và đối soát](#figure-2-10)
- [Hình 2-11: Biểu đồ hoạt động trung tâm hủy lớp](#figure-2-11)
- [Hình 2-12: Biểu đồ hoạt động buổi học](#figure-2-12)
- [Hình 2-13: Biểu đồ hoạt động gợi ý bài tập bằng AI](#figure-2-13)
- [Hình 2-14: Biểu đồ trạng thái lớp, đăng ký và đơn thanh toán](#figure-2-14)

## Danh mục bảng biểu

- [Bảng 1-1: Phạm vi theo luồng chức năng](#table-1-1)
- [Bảng 1-2: Từ điển thuật ngữ](#table-1-2)
- [Bảng 2-1: Danh sách tác nhân](#table-2-1)
- [Bảng 2-2: Yêu cầu chức năng Flow 1](#table-2-2)
- [Bảng 2-3: Yêu cầu chức năng Flow 2](#table-2-3)
- [Bảng 2-4: Yêu cầu chức năng Flow 3](#table-2-4)
- [Bảng 2-5: Yêu cầu chức năng Flow 4](#table-2-5)
- [Bảng 2-6: Yêu cầu chức năng Flow 5](#table-2-6)
- [Bảng 2-7: Danh sách use case](#table-2-7)
- [Bảng 2-8: Quy tắc dữ liệu chung](#table-2-8)
- [Bảng 2-9: Đặc tả use case UC01 Đăng ký tài khoản](#table-2-9)
- [Bảng 2-10: Dữ liệu đầu vào UC01 Đăng ký tài khoản](#table-2-10)
- [Bảng 2-11: Đặc tả use case UC02 Kích hoạt tài khoản do Lễ tân tạo](#table-2-11)
- [Bảng 2-12: Dữ liệu đầu vào UC02 Kích hoạt tài khoản do Lễ tân tạo](#table-2-12)
- [Bảng 2-13: Đặc tả use case UC03 Đăng nhập](#table-2-13)
- [Bảng 2-14: Dữ liệu đầu vào UC03 Đăng nhập](#table-2-14)
- [Bảng 2-15: Đặc tả use case UC04 Đăng xuất](#table-2-15)
- [Bảng 2-16: Đặc tả use case UC05 Quên mật khẩu](#table-2-16)
- [Bảng 2-17: Dữ liệu đầu vào UC05 Quên mật khẩu](#table-2-17)
- [Bảng 2-18: Đặc tả use case UC06 Đổi mật khẩu](#table-2-18)
- [Bảng 2-19: Dữ liệu đầu vào UC06 Đổi mật khẩu](#table-2-19)
- [Bảng 2-20: Đặc tả use case UC07 Cập nhật hồ sơ cá nhân](#table-2-20)
- [Bảng 2-21: Dữ liệu đầu vào UC07 Cập nhật hồ sơ cá nhân](#table-2-21)
- [Bảng 2-22: Đặc tả use case UC08 Đổi Email đăng nhập](#table-2-22)
- [Bảng 2-23: Dữ liệu đầu vào UC08 Đổi Email đăng nhập](#table-2-23)
- [Bảng 2-24: Đặc tả use case UC09 Đăng ký tài khoản hộ](#table-2-24)
- [Bảng 2-25: Dữ liệu đầu vào UC09 Đăng ký tài khoản hộ](#table-2-25)
- [Bảng 2-26: Đặc tả use case UC10 Tra cứu thành viên và ghi nhận lượt vào](#table-2-26)
- [Bảng 2-27: Dữ liệu đầu vào UC10 Tra cứu thành viên và ghi nhận lượt vào](#table-2-27)
- [Bảng 2-28: Đặc tả use case UC11 Quản lý thành viên](#table-2-28)
- [Bảng 2-29: Dữ liệu đầu vào UC11 Quản lý thành viên](#table-2-29)
- [Bảng 2-30: Đặc tả use case UC12 Quản lý tài khoản nhân sự](#table-2-30)
- [Bảng 2-31: Dữ liệu đầu vào UC12 Quản lý tài khoản nhân sự](#table-2-31)
- [Bảng 2-32: Đặc tả use case UC13 Phân quyền vai trò](#table-2-32)
- [Bảng 2-33: Dữ liệu đầu vào UC13 Phân quyền vai trò](#table-2-33)
- [Bảng 2-34: Đặc tả use case UC14 Quản lý danh mục gói thành viên](#table-2-34)
- [Bảng 2-35: Dữ liệu đầu vào UC14 Quản lý danh mục gói thành viên](#table-2-35)
- [Bảng 2-36: Đặc tả use case UC15 Mua gói thành viên](#table-2-36)
- [Bảng 2-37: Dữ liệu đầu vào UC15 Mua gói thành viên](#table-2-37)
- [Bảng 2-38: Đặc tả use case UC16 Cộng bù ngày gói](#table-2-38)
- [Bảng 2-39: Dữ liệu đầu vào UC16 Cộng bù ngày gói](#table-2-39)
- [Bảng 2-40: Đặc tả use case UC17 Gửi và xử lý phiếu hỗ trợ](#table-2-40)
- [Bảng 2-41: Dữ liệu đầu vào UC17 Gửi và xử lý phiếu hỗ trợ](#table-2-41)
- [Bảng 2-42: Đặc tả use case UC18 Quản lý hồ sơ Huấn luyện viên](#table-2-42)
- [Bảng 2-43: Dữ liệu đầu vào UC18 Quản lý hồ sơ Huấn luyện viên](#table-2-43)
- [Bảng 2-44: Đặc tả use case UC19 Xem thông tin công khai](#table-2-44)
- [Bảng 2-45: Dữ liệu đầu vào UC19 Xem thông tin công khai](#table-2-45)
- [Bảng 2-46: Đặc tả use case UC20 Quản lý môn học](#table-2-46)
- [Bảng 2-47: Dữ liệu đầu vào UC20 Quản lý môn học](#table-2-47)
- [Bảng 2-48: Đặc tả use case UC21 Quản lý phòng và thiết bị](#table-2-48)
- [Bảng 2-49: Dữ liệu đầu vào UC21 Quản lý phòng và thiết bị](#table-2-49)
- [Bảng 2-50: Đặc tả use case UC22 Quản lý khóa học](#table-2-50)
- [Bảng 2-51: Dữ liệu đầu vào UC22 Quản lý khóa học](#table-2-51)
- [Bảng 2-52: Đặc tả use case UC23 Tạo lớp và sinh lịch](#table-2-52)
- [Bảng 2-53: Dữ liệu đầu vào UC23 Tạo lớp và sinh lịch](#table-2-53)
- [Bảng 2-54: Đặc tả use case UC24 Mở đăng ký và cập nhật lớp](#table-2-54)
- [Bảng 2-55: Dữ liệu đầu vào UC24 Mở đăng ký và cập nhật lớp](#table-2-55)
- [Bảng 2-56: Đặc tả use case UC25 Chặn phòng](#table-2-56)
- [Bảng 2-57: Dữ liệu đầu vào UC25 Chặn phòng](#table-2-57)
- [Bảng 2-58: Đặc tả use case UC26 Quản lý ngày nghỉ lễ](#table-2-58)
- [Bảng 2-59: Dữ liệu đầu vào UC26 Quản lý ngày nghỉ lễ](#table-2-59)
- [Bảng 2-60: Đặc tả use case UC27 Đăng ký lớp](#table-2-60)
- [Bảng 2-61: Dữ liệu đầu vào UC27 Đăng ký lớp](#table-2-61)
- [Bảng 2-62: Đặc tả use case UC28 Hủy đăng ký lớp](#table-2-62)
- [Bảng 2-63: Dữ liệu đầu vào UC28 Hủy đăng ký lớp](#table-2-63)
- [Bảng 2-64: Đặc tả use case UC29 Xem lịch học cá nhân](#table-2-64)
- [Bảng 2-65: Dữ liệu đầu vào UC29 Xem lịch học cá nhân](#table-2-65)
- [Bảng 2-66: Đặc tả use case UC30 Quản lý lịch từng buổi và học bù](#table-2-66)
- [Bảng 2-67: Dữ liệu đầu vào UC30 Quản lý lịch từng buổi và học bù](#table-2-67)
- [Bảng 2-68: Đặc tả use case UC31 Đổi Huấn luyện viên và gán dạy thay](#table-2-68)
- [Bảng 2-69: Dữ liệu đầu vào UC31 Đổi Huấn luyện viên và gán dạy thay](#table-2-69)
- [Bảng 2-70: Đặc tả use case UC32 Hủy cả lớp](#table-2-70)
- [Bảng 2-71: Dữ liệu đầu vào UC32 Hủy cả lớp](#table-2-71)
- [Bảng 2-72: Đặc tả use case UC33 Chọn phương án khi lớp bị hủy](#table-2-72)
- [Bảng 2-73: Dữ liệu đầu vào UC33 Chọn phương án khi lớp bị hủy](#table-2-73)
- [Bảng 2-74: Đặc tả use case UC34 Xem lịch dạy](#table-2-74)
- [Bảng 2-75: Dữ liệu đầu vào UC34 Xem lịch dạy](#table-2-75)
- [Bảng 2-76: Đặc tả use case UC35 Thanh toán bằng QR](#table-2-76)
- [Bảng 2-77: Dữ liệu đầu vào UC35 Thanh toán bằng QR](#table-2-77)
- [Bảng 2-78: Đặc tả use case UC36 Thu tiền mặt](#table-2-78)
- [Bảng 2-79: Dữ liệu đầu vào UC36 Thu tiền mặt](#table-2-79)
- [Bảng 2-80: Đặc tả use case UC37 Xử lý thanh toán cần xử lý và hoàn tiền](#table-2-80)
- [Bảng 2-81: Dữ liệu đầu vào UC37 Xử lý thanh toán cần xử lý và hoàn tiền](#table-2-81)
- [Bảng 2-82: Đặc tả use case UC38 Xem và xuất biên nhận](#table-2-82)
- [Bảng 2-83: Dữ liệu đầu vào UC38 Xem và xuất biên nhận](#table-2-83)
- [Bảng 2-84: Đặc tả use case UC39 Xem báo cáo](#table-2-84)
- [Bảng 2-85: Dữ liệu đầu vào UC39 Xem báo cáo](#table-2-85)
- [Bảng 2-86: Đặc tả use case UC40 Xem nhật ký thao tác](#table-2-86)
- [Bảng 2-87: Dữ liệu đầu vào UC40 Xem nhật ký thao tác](#table-2-87)
- [Bảng 2-88: Đặc tả use case UC41 Cấu hình hệ thống](#table-2-88)
- [Bảng 2-89: Dữ liệu đầu vào UC41 Cấu hình hệ thống](#table-2-89)
- [Bảng 2-90: Đặc tả use case UC42 Điểm danh buổi học](#table-2-90)
- [Bảng 2-91: Dữ liệu đầu vào UC42 Điểm danh buổi học](#table-2-91)
- [Bảng 2-92: Đặc tả use case UC43 Ghi kết quả buổi học](#table-2-92)
- [Bảng 2-93: Dữ liệu đầu vào UC43 Ghi kết quả buổi học](#table-2-93)
- [Bảng 2-94: Đặc tả use case UC44 Lập kế hoạch tập](#table-2-94)
- [Bảng 2-95: Dữ liệu đầu vào UC44 Lập kế hoạch tập](#table-2-95)
- [Bảng 2-96: Đặc tả use case UC45 Viết nhận xét tiến độ](#table-2-96)
- [Bảng 2-97: Dữ liệu đầu vào UC45 Viết nhận xét tiến độ](#table-2-97)
- [Bảng 2-98: Đặc tả use case UC46 Gửi thông báo, bài tập về nhà](#table-2-98)
- [Bảng 2-99: Dữ liệu đầu vào UC46 Gửi thông báo, bài tập về nhà](#table-2-99)
- [Bảng 2-100: Đặc tả use case UC47 Xem lịch sử tập luyện](#table-2-100)
- [Bảng 2-101: Dữ liệu đầu vào UC47 Xem lịch sử tập luyện](#table-2-101)
- [Bảng 2-102: Đặc tả use case UC48 Đánh giá lớp](#table-2-102)
- [Bảng 2-103: Dữ liệu đầu vào UC48 Đánh giá lớp](#table-2-103)
- [Bảng 2-104: Đặc tả use case UC49 Gợi ý bài tập bằng AI](#table-2-104)
- [Bảng 2-105: Dữ liệu đầu vào UC49 Gợi ý bài tập bằng AI](#table-2-105)
- [Bảng 2-106: Đặc tả use case UC50 Ghi nhận chỉ số cơ thể](#table-2-106)
- [Bảng 2-107: Dữ liệu đầu vào UC50 Ghi nhận chỉ số cơ thể](#table-2-107)
- [Bảng 2-108: Danh sách quy tắc nghiệp vụ](#table-2-108)
- [Bảng 2-109: Giờ quy định cho thao tác của Quản lý](#table-2-109)
- [Bảng 2-110: Quyền cố định theo vai trò](#table-2-110)
- [Bảng 2-111: Danh mục quyền cấu hình được](#table-2-111)
- [Bảng 2-112: Vòng đời trạng thái](#table-2-112)
- [Bảng 2-113: Danh sách thông báo](#table-2-113)
- [Bảng 2-114: Phạm vi nhật ký thao tác](#table-2-114)
- [Bảng 2-115: Danh sách tác vụ tự động](#table-2-115)
- [Bảng 3-1: Yêu cầu về giao diện người dùng](#table-3-1)
- [Bảng 3-2: Yêu cầu về bảo mật](#table-3-2)
- [Bảng 3-3: Yêu cầu về toàn vẹn dữ liệu và độ tin cậy](#table-3-3)
- [Bảng 3-4: Yêu cầu về hiệu năng](#table-3-4)
- [Bảng 3-5: Yêu cầu về quyền riêng tư](#table-3-5)
- [Bảng 3-6: Yêu cầu về tích hợp và cấu hình](#table-3-6)
- [Bảng 3-7: Ràng buộc](#table-3-7)
- [Bảng A-1: Ma trận truy vết đề bài](#table-A-1)
- [Bảng B-1: Danh mục cấu hình](#table-B-1)
- [Bảng C-1: Danh sách thực thể chính](#table-C-1)
- [Bảng D-1: Câu hỏi còn mở](#table-D-1)
- [Bảng E-1: Danh sách giả định thiết kế](#table-E-1)

<div style="page-break-after: always;"></div>

<a id="gioi-thieu"></a>

# 1 Giới thiệu

<a id="sec-1-1"></a>

## 1.1 Mục đích

Tài liệu đặc tả đầy đủ các yêu cầu của Hệ thống Quản lý Trung tâm Thể thao (SCMS): thành viên và gói thành viên, khóa học và lớp, phòng và lịch, thanh toán, theo dõi tập luyện, giao tiếp giữa huấn luyện viên và học viên, hỗ trợ khách hàng và gợi ý bài tập bằng AI.

Tài liệu là căn cứ chung cho các công việc sau:

- Thiết kế cơ sở dữ liệu, API và giao diện.
- Lập trình backend và frontend.
- Xây dựng kịch bản kiểm thử và nghiệm thu.

Người đọc gồm nhóm phát triển, người kiểm thử và giảng viên hướng dẫn.

<a id="pham-vi"></a>

## 1.2 Phạm vi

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

<a id="table-1-1"></a>

*Bảng 1-1: Phạm vi theo luồng chức năng*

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

<a id="sec-1-3"></a>

## 1.3 Từ điển thuật ngữ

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
| Khóa học | Mẫu do Quản lý soạn: môn, cấp độ, số buổi chuẩn, sĩ số tối thiểu, mục tiêu đầu ra, đề cương |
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

<a id="table-1-2"></a>

*Bảng 1-2: Từ điển thuật ngữ*

<a id="sec-1-4"></a>

## 1.4 Tài liệu tham khảo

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

<a id="sec-1-5"></a>

## 1.5 Tổng quát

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

<a id="yeu-cau-chuc-nang"></a>

# 2 Các yêu cầu chức năng

<a id="tac-nhan"></a>

## 2.1 Các tác nhân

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
| Bộ lập lịch | Hệ thống | Chạy các tác vụ tự động theo thời gian (mục <a href="#tac-vu-tu-dong">2.12</a>) |

<a id="table-2-1"></a>

*Bảng 2-1: Danh sách tác nhân*

<a id="chuc-nang-he-thong"></a>

## 2.2 Các chức năng của hệ thống

Mục này liệt kê toàn bộ yêu cầu chức năng theo từng Flow. Đặc tả chi tiết nằm ở các use case (mục <a href="#dac-ta-uc">2.6</a>). Quy tắc nghiệp vụ dùng chung nằm ở mục <a href="#quy-tac">2.7</a>.

<a id="flow-1"></a>

### 2.2.1 Flow 1: Tài khoản, gói thành viên và hỗ trợ

| Mã | Yêu cầu |
|---|---|
| FR-1.1 | Học viên tự đăng ký bằng **Email** (định danh duy nhất, không phân biệt hoa thường), xác minh bằng **OTP qua Email**, có thể khai báo sức khỏe rồi đặt mật khẩu |
| FR-1.2 | Lễ tân đăng ký hộ khách bằng Email. Hệ thống gửi **email hướng dẫn kích hoạt** để khách chủ động mở liên kết, yêu cầu OTP qua Email và tự đặt mật khẩu (UC02). Tài khoản chưa kích hoạt không đăng nhập được, nhưng vẫn mua gói và đăng ký lớp tại quầy được |
| FR-1.3 | Đăng nhập bằng Email và mật khẩu. OTP gồm 6 chữ số, gửi qua Email, dùng cho đăng ký, kích hoạt, quên mật khẩu và đổi Email. OTP hết hạn sau 5 phút (mặc định), nhập sai đến lần thứ 5 (theo cấu hình, mặc định 5 lần) thì mã bị hủy. Gửi lại OTP sau ít nhất 60 giây. Đăng nhập sai mật khẩu 5 lần liên tiếp (mặc định) thì tạm khóa đăng nhập 15 phút |
| FR-1.4 | Số điện thoại (SĐT) là thông tin liên hệ **tùy chọn** (không bắt buộc, không dùng để đăng nhập hay gửi SMS) |
| FR-1.5 | Học viên cập nhật hồ sơ: họ tên, ngày sinh, giới tính, số điện thoại (tùy chọn), ảnh, **mục tiêu tập luyện**, ghi chú chấn thương, người liên hệ khẩn cấp. Người dưới 16 tuổi bắt buộc có người liên hệ khẩn cấp |
| FR-1.6 | Học viên đồng ý (ô tick) cho phép dùng dữ liệu tập luyện đã ẩn danh cho gợi ý AI. Đổi được trong hồ sơ |
| FR-1.7 | Quản lý tạo, khóa, mở khóa tài khoản Huấn luyện viên, Lễ tân, Quản lý. Tài khoản mới có mật khẩu tạm, bắt đổi ở lần đăng nhập đầu. Quản lý đầu tiên được tạo sẵn bằng dữ liệu khởi tạo. Không ai tự khóa được tài khoản của mình, hệ thống luôn còn ít nhất một Quản lý hoạt động. Không khóa được Huấn luyện viên còn buổi chưa diễn ra: hệ thống liệt kê các buổi đó để Quản lý đổi Huấn luyện viên (FR-2.20, FR-2.21) trước |
| FR-1.8 | Quản lý **phân quyền** cho Huấn luyện viên và Lễ tân: bật hoặc tắt từng quyền trong danh mục (mục <a href="#danh-muc-quyen">2.8.4</a>), có quyền lõi, quyền phụ thuộc và khôi phục mặc định |
| FR-1.9 | Quản lý tạo và cập nhật danh mục gói thành viên: tên, giá, thời hạn (số ngày), mô tả, trạng thái đang bán |
| FR-1.10 | Học viên hoặc Lễ tân mua gói. Gói bán **theo thời hạn**, trả bằng QR hoặc tiền mặt |
| FR-1.11 | Lễ tân tra cứu thành viên theo Email, SĐT, họ tên hoặc mã thành viên: thông tin, gói hiện tại, ngày hết hạn, các lớp đang học |
| FR-1.12 | Mỗi Học viên có tối đa một gói đang hiệu lực. Mua thêm khi còn hạn thì gói mới ở trạng thái "Chờ hiệu lực" và **nối tiếp** ngay sau ngày hết hạn của gói cũ. Khi **xét mua gói mới**, tổng thời gian từ hôm nay đến ngày hết hạn cuối cùng không vượt trần cấu hình, mặc định **180 ngày** (BR-10; ngoại lệ cộng bù ngày tại FR-1.16 và không xét lại khi đơn gói thanh toán muộn tự hoàn tất tại FR-3.6). Không tự gia hạn |
| FR-1.13 | Nhắc gói sắp hết hạn một lần, trước **7 ngày**, qua email và thông báo trong ứng dụng. Không nhắc nếu Học viên đã có gói nối tiếp |
| FR-1.14 | **Phiếu hỗ trợ:** Học viên tạo trong ứng dụng hoặc Lễ tân tạo hộ. Phiếu có tiêu đề, nội dung, loại (Thanh toán, Lớp học, Tài khoản, Cơ sở vật chất, Khác). Loại Cơ sở vật chất dùng để **báo hỏng thiết bị** (chọn phòng và thiết bị), Huấn luyện viên và Lễ tân đều tạo được. Lễ tân hoặc Quản lý xử lý, ghi phản hồi, đổi trạng thái. Học viên xem phiếu của mình |
| FR-1.15 | Quản lý **quản lý thành viên**: xem danh sách (lọc theo trạng thái gói, lớp đang học), sửa hồ sơ, **khóa hoặc mở khóa** tài khoản Học viên kèm lý do. Lễ tân làm được nếu có quyền `member.edit`, `member.lock`. Học viên bị khóa không đăng nhập được, gói và lớp đã trả vẫn giữ nguyên |
| FR-1.16 | **Cộng bù ngày gói:** Quản lý (hoặc Lễ tân có quyền `membership.adjust`) cộng N ngày vào hạn gói, bắt buộc nhập lý do. Được vượt trần cấu hình. Ghi nhật ký |
| FR-1.17 | **Ghi nhận lượt vào:** trên màn hình tra cứu (FR-1.11), Lễ tân bấm "Ghi nhận lượt vào". Hệ thống lưu thời điểm và người ghi, hiển thị trạng thái gói để Lễ tân tự quyết định. Không chặn, không ghi giờ ra (BR-13) |
| FR-1.18 | **Đổi Email đăng nhập:** Học viên tự đổi bằng mật khẩu hiện tại và OTP gửi tới **Email mới**. Mất Email cũ thì Lễ tân đổi hộ tại quầy sau khi kiểm tra giấy tờ. Lễ tân cũng sửa được Email của tài khoản Chưa kích hoạt (nhập nhầm khi đăng ký hộ), có OTP tới Email mới. Email mới phải chưa được dùng. Ghi nhật ký |
| FR-1.19 | **Hồ sơ Huấn luyện viên công khai:** ảnh, giới thiệu ngắn, số năm kinh nghiệm, chuyên môn, chứng chỉ. Chỉ Quản lý được sửa trong Quản lý nhân sự. Hiện điểm đánh giá trung bình (FR-4.12) khi có ít nhất 3 lượt đánh giá |
| FR-1.20 | **Khách** (chưa đăng nhập) xem được danh sách lớp đang mở (kèm lọc theo môn, khóa học, cấp độ, ngày; khóa chưa có lớp mở không hiển thị ở danh sách lớp công khai), gói thành viên, hồ sơ Huấn luyện viên, giờ mở cửa. Muốn mua gói hoặc đăng ký lớp phải đăng nhập |
| FR-1.21 | **Đổi mật khẩu:** người dùng đã đăng nhập nhập mật khẩu cũ và mật khẩu mới. Đổi xong thì các phiên đăng nhập khác bị thu hồi |
| FR-1.22 | **Đăng xuất:** thu hồi phiên đăng nhập hiện tại |
| FR-1.23 | **Chỉ số cơ thể:** lưu lịch sử đo theo ngày. **Mọi chỉ số đều không bắt buộc**, mỗi lần đo cần ít nhất một chỉ số. Nhóm cơ bản: cân nặng, chiều cao. Nhóm thành phần cơ thể (khi đo bằng máy như InBody): % mỡ cơ thể, khối lượng cơ xương, mức mỡ nội tạng, chuyển hóa cơ bản (BMR). Nhóm vòng đo: eo, hông, ngực, bắp tay, đùi. Nhóm sinh hiệu: nhịp tim lúc nghỉ, huyết áp. Kèm phương pháp đo và ghi chú. Hệ thống tự tính BMI (khi có cân nặng và chiều cao) và tỷ lệ eo/hông (khi có cả hai vòng). Học viên tự nhập; Huấn luyện viên phụ trách nhập được cho học viên lớp mình (quyền `health.record`). Mỗi lần đo ghi người nhập; chỉ chính người nhập được sửa hoặc xóa trong 24 giờ. **Quản lý chỉ xem (không tạo/sửa/xóa)**; Lễ tân không xem và không nhập. Học viên xem lịch sử và biểu đồ theo thời gian |
| FR-1.24 | **Khai báo sức khỏe** (dựa trên bộ câu hỏi PAR-Q+, **không bắt buộc**): sau khi xác minh OTP đăng ký hoặc trong hồ sơ, Học viên trả lời Có/Không cho các câu: bệnh tim hoặc huyết áp cao; đau ngực khi nghỉ, sinh hoạt hoặc tập; chóng mặt mất thăng bằng hoặc ngất trong 12 tháng qua; bệnh mạn tính khác (hen suyễn, tiểu đường…); đang dùng thuốc điều trị bệnh mạn tính; vấn đề xương, khớp, cột sống; bác sĩ khuyên chỉ tập khi có giám sát y tế; đang mang thai hoặc mới sinh; phẫu thuật trong 6 tháng gần đây. Kèm ghi chú. Có ít nhất một câu Có thì Huấn luyện viên phụ trách thấy cảnh báo trên danh sách học viên, và Học viên được khuyến nghị hỏi ý kiến bác sĩ. Hệ thống không chặn đăng ký lớp |

<a id="table-2-2"></a>

*Bảng 2-2: Yêu cầu chức năng Flow 1*

<a id="flow-2"></a>

### 2.2.2 Flow 2: Môn học, khóa học, lớp, phòng và lịch

| Mã | Yêu cầu |
|---|---|
| FR-2.1 | Quản lý tạo và cập nhật **môn học** (danh mục cố định) |
| FR-2.2 | Quản lý tạo và cập nhật **phòng**: tên, loại, **sức chứa**, diện tích (m²), vị trí, mô tả, ảnh, **danh sách môn phù hợp**, trạng thái `Hoạt động` hoặc `Ngừng sử dụng`. Phòng ngừng sử dụng không chọn được cho lớp hoặc buổi mới |
| FR-2.3 | Quản lý tạo **lớp** từ một khóa học: Huấn luyện viên, sĩ số, học phí bắt buộc nhập (0 nếu miễn phí), ngày bắt đầu (sau ngày hiện tại), quy tắc lặp (thời lượng mỗi buổi từ **30–240 phút**, nằm trong giờ mở cửa trung tâm), phòng. **Quản lý chọn phòng** kèm xem lịch phòng bận 7 ngày tới. Hệ thống chỉ hiện các phòng Hoạt động và phù hợp môn (BR-15), kiểm tra sức chứa (BR-14), giờ mở cửa và xung đột lịch, không tự chọn hay xếp hạng phòng. Chỉ Quản lý đặt giá |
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
| FR-2.20 | **Đổi Huấn luyện viên của cả lớp:** Quản lý gán Huấn luyện viên khác cho mọi buổi chưa diễn ra. Kiểm tra trùng lịch Huấn luyện viên, thông báo học viên, ghi nhật ký. Không bị giới hạn giờ quy định |
| FR-2.21 | **Dạy thay một buổi:** Quản lý chỉ gán dạy thay cho Huấn luyện viên Hoạt động đã được gán bộ môn của lớp tại UC12, kể cả khi thêm buổi học bù hoặc bổ sung. Huấn luyện viên dạy thay điểm danh và ghi kết quả cho buổi đó. Kiểm tra trùng lịch, thông báo học viên, ghi nhật ký. Không bị giới hạn giờ quy định |
| FR-2.22 | **Cảnh báo thiếu sĩ số:** nếu khóa có sĩ số tối thiểu và trước buổi đầu theo cấu hình (`class.min_capacity_warning_hours`, mặc định 48 giờ) lớp chưa đủ học viên có đăng ký ở trạng thái `Đã đăng ký` (kể cả lớp miễn phí 0đ), hệ thống cảnh báo Quản lý. Quản lý tự quyết định hủy hoặc vẫn mở |
| FR-2.23 | Huấn luyện viên luôn chỉ xem **lịch dạy** của chính mình (gồm buổi dạy thay) và danh sách học viên có đăng ký ở trạng thái `Đã đăng ký` (kể cả lớp miễn phí 0đ) của từng lớp mình phụ trách (không xem lịch hay danh sách học viên lớp do Huấn luyện viên khác dạy) |
| FR-2.24 | **Thiết bị:** Quản lý tạo, cập nhật và xóa mềm danh mục thiết bị (tên, nhóm cố định theo UC21, đơn vị; chỉ cho xóa mềm khi thiết bị không còn gán phòng nào và chưa có phiếu báo hỏng liên quan, ghi nhật ký) và quản lý số lượng theo phòng: số lượng tổng và số đang hỏng. Mọi vai trò xem được thiết bị của phòng. Báo hỏng qua phiếu hỗ trợ (FR-1.14). Hỏng cần sửa lâu thì Quản lý chặn phòng loại Bảo trì (FR-2.6) |

<a id="table-2-3"></a>

*Bảng 2-3: Yêu cầu chức năng Flow 2*

<a id="flow-3"></a>

### 2.2.3 Flow 3: Thanh toán, biên nhận và báo cáo

| Mã | Yêu cầu |
|---|---|
| FR-3.1 | Mua gói hoặc đăng ký lớp có giá thì tạo **đơn** "Chờ thanh toán" kèm QR. Đơn thường có hạn **15 phút**, hiển thị rõ hạn, **không có nút làm mới**. Hết hạn thì đơn chuyển "Hết hạn", QR bị hủy ở phía dịch vụ thanh toán, chỗ được nhả. Mỗi tài khoản Học viên tự thanh toán được cấp tối đa 3 mã mới trong 15 phút gần nhất, kể cả mã của đơn đã hủy. Khi vượt hạn mức, tài khoản phải chờ ít nhất 5 phút như quy định tại UC35 |
| FR-3.2 | Thanh toán bằng **QR VietQR**. Khách trả xong thì đơn **tự chuyển** "Đã thanh toán" qua webhook, không cần Lễ tân xác nhận |
| FR-3.3 | Lễ tân tạo QR cho khách quét hoặc ghi nhận thanh toán **tiền mặt** tại quầy |
| FR-3.4 | Webhook phải kiểm tra chữ ký và xử lý idempotent (một giao dịch chỉ được ghi nhận một lần) |
| FR-3.5 | **Đối soát:** tác vụ định kỳ (5 phút) hỏi lại dịch vụ thanh toán cho các đơn đã quá hạn mà chưa nhận webhook. Dịch vụ báo đã trả thì xử lý như webhook. Nhà cung cấp không có API tra cứu thì chỉ đánh dấu hết hạn |
| FR-3.6 | **Khoản tiền bất thường.** (a) Tiền về sau khi đơn hết hạn: gói thành viên tự hoàn tất (tính lại ngày theo chuỗi gói lúc nhận tiền, không kiểm tra lại trần cấu hình); đơn lớp tự hoàn tất nếu lớp vẫn đang `Mở đăng ký` (chưa khai giảng, còn buổi hoạt động), còn chỗ và không trùng giờ/môn (BR-2, BR-9). (b) Lớp đã hết chỗ, đã khai giảng (`Đang diễn ra`), đơn đã bị hủy (Học viên hủy hay lớp bị hủy), hoặc số tiền nhận không khớp đơn: đơn chuyển **"Chờ đối soát"**. Đăng ký kèm theo vẫn hết hạn và nhả chỗ như bình thường. (c) Đơn đã thanh toán mà nhận thêm một giao dịch khác (trả trùng): đơn giữ nguyên, giao dịch được đánh dấu **"Trả trùng"** và vào danh sách cần xử lý. Lễ tân hoặc Quản lý xử lý đơn Chờ đối soát bằng chấp nhận và hoàn tất đơn (khi gói hoặc lớp còn áp dụng được), chuyển sang lớp khác (chỉ cho đơn lớp), hoặc hoàn tiền ngoài hệ thống; riêng giao dịch Trả trùng chỉ xử lý bằng hoàn tiền ngoài hệ thống. Ghi kết quả, mã tham chiếu và ghi nhật ký |
| FR-3.7 | Thanh toán thành công thì hệ thống phát hành **biên nhận thanh toán**. Lễ tân in hoặc xuất PDF, Học viên xem của mình |
| FR-3.8 | Biên nhận đã phát hành không sửa, không xóa. Chỉ hủy hoặc điều chỉnh kèm lý do và ghi nhật ký |
| FR-3.9 | Lớp có giá bằng 0 thì đăng ký thành công ngay, không tạo đơn |
| FR-3.10 | Hoàn tiền (khi trung tâm hủy lớp theo BR-6, Học viên hủy lớp đã thanh toán trước mốc `policy.member_cancel_refund_hours` mặc định 24 giờ theo BR-5, hoặc đơn "Chờ đối soát"/trả trùng theo FR-3.6): chuyển khoản **ngoài hệ thống** toàn bộ số tiền đủ điều kiện hoàn của mục (bằng tổng khoản thực nhận hợp lệ; riêng đăng ký đã chuyển lớp áp trần theo giá lớp đích BR-6, lớp miễn phí 0đ không hoàn), hệ thống ghi nhận "Đã hoàn" kèm ngày chuyển khoản, mã tham chiếu và ghi chú (không hoàn một phần). Hỗ trợ tra cứu lịch sử các khoản đã hoàn (`GET /api/refunds`) lọc theo ngày và loại nguồn |
| FR-3.11 | **Báo cáo** cho Quản lý, lọc theo khoảng ngày (tối đa 366 ngày), xuất Excel hoặc PDF: **Thành viên** (mới, gói đang hiệu lực, sắp hết hạn theo `membership.expiry_reminder_days`, lượt vào), **Lớp** (môn, HLV, tỷ lệ lấp đầy, lớp ít người, số buổi chuẩn, thực tế không tính buổi hủy, đã học, buổi chưa ghi kết quả, điểm đánh giá), **Doanh thu** (theo ngày/tháng gồm gộp/đã hoàn/ròng, theo loại đơn, theo phương thức, theo từng gói thành viên kèm lượt gia hạn, theo từng môn học, tiền mặt theo người thu theo ngày), **Điểm danh** (môn, HLV, tỷ lệ có mặt theo lớp). Kèm màn hình tổng quan cho phép xem danh sách gói đang hiệu lực, số gói mua trong tháng kể cả gói chờ hiệu lực và báo cáo chốt quỹ tiền mặt trong ngày của Lễ tân (đầy đủ học viên, nội dung, mã biên nhận, ghi chú thu) |
| FR-3.12 | **Nhật ký thao tác** chỉ thêm, chỉ Quản lý xem (mục <a href="#nhat-ky">2.11</a>) |

<a id="table-2-4"></a>

*Bảng 2-4: Yêu cầu chức năng Flow 3*

<a id="flow-4"></a>

### 2.2.4 Flow 4: Điểm danh, kế hoạch, kết quả và giao tiếp

| Mã | Yêu cầu |
|---|---|
| FR-4.1 | **Điểm danh từng buổi:** Có mặt, Đi trễ, Vắng. Huấn luyện viên (hoặc Huấn luyện viên dạy thay) ghi, Lễ tân ghi hộ được. Chỉ học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ) có trong danh sách. Ghi hoặc sửa từ lúc buổi bắt đầu đến **23:59 ngày diễn ra buổi** (BR-12). Quá hạn thì chỉ Quản lý sửa, ghi nhật ký |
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
| FR-4.12 | **Đánh giá lớp:** khi lớp `Kết thúc`, mỗi học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ) được đánh giá một lần: sao cho lớp (1–5), sao cho Huấn luyện viên (1–5), nhận xét tùy chọn. Huấn luyện viên được chấm là Huấn luyện viên phụ trách lúc lớp kết thúc. Mở trong **14 ngày**, nhắc một lần. Quản lý xem chi tiết; Huấn luyện viên chỉ xem điểm trung bình lớp mình và nhận xét ẩn danh khi đạt ngưỡng tối thiểu (`training.coach_rating_min_reviews`, mặc định 3 lượt) |

<a id="table-2-5"></a>

*Bảng 2-5: Yêu cầu chức năng Flow 4*

<a id="flow-5"></a>

### 2.2.5 Flow 5: AI gợi ý bài tập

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

<a id="table-2-6"></a>

*Bảng 2-6: Yêu cầu chức năng Flow 5*

<a id="danh-sach-uc"></a>

### 2.2.6 Danh sách use case

Mọi use case đều được đặc tả đầy đủ ở mục <a href="#dac-ta-uc">2.6</a>. Độ ưu tiên theo thang MoSCoW: Must Have (Flow 1–3), Should Have (Flow 4 và bổ sung vận hành), Could Have (Flow 5).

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
| UC37 | Xử lý thanh toán cần xử lý và hoàn tiền | Lễ tân, Quản lý | FR-3.6, FR-3.10 | Must Have |
| UC38 | Xem và xuất biên nhận | Học viên, Lễ tân | FR-3.7, FR-3.8 | Must Have |
| UC39 | Xem báo cáo | Quản lý | FR-3.11 | Must Have |
| UC40 | Xem nhật ký thao tác | Quản lý | FR-3.12 | Must Have |
| UC41 | Cấu hình hệ thống | Quản lý | FR-2.9, NFR-6 | Must Have |
| UC42 | Điểm danh buổi học | Huấn luyện viên, Lễ tân, Quản lý | FR-4.1, FR-4.2, FR-4.11 | Should Have |
| UC43 | Ghi kết quả buổi học | Huấn luyện viên, Quản lý | FR-4.6, FR-4.11 | Should Have |
| UC44 | Lập kế hoạch tập | Huấn luyện viên | FR-4.3, FR-4.4, FR-4.5, FR-4.11 | Should Have |
| UC45 | Viết nhận xét tiến độ | Huấn luyện viên | FR-4.7, FR-4.8, FR-4.11 | Should Have |
| UC46 | Gửi thông báo, bài tập về nhà | Huấn luyện viên | FR-4.9, FR-4.11 | Should Have |
| UC47 | Xem lịch sử tập luyện | Học viên | FR-4.10 | Should Have |
| UC48 | Đánh giá lớp | Học viên | FR-4.12 | Should Have |
| UC49 | Gợi ý bài tập bằng AI | Huấn luyện viên | FR-5.1 đến FR-5.8 | Could Have |
| UC50 | Ghi nhận chỉ số cơ thể | Học viên, Huấn luyện viên | FR-1.23, FR-4.11 | Should Have |

<a id="table-2-7"></a>

*Bảng 2-7: Danh sách use case*

<a id="uc-tong-quan"></a>

## 2.3 Biểu đồ use case tổng quan

> **[Chỗ chèn hình]** Biểu đồ use case tổng quan gồm 5 tác nhân người (Khách, Học viên, Huấn luyện viên, Lễ tân, Quản lý), các tác nhân hệ thống (Dịch vụ thanh toán, Email, AI) và các use case ở mục <a href="#danh-sach-uc">2.2.6</a>.

<a id="figure-2-1"></a>

*Hình 2-1: Biểu đồ use case tổng quan*

<a id="uc-phan-ra"></a>

## 2.4 Biểu đồ use case phân rã

<a id="sec-2-4-1"></a>

### 2.4.1 Phân rã use case "Khách" và "Học viên"

> **[Chỗ chèn hình]** UC01–UC08, UC15, UC17, UC19, UC27–UC29, UC33, UC35, UC38, UC47, UC48, UC50.

<a id="figure-2-2"></a>

*Hình 2-2: Biểu đồ use case Khách và Học viên*

<a id="sec-2-4-2"></a>

### 2.4.2 Phân rã use case "Lễ tân"

> **[Chỗ chèn hình]** UC08–UC10, UC15–UC17, UC27, UC28, UC35–UC39, UC42.

<a id="figure-2-3"></a>

*Hình 2-3: Biểu đồ use case Lễ tân*

<a id="sec-2-4-3"></a>

### 2.4.3 Phân rã use case "Huấn luyện viên"

> **[Chỗ chèn hình]** UC17, UC18, UC34, UC39 (theo quyền), UC42–UC46, UC49, UC50.

<a id="figure-2-4"></a>

*Hình 2-4: Biểu đồ use case Huấn luyện viên*

<a id="sec-2-4-4"></a>

### 2.4.4 Phân rã use case "Quản lý"

> **[Chỗ chèn hình]** UC11–UC14, UC16, UC18, UC20–UC26, UC28 (hủy hộ), UC30–UC32, UC37, UC39–UC43 (sửa sau hạn chốt).

<a id="figure-2-5"></a>

*Hình 2-5: Biểu đồ use case Quản lý*

<a id="quy-trinh"></a>

## 2.5 Quy trình nghiệp vụ

Mỗi quy trình dưới đây gồm các bước chính dạng chữ và một chỗ trống cho biểu đồ hoạt động. Chi tiết từng bước nằm ở use case tương ứng.

<a id="sec-2-5-1"></a>

### 2.5.1 Quy trình đăng ký và kích hoạt tài khoản

1. **Tự đăng ký (UC01):** Khách nhập Email trên ứng dụng, hệ thống kiểm tra Email chưa được dùng rồi gửi OTP qua Email. Khách nhập OTP (nhập sai đến lần thứ 5 hoặc quá 5 phút theo cấu hình mặc định thì mã bị hủy và phải yêu cầu mã mới) rồi đặt mật khẩu; tài khoản chuyển sang `Hoạt động`.
2. **Đăng ký hộ tại quầy (UC09):** Lễ tân nhập Email và thông tin khách. Hệ thống kiểm tra Email chưa được dùng, tạo tài khoản ở trạng thái `Chưa kích hoạt` và gửi **email hướng dẫn kích hoạt** (không gửi sẵn OTP).
3. **Kích hoạt tài khoản do Lễ tân tạo (UC02):** Khách mở liên kết hướng dẫn, chủ động yêu cầu gửi OTP qua Email, xác minh OTP (sai đến lần thứ 5 hoặc quá 5 phút thì mã bị hủy) và tự đặt mật khẩu; tài khoản chuyển sang `Hoạt động`. Trong lúc chưa kích hoạt, khách không đăng nhập được nhưng vẫn mua gói và đăng ký lớp tại quầy được.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, hai làn: Khách/Lễ tân và Hệ thống.

<a id="figure-2-6"></a>

*Hình 2-6: Biểu đồ hoạt động đăng ký và kích hoạt tài khoản*

<a id="sec-2-5-2"></a>

### 2.5.2 Quy trình mua gói thành viên

1. Học viên (hoặc Lễ tân) chọn gói.
2. Hệ thống tính ngày bắt đầu: hôm nay nếu không còn gói hiệu lực, hoặc ngày sau ngày hết hạn cuối cùng nếu còn.
3. Hệ thống kiểm tra trần cấu hình (BR-10). Vượt trần thì từ chối và báo số ngày còn mua được.
4. Hệ thống tạo đơn. Khách trả bằng QR (UC35) hoặc tiền mặt (UC36).
5. Thanh toán thành công: gói chuyển `Đang hiệu lực` hoặc `Chờ hiệu lực`, hệ thống phát hành biên nhận.
6. Đơn hết hạn chưa trả: đơn chuyển `Hết hạn`, gói chuyển `Đã hủy`.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, ba làn: Học viên/Lễ tân, Hệ thống, Dịch vụ thanh toán.

<a id="figure-2-7"></a>

*Hình 2-7: Biểu đồ hoạt động mua gói thành viên*

<a id="sec-2-5-3"></a>

### 2.5.3 Quy trình mở lớp và sinh lịch

1. Quản lý tạo khóa học với đề cương, số buổi chuẩn (UC22).
2. Quản lý tạo lớp từ khóa: chọn Huấn luyện viên, phòng, sĩ số, giá, ngày bắt đầu, quy tắc lặp (UC23).
3. Hệ thống sinh buổi cho đến khi đủ số buổi, bỏ qua ngày nghỉ lễ, tính ngày kết thúc.
4. Hệ thống kiểm tra từng buổi: thời lượng 30–240 phút, nằm trong giờ mở cửa trung tâm (`FR-2.9`), trùng phòng, trùng Huấn luyện viên, phòng bị chặn, sức chứa (`BR-14`), môn phù hợp (`BR-15`). Có lỗi thì báo buổi bị trùng để Quản lý sửa.
5. Lớp được lưu ở trạng thái `Nháp`. Quản lý xem lại rồi chuyển sang `Mở đăng ký` (UC24).
6. Bộ lập lịch tự chuyển lớp sang `Đang diễn ra` khi buổi đầu bắt đầu, và `Kết thúc` khi buổi cuối kết thúc.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, hai làn: Quản lý và Hệ thống.

<a id="figure-2-8"></a>

*Hình 2-8: Biểu đồ hoạt động mở lớp và sinh lịch*

<a id="sec-2-5-4"></a>

### 2.5.4 Quy trình đăng ký lớp và thanh toán

1. Học viên chọn lớp đang `Mở đăng ký` (UC27).
2. Hệ thống kiểm tra trùng giờ (BR-2) và trùng môn (BR-9).
3. Lớp còn chỗ:
    - Giá bằng 0: đăng ký thành công ngay.
    - Giá lớn hơn 0: tạo đơn, giữ chỗ 15 phút, hiển thị QR (UC35).
4. Lớp đã đầy: hệ thống báo "Lớp đã đầy", không nhận đăng ký.
5. Thanh toán thành công: đăng ký chuyển `Đã đăng ký`, hệ thống phát hành biên nhận.
6. Đơn hết hạn: chỗ được nhả (BR-7) và mở lại cho bất kỳ ai đăng ký trước.
7. Khi buổi đầu bắt đầu: đăng ký đóng.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, ba làn: Học viên, Hệ thống, Dịch vụ thanh toán.

<a id="figure-2-9"></a>

*Hình 2-9: Biểu đồ hoạt động đăng ký lớp và thanh toán*

<a id="sec-2-5-5"></a>

### 2.5.5 Quy trình thanh toán QR và đối soát

1. Hệ thống gọi dịch vụ thanh toán tạo QR có hạn bằng hạn của đơn.
2. Khách quét QR và chuyển khoản.
3. Dịch vụ thanh toán gọi webhook. Hệ thống kiểm tra chữ ký, kiểm tra giao dịch chưa được ghi nhận (idempotent); nếu là giao dịch mới đủ điều kiện hoàn tất thì chuyển đơn sang `Đã thanh toán`.
4. Đơn quá hạn mà chưa nhận webhook: tác vụ đối soát hỏi lại dịch vụ thanh toán.
5. Tiền về sau khi đơn hết hạn: gói thành viên tự hoàn tất; với đơn lớp chỉ khôi phục và tự hoàn tất nếu số tiền khớp và thỏa toàn bộ điều kiện FR-3.6(a) (đơn chênh lệch còn yêu cầu đăng ký nguồn đang `Chờ chọn` hoặc `Chờ xử lý`). Nếu không đủ điều kiện, đơn đã bị hủy, hoặc số tiền không khớp thì đơn chuyển `Chờ đối soát` và không giữ chỗ. Đơn đã thanh toán mà nhận thêm giao dịch khác thì giao dịch đó được đánh dấu "Trả trùng". Nhân viên xử lý các mục này ở UC37.

> **[Chỗ chèn hình]** Biểu đồ tuần tự hoặc hoạt động: Khách, Hệ thống, Dịch vụ thanh toán, Bộ lập lịch.

<a id="figure-2-10"></a>

*Hình 2-10: Biểu đồ thanh toán QR và đối soát*

<a id="sec-2-5-6"></a>

### 2.5.6 Quy trình trung tâm hủy lớp

1. Quản lý hủy lớp khi lớp chưa khai giảng và còn ít nhất 48 giờ trước buổi đầu, hoặc bật cờ khẩn cấp (UC32).
2. Hệ thống hủy mọi đơn chưa trả, thông báo mọi học viên.
3. Mỗi học viên đã trả chọn hoàn tiền hoặc chuyển lớp khác (UC33, BR-6):
    - Chuyển sang lớp giá bằng hoặc thấp hơn: miễn phí, không hoàn chênh.
    - Chuyển sang lớp giá cao hơn: trả thêm chênh lệch qua QR hoặc tiền mặt tại quầy.
    - Hoàn tiền: Lễ tân hoặc Quản lý chuyển khoản ngoài hệ thống, rồi ghi nhận "Đã hoàn" (UC37).
4. Quá thời hạn chọn cấu hình (mặc định 7 ngày) chưa chọn: đăng ký chuyển `Chờ xử lý`, Quản lý quyết định.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, ba làn: Quản lý, Hệ thống, Học viên.

<a id="figure-2-11"></a>

*Hình 2-11: Biểu đồ hoạt động trung tâm hủy lớp*

<a id="sec-2-5-7"></a>

### 2.5.7 Quy trình buổi học: điểm danh, kết quả, nhận xét

1. Trước buổi theo cấu hình (mặc định 2 giờ), học viên nhận nhắc lịch.
2. Khi buổi bắt đầu, Huấn luyện viên (hoặc Huấn luyện viên dạy thay) mở danh sách học viên có đăng ký ở trạng thái `Đã đăng ký` (kể cả lớp miễn phí 0đ) và điểm danh (UC42).
3. Huấn luyện viên ghi kết quả cho từng học viên có mặt (UC43).
4. Đến giờ chốt cấu hình (mặc định 23:59 cùng ngày), điểm danh và kết quả bị chốt. Sau đó chỉ Quản lý sửa được.
5. Bất cứ lúc nào Huấn luyện viên cũng viết được nhận xét tiến độ (UC45) và gửi thông báo, bài tập về nhà (UC46).

> **[Chỗ chèn hình]** Biểu đồ hoạt động, hai làn: Huấn luyện viên và Hệ thống.

<a id="figure-2-12"></a>

*Hình 2-12: Biểu đồ hoạt động buổi học*

<a id="sec-2-5-8"></a>

### 2.5.8 Quy trình gợi ý bài tập bằng AI

1. Huấn luyện viên chọn học viên hoặc cả lớp (`Mở đăng ký`/`Đang diễn ra`, ≥ 1 học viên), chọn bộ lọc 3 chiều ẩn danh (cấp độ, nhóm tuổi, ca tập), trọng tâm và số bài (3–10) rồi bấm "Gợi ý bài tập" (UC49).
2. Hệ thống kiểm tra `ai.enabled`, hạn mức cá nhân (`ai.daily_limit_per_coach`), trần toàn trung tâm (`ai.daily_limit_global`) và sự đồng ý của học viên.
3. Hệ thống gom ngữ cảnh đã ẩn danh kèm danh sách chống lặp từ 2 lần gợi ý gần nhất và gọi Gemini API + File Search (13 giáo trình PDF).
4. Dịch vụ AI trả kết quả kèm `targetAudience`, `suitabilityReason` và `sourceReference`. Trạng thái chuyển `Xong` hoặc `Lỗi`, ghi nhật ký không PII.
5. Huấn luyện viên xem, sửa hoặc bỏ từng bài, rồi áp dụng để tạo kế hoạch mới hoặc phiên bản kế hoạch mới. Không áp dụng thì gợi ý chỉ được giữ lại để đối chiếu.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, ba làn: Huấn luyện viên, Hệ thống, Dịch vụ AI.

<a id="figure-2-13"></a>

*Hình 2-13: Biểu đồ hoạt động gợi ý bài tập bằng AI*

<a id="dac-ta-uc"></a>

## 2.6 Đặc tả use case

<a id="quy-tac-du-lieu"></a>

### 2.6.1 Quy ước đặc tả và quy tắc dữ liệu chung

Mỗi use case được đặc tả theo cùng một khuôn gồm năm phần:

1. **Bảng thông tin:** mã, tên, người viết, ngày viết, độ ưu tiên, tác nhân, tóm tắt, sự kiện kích hoạt, tiền điều kiện, hậu điều kiện (thành công và thất bại), yêu cầu liên quan.
2. **Luồng cơ bản (Basic Flow):** các bước của trường hợp thành công. Mỗi bước gồm hành động của tác nhân và phản hồi của hệ thống.
3. **Luồng thay thế (Alternative Flow):** các nhánh rẽ vẫn đạt mục đích của use case.
4. **Luồng ngoại lệ (Exception Flow):** các tình huống khiến bước đó không thành công. Mỗi nhánh nói rõ quay lại bước nào hoặc use case kết thúc.

Mỗi dòng của luồng thay thế và luồng ngoại lệ là một tình huống được mô tả đầy đủ, đánh số 1, 2, 3… từ trên xuống theo thứ tự diễn ra trong luồng cơ bản.

5. **Quy tắc nghiệp vụ và dữ liệu đầu vào:** các ràng buộc riêng của use case (R1, R2…) và điều kiện hợp lệ của từng trường.

**Độ ưu tiên** theo thang MoSCoW:
- **Must Have:** thuộc các luồng bắt buộc của đề bài (Flow 1–3).
- **Should Have:** nên có, thuộc Flow 4 hoặc bổ sung cho vận hành.
- **Could Have:** có thì tốt, thuộc Flow 5.

Các quy tắc dữ liệu dưới đây áp dụng cho mọi use case, trừ khi use case ghi khác.

| Loại dữ liệu | Điều kiện hợp lệ | Ví dụ |
|---|---|---|
| Số điện thoại | Số di động Việt Nam, đúng 10 chữ số, bắt đầu bằng 0. Hệ thống bỏ khoảng trắng và dấu chấm trước khi kiểm tra | 0912345678 |
| Mật khẩu | 8–64 ký tự, có ít nhất một chữ cái và một chữ số | Matkhau2026 |
| Mã OTP | Đúng 6 chữ số, hết hạn sau 5 phút, tối đa 5 lần nhập sai, gửi lại sau ít nhất 60 giây | 482913 |
| Họ tên | 2–100 ký tự, chữ cái (có dấu tiếng Việt) và khoảng trắng | Nguyễn Thị Lan |
| Email | Đúng định dạng email, tối đa 254 ký tự | lan.nguyen@example.com |
| Ngày | Định dạng dd/mm/yyyy khi hiển thị và nhập | 15/03/2001 |
| Thời gian | Hiển thị theo giờ Việt Nam (UTC+7). Lưu ở dạng UTC | 18:00 |
| Tiền | VND, số nguyên, không âm, hiển thị có dấu chấm phân cách hàng nghìn | 1.200.000 ₫ |
| Văn bản ngắn (tên, tiêu đề) | 1–150 ký tự, không chỉ gồm khoảng trắng | Bơi cơ bản 12 buổi |
| Văn bản dài (mô tả, ghi chú, nhận xét) | Tối đa 2.000 ký tự. Đề cương và kế hoạch tập tối đa 10.000 ký tự | |
| Ảnh | JPG, PNG hoặc WebP, tối đa 5 MB | |
| Mã thành viên | Hệ thống sinh, dạng `M` + 6 chữ số, không đổi | M000123 |
| Lý do (khẩn cấp, khóa, cộng bù, hủy) | Bắt buộc khi thao tác yêu cầu lý do, 5–500 ký tự | Huấn luyện viên ốm đột xuất |

<a id="table-2-8"></a>

*Bảng 2-8: Quy tắc dữ liệu chung*

<a id="sec-2-6-2"></a>

### 2.6.2 UC01 – Đăng ký tài khoản

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC01</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Đăng ký tài khoản</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Khách (chính); Dịch vụ Email (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Khách tự tạo tài khoản Học viên bằng Email, xác minh quyền sở hữu Email bằng OTP, có thể khai báo sức khỏe rồi đặt mật khẩu để dùng ứng dụng.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Khách muốn mua gói hoặc đăng ký lớp trực tuyến nên chọn &quot;Đăng ký&quot; trên trang chủ hoặc khi bị yêu cầu đăng nhập.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Khách chưa đăng nhập.<br>2. Dịch vụ Email đang hoạt động (hoặc bản giả lập được bật).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: tài khoản Học viên ở trạng thái Hoạt động, có mã thành viên, khách đã được đăng nhập và thấy trang chủ của Học viên.<br>2. Thất bại: không có tài khoản nào được tạo. OTP đã phát hành (nếu có) bị hủy khi hết hạn.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.1, FR-1.3, FR-1.4, FR-1.5, FR-1.24</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Chọn &quot;Đăng ký&quot;.</td><td>Hiển thị biểu mẫu gồm Họ tên, Email, Ngày sinh, Giới tính, Số điện thoại (tùy chọn) và nút &quot;Gửi mã xác thực&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập thông tin và chọn &quot;Gửi mã xác thực&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào, kiểm tra Email chưa thuộc tài khoản nào (không phân biệt hoa thường).</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Sinh OTP 6 chữ số, gửi qua Email tới địa chỉ vừa nhập. Hiển thị ô nhập OTP, đồng hồ đếm ngược 5 phút và nút &quot;Gửi lại mã&quot; (khóa trong 60 giây).</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Nhập OTP nhận được và chọn &quot;Xác nhận&quot;.</td><td>Kiểm tra OTP đúng và còn hạn. Đánh dấu Email đã xác minh và hiển thị khai báo sức khỏe PAR-Q+ tùy chọn.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Trả lời các câu hỏi tùy chọn, nhập ghi chú nếu cần và chọn &quot;Tiếp tục&quot;.</td><td>Giữ tạm khai báo cho lần đăng ký này và hiển thị ô đặt mật khẩu.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Nhập Mật khẩu, Xác nhận mật khẩu và chọn &quot;Hoàn tất&quot;.</td><td>Kiểm tra mật khẩu đạt quy tắc và hai lần nhập trùng nhau.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Kiểm tra lại Email chưa thuộc tài khoản nào. Tạo tài khoản Học viên ở trạng thái Hoạt động, sinh mã thành viên, lưu hồ sơ cùng khai báo nếu có. Tạo phiên đăng nhập và chuyển tới trang chủ của Học viên kèm lời chào.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi đang chờ mã OTP, khách chưa nhận được email và chọn &quot;Gửi lại mã&quot; sau khi hết 60 giây chờ.</td><td>Hủy OTP cũ, sinh và gửi OTP mới, đặt lại đồng hồ 5 phút. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi không muốn khai báo sức khỏe, khách chọn &quot;Bỏ qua&quot;.</td><td>Bỏ các câu trả lời và ghi chú vừa nhập. Quay lại bước 6 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi nhập thông tin đăng ký, khách bỏ trống hoặc nhập sai định dạng một trường.</td><td>Báo lỗi ngay tại trường đó, không gửi OTP. Khách sửa lại. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi nhập thông tin đăng ký, khách nhập Email đã thuộc tài khoản Hoạt động hoặc Đã khóa.</td><td>Báo &quot;Email đã được đăng ký&quot;, hiển thị liên kết &quot;Đăng nhập&quot; và &quot;Quên mật khẩu&quot;. Không tạo tài khoản. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi nhập thông tin đăng ký, khách nhập Email đã thuộc tài khoản Chưa kích hoạt do Lễ tân tạo hộ.</td><td>Báo &quot;Email đã được trung tâm đăng ký. Vui lòng kích hoạt tài khoản&quot; và chuyển sang UC02 với Email đã điền sẵn. Không tạo tài khoản mới. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi gửi mã OTP, Dịch vụ Email báo lỗi. Hệ thống báo &quot;Không gửi được mã xác thực, vui lòng thử lại sau&quot;, không tạo tài khoản. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi nhập mã OTP, khách nhập sai mã.</td><td>Báo &quot;Mã xác thực không đúng&quot; kèm số lần thử còn lại. Chưa đủ 5 lần sai thì quay lại bước 4 của luồng cơ bản. Sai đến lần thứ 5 thì hủy OTP, khách phải chọn &quot;Gửi lại mã&quot; để nhận mã mới.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi nhập mã OTP, khách nhập mã sau khi đã hết 5 phút.</td><td>Báo &quot;Mã xác thực đã hết hạn&quot; và yêu cầu chọn &quot;Gửi lại mã&quot; để nhận mã mới. Quay lại bước 4 của luồng cơ bản sau khi có mã mới.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2">Khi đặt mật khẩu, khách nhập mật khẩu không đạt quy tắc hoặc hai lần nhập khác nhau.</td><td>Báo lỗi tại trường tương ứng, giữ nguyên các thông tin đã nhập. Quay lại bước 6 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2"></td><td>Khi tạo tài khoản, hệ thống phát hiện Email vừa được dùng cho một tài khoản khác trong lúc khách đang xác minh (ví dụ Lễ tân vừa đăng ký hộ). Hệ thống báo &quot;Email đã được đăng ký&quot;, không tạo tài khoản. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>9</b></td><td colspan="2"></td><td>Khi xác nhận Email hết hiệu lực, yêu cầu gửi OTP mới. Giữ tạm khai báo nếu thông tin đăng ký không đổi. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Khai báo sức khỏe không bắt buộc, chỉ lưu cùng tài khoản khi đăng ký thành công. Học viên có thể bổ sung hoặc sửa trong UC07 (FR-1.24).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Email là định danh duy nhất của tài khoản (không phân biệt hoa thường), mỗi Email chỉ thuộc một tài khoản (FR-1.1).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">OTP gồm 6 chữ số, gửi qua Email, hết hạn sau 5 phút, sai tối đa 5 lần, gửi lại sau ít nhất 60 giây (FR-1.3). Các giá trị này cấu hình được (Phụ lục B).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Số điện thoại là thông tin liên hệ tùy chọn, không bắt buộc (FR-1.4).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Người dưới 16 tuổi phải bổ sung người liên hệ khẩn cấp trong hồ sơ (UC07) trước khi mua gói hoặc đăng ký lớp (FR-1.5).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Mã thành viên do hệ thống sinh theo dạng M + 6 chữ số, không đổi trong suốt vòng đời tài khoản.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Thông báo lỗi không tiết lộ thông tin của tài khoản khác ngoài việc Email đã được đăng ký.</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Gửi OTP bị giới hạn tần suất theo Email (NFR-15). Mật khẩu được băm trước khi lưu (NFR-1).</td></tr>
<tr><td style="text-align:center">R9</td><td colspan="3">Khách tự đăng ký không được ghi nhật ký thao tác, vì nhật ký chỉ ghi thao tác của nhân sự trên tài khoản (mục <a href="#nhat-ky">2.11</a>).</td></tr>
</table>

<a id="table-2-9"></a>

*Bảng 2-9: Đặc tả use case UC01 Đăng ký tài khoản*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Họ tên | Họ và tên đầy đủ | Có | 2–100 ký tự, chữ cái có dấu và khoảng trắng | Nguyễn Thị Lan |
| 2 | Email | Định danh đăng nhập | Có | Đúng định dạng email, tối đa 254 ký tự, chưa được dùng | lan.nguyen@example.com |
| 3 | Ngày sinh |  | Có | dd/mm/yyyy, không ở tương lai | 15/03/2001 |
| 4 | Giới tính |  | Có | Nam, Nữ hoặc Khác | Nữ |
| 5 | Số điện thoại | Thông tin liên hệ tùy chọn | Không | 10 chữ số, bắt đầu bằng 0 | 0912345678 |
| 6 | Mã OTP | Gửi qua Email | Có | Đúng 6 chữ số | 482913 |
| 7 | Khai báo sức khỏe | 9 câu PAR-Q+ như UC07 | Không | Có, Không hoặc để trống. Câu 8 chỉ áp dụng với Nữ |  |
| 8 | Ghi chú sức khỏe |  | Không | Tối đa 2.000 ký tự |  |
| 9 | Mật khẩu |  | Có | 8–64 ký tự, có ít nhất một chữ cái và một chữ số | Matkhau2026 |
| 10 | Xác nhận mật khẩu |  | Có | Trùng với Mật khẩu | Matkhau2026 |

<a id="table-2-10"></a>

*Bảng 2-10: Dữ liệu đầu vào UC01 Đăng ký tài khoản*


<a id="sec-2-6-3"></a>

### 2.6.3 UC02 – Kích hoạt tài khoản do Lễ tân tạo

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC02</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Kích hoạt tài khoản do Lễ tân tạo</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên có tài khoản Chưa kích hoạt (chính); Dịch vụ Email (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Khách đã được Lễ tân đăng ký hộ tự xác minh Email bằng OTP và đặt mật khẩu để dùng ứng dụng.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Khách chọn &quot;Kích hoạt tài khoản&quot; sau khi nhận Email hướng dẫn. Hoặc khách được chuyển từ UC01 khi nhập Email do Lễ tân đã đăng ký.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Khách chưa đăng nhập.<br>2. Có tài khoản Học viên ở trạng thái Chưa kích hoạt gắn với Email của khách (tạo ở UC09).<br>3. Dịch vụ Email đang hoạt động (hoặc bản giả lập được bật).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: tài khoản chuyển Hoạt động, khách đã đăng nhập. Mã thành viên, gói, lớp và đơn đã có trước đó giữ nguyên.<br>2. Thất bại: tài khoản vẫn ở trạng thái Chưa kích hoạt. OTP đã phát hành (nếu có) bị hủy khi hết hạn.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.2, FR-1.3</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Chọn &quot;Kích hoạt tài khoản&quot; trên trang chủ hoặc màn hình đăng nhập.</td><td>Hiển thị ô Email và nút &quot;Gửi mã xác thực&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập Email và chọn &quot;Gửi mã xác thực&quot;.</td><td>Kiểm tra định dạng Email. Xác định Email thuộc một tài khoản Chưa kích hoạt.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Sinh OTP 6 chữ số, gửi qua Email. Hiển thị ô nhập OTP, đồng hồ đếm ngược 5 phút và nút &quot;Gửi lại mã&quot; (khóa trong 60 giây).</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Nhập OTP nhận được và chọn &quot;Xác nhận&quot;.</td><td>Kiểm tra OTP đúng và còn hạn. Đánh dấu Email đã xác minh và hiển thị ô đặt mật khẩu.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Nhập Mật khẩu, Xác nhận mật khẩu và chọn &quot;Hoàn tất&quot;.</td><td>Kiểm tra mật khẩu đạt quy tắc và hai lần nhập trùng nhau.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Lưu mật khẩu, chuyển tài khoản sang Hoạt động, tạo phiên đăng nhập. Mở &quot;Hồ sơ của tôi&quot; (UC07) kèm lời nhắc bổ sung thông tin.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khách được chuyển từ UC01 vì Email đã được Lễ tân đăng ký hộ.</td><td>Hiển thị màn hình kích hoạt với Email đã điền sẵn. Khách chọn &quot;Gửi mã xác thực&quot;. Tiếp tục bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi đang chờ mã OTP, khách chưa nhận được email và chọn &quot;Gửi lại mã&quot; sau khi hết 60 giây chờ.</td><td>Hủy OTP cũ, sinh và gửi OTP mới, đặt lại đồng hồ 5 phút. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi nhập Email để kích hoạt, khách nhập Email sai định dạng.</td><td>Báo lỗi tại trường Email, không gửi OTP. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi nhập Email để kích hoạt, khách nhập Email chưa thuộc tài khoản nào.</td><td>Báo &quot;Email chưa được đăng ký&quot; và chuyển sang UC01 với Email đã điền sẵn. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi nhập Email để kích hoạt, khách nhập Email thuộc tài khoản đã Hoạt động.</td><td>Báo &quot;Tài khoản đã được kích hoạt&quot;, hiển thị liên kết &quot;Đăng nhập&quot; và &quot;Quên mật khẩu&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi nhập Email để kích hoạt, khách nhập Email thuộc tài khoản Đã khóa.</td><td>Báo &quot;Tài khoản đã bị khóa, vui lòng liên hệ trung tâm&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi gửi mã OTP, Dịch vụ Email báo lỗi. Hệ thống báo &quot;Không gửi được mã xác thực, vui lòng thử lại sau&quot;. Tài khoản vẫn Chưa kích hoạt. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi nhập mã OTP, khách nhập sai mã.</td><td>Báo &quot;Mã xác thực không đúng&quot; kèm số lần thử còn lại. Chưa đủ 5 lần sai thì quay lại bước 4 của luồng cơ bản. Sai đến lần thứ 5 thì hủy OTP, khách phải chọn &quot;Gửi lại mã&quot; để nhận mã mới.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2">Khi nhập mã OTP, khách nhập mã sau khi đã hết 5 phút.</td><td>Báo &quot;Mã xác thực đã hết hạn&quot; và yêu cầu chọn &quot;Gửi lại mã&quot; để nhận mã mới. Quay lại bước 4 của luồng cơ bản sau khi có mã mới.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2">Khi đặt mật khẩu, khách nhập mật khẩu không đạt quy tắc hoặc hai lần nhập khác nhau.</td><td>Báo lỗi tại trường tương ứng. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Tài khoản Chưa kích hoạt không đăng nhập được, nhưng vẫn mua gói và đăng ký lớp tại quầy được (FR-1.2).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">OTP gồm 6 chữ số, gửi qua Email, hết hạn sau 5 phút, sai tối đa 5 lần, gửi lại sau ít nhất 60 giây (FR-1.3). Các giá trị này cấu hình được (Phụ lục B).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Kích hoạt chỉ đổi trạng thái tài khoản và đặt mật khẩu. Mã thành viên, hồ sơ, gói, lớp và đơn đã có không thay đổi.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Gửi OTP bị giới hạn tần suất theo Email để chống gửi thư hàng loạt (NFR-15).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Mật khẩu được băm trước khi lưu (NFR-1).</td></tr>
</table>

<a id="table-2-11"></a>

*Bảng 2-11: Đặc tả use case UC02 Kích hoạt tài khoản do Lễ tân tạo*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Email | Email Lễ tân đã đăng ký cho khách | Có | Đúng định dạng email, thuộc tài khoản Chưa kích hoạt | lan.nguyen@example.com |
| 2 | Mã OTP | Gửi qua Email | Có | Đúng 6 chữ số | 482913 |
| 3 | Mật khẩu |  | Có | 8–64 ký tự, có ít nhất một chữ cái và một chữ số | Matkhau2026 |
| 4 | Xác nhận mật khẩu |  | Có | Trùng với Mật khẩu | Matkhau2026 |

<a id="table-2-12"></a>

*Bảng 2-12: Dữ liệu đầu vào UC02 Kích hoạt tài khoản do Lễ tân tạo*


<a id="sec-2-6-4"></a>

### 2.6.4 UC03 – Đăng nhập

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC03</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Đăng nhập</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên, Huấn luyện viên, Lễ tân, Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Người dùng xác thực bằng Email và mật khẩu để dùng các chức năng theo vai trò và quyền.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Người dùng chọn &quot;Đăng nhập&quot;, hoặc bị yêu cầu đăng nhập khi chọn một chức năng cần tài khoản.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Người dùng chưa đăng nhập trên thiết bị đang dùng.<br>2. Tài khoản đã tồn tại.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: người dùng có phiên đăng nhập và thấy trang chủ với các chức năng theo vai trò và quyền.<br>2. Thất bại: không có phiên nào được tạo. Bộ đếm sai mật khẩu có thể tăng, tài khoản có thể bị tạm khóa đăng nhập.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.3, FR-1.7, NFR-10, NFR-14, NFR-15</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Chọn &quot;Đăng nhập&quot;.</td><td>Hiển thị biểu mẫu Email, Mật khẩu, nút &quot;Đăng nhập&quot; và các liên kết &quot;Quên mật khẩu&quot;, &quot;Kích hoạt tài khoản&quot;, &quot;Đăng ký&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập Email, mật khẩu và chọn &quot;Đăng nhập&quot;.</td><td>Kiểm tra các trường bắt buộc và định dạng Email.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Kiểm tra tài khoản không đang bị tạm khóa đăng nhập, Email và mật khẩu khớp, tài khoản ở trạng thái Hoạt động.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Đặt lại bộ đếm sai mật khẩu, tạo phiên đăng nhập, nạp vai trò và quyền. Hiển thị trang chủ theo vai trò, menu chỉ gồm chức năng được phép.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khách đang xem thông tin công khai (UC19) chọn &quot;Đăng ký lớp&quot; hoặc &quot;Mua gói&quot; và được chuyển tới đăng nhập.</td><td>Hiển thị biểu mẫu đăng nhập và ghi nhớ trang khách đang xem. Tiếp tục bước 2 của luồng cơ bản. Đăng nhập thành công thì quay lại trang đó thay vì trang chủ.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi tạo phiên, hệ thống thấy tài khoản nhân sự đang dùng mật khẩu tạm. Hệ thống chuyển tới màn hình đổi mật khẩu (UC06), chưa cho vào trang chủ. Đổi xong thì hiển thị trang chủ theo vai trò. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi nhập thông tin đăng nhập, người dùng bỏ trống trường hoặc nhập Email sai định dạng.</td><td>Báo lỗi tại trường đó, không gửi yêu cầu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi đăng nhập, người dùng nhập sai Email hoặc mật khẩu (chưa tới lần sai thứ 5 liên tiếp).</td><td>Báo &quot;Email hoặc mật khẩu không đúng&quot;, không nói rõ sai trường nào. Tăng bộ đếm sai của tài khoản. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi đăng nhập, người dùng nhập sai mật khẩu lần thứ 5 liên tiếp.</td><td>Tạm khóa đăng nhập của tài khoản đó 15 phút, ghi nhật ký. Báo &quot;Bạn đã nhập sai quá số lần cho phép. Vui lòng thử lại sau 15 phút&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Người dùng đăng nhập bằng Email đang bị tạm khóa đăng nhập.</td><td>Báo &quot;Tài khoản tạm khóa đăng nhập, vui lòng thử lại sau N phút&quot;, không kiểm tra mật khẩu. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Người dùng đăng nhập bằng Email thuộc tài khoản Chưa kích hoạt.</td><td>Báo &quot;Tài khoản chưa được kích hoạt&quot; kèm liên kết &quot;Kích hoạt tài khoản&quot; (UC02). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Người dùng nhập đúng Email và mật khẩu của tài khoản Đã khóa.</td><td>Báo &quot;Tài khoản đã bị khóa, vui lòng liên hệ trung tâm&quot;. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Đăng nhập bằng Email (không phân biệt hoa thường) và mật khẩu (FR-1.3).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Sai mật khẩu 5 lần liên tiếp thì tạm khóa đăng nhập 15 phút (FR-1.3). Giá trị cấu hình được (Phụ lục B). Đăng nhập thành công thì bộ đếm về 0.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Thông báo sai thông tin không cho biết Email có tồn tại hay không.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Tài khoản nhân sự có mật khẩu tạm phải đổi mật khẩu ở lần đăng nhập đầu (FR-1.7).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Phiên đăng nhập có thời hạn và thu hồi được (NFR-14). Chức năng không có quyền thì không hiển thị (NFR-10).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Tạm khóa đăng nhập do sai mật khẩu được ghi nhật ký.</td></tr>
</table>

<a id="table-2-13"></a>

*Bảng 2-13: Đặc tả use case UC03 Đăng nhập*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Email | Định danh đăng nhập | Có | Đúng định dạng email, tối đa 254 ký tự | lan.nguyen@example.com |
| 2 | Mật khẩu |  | Có | Không rỗng | Matkhau2026 |

<a id="table-2-14"></a>

*Bảng 2-14: Dữ liệu đầu vào UC03 Đăng nhập*


<a id="sec-2-6-5"></a>

### 2.6.5 UC04 – Đăng xuất

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC04</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Đăng xuất</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên, Huấn luyện viên, Lễ tân, Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Người dùng kết thúc phiên đăng nhập trên thiết bị đang dùng.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Người dùng chọn &quot;Đăng xuất&quot; trong menu tài khoản.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Người dùng đã đăng nhập trên thiết bị đang dùng.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: phiên hiện tại bị thu hồi, người dùng về trang chủ công khai. Phiên trên thiết bị khác không bị ảnh hưởng.<br>2. Thất bại: không có. Nếu không liên lạc được máy chủ, phiên vẫn bị xóa trên thiết bị và tự hết hạn ở máy chủ.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.22, NFR-14</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở menu tài khoản và chọn &quot;Đăng xuất&quot;.</td><td>Gửi yêu cầu thu hồi phiên hiện tại tới máy chủ. Máy chủ đánh dấu phiên đã thu hồi.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Xóa thông tin phiên trên thiết bị. Chuyển về trang chủ công khai (UC19) và báo &quot;Bạn đã đăng xuất&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Người dùng không thao tác cho đến khi phiên đăng nhập hết thời hạn.</td><td>Phiên tự hết hiệu lực ở máy chủ. Ở thao tác kế tiếp, hệ thống báo &quot;Phiên đăng nhập đã hết hạn&quot;, xóa phiên trên thiết bị và chuyển tới màn hình đăng nhập (UC03). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi gửi yêu cầu thu hồi, máy chủ báo phiên đã bị thu hồi trước đó (do đổi mật khẩu, đổi Email hoặc khóa tài khoản). Hệ thống coi như đã đăng xuất. Tiếp tục bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi gửi yêu cầu thu hồi phiên, thiết bị mất kết nối tới máy chủ. Hệ thống vẫn xóa phiên trên thiết bị, phiên ở máy chủ hết hiệu lực theo thời hạn. Tiếp tục bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Đăng xuất chỉ thu hồi phiên trên thiết bị đang dùng (FR-1.22).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Phiên đăng nhập có thời hạn và thu hồi được (NFR-14).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Phiên đã thu hồi không dùng lại được. Mọi yêu cầu kèm phiên đó bị máy chủ từ chối (NFR-16).</td></tr>
</table>

<a id="table-2-15"></a>

*Bảng 2-15: Đặc tả use case UC04 Đăng xuất*


<a id="sec-2-6-6"></a>

### 2.6.6 UC05 – Quên mật khẩu

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC05</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quên mật khẩu</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên, Huấn luyện viên, Lễ tân, Quản lý (chính); Dịch vụ Email (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Người dùng quên mật khẩu đặt lại mật khẩu mới bằng OTP gửi tới Email đã đăng ký.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Người dùng chọn &quot;Quên mật khẩu&quot; ở màn hình đăng nhập.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Người dùng chưa đăng nhập.<br>2. Tài khoản ở trạng thái Hoạt động.<br>3. Dịch vụ Email đang hoạt động (hoặc bản giả lập được bật).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: mật khẩu mới có hiệu lực, mọi phiên đăng nhập cũ bị thu hồi, người dùng về màn hình đăng nhập.<br>2. Thất bại: mật khẩu cũ giữ nguyên. OTP đã phát hành (nếu có) bị hủy khi hết hạn.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.3, NFR-1, NFR-14, NFR-15</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Chọn &quot;Quên mật khẩu&quot;.</td><td>Hiển thị ô Email và nút &quot;Gửi mã xác thực&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập Email và chọn &quot;Gửi mã xác thực&quot;.</td><td>Kiểm tra định dạng Email.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Nếu Email thuộc tài khoản Hoạt động thì sinh OTP 6 chữ số và gửi qua Email. Nếu không thì không gửi gì. Trong mọi trường hợp đều báo &quot;Nếu Email đã đăng ký, mã xác thực sẽ được gửi&quot;, hiển thị ô nhập OTP, đồng hồ đếm ngược 5 phút và nút &quot;Gửi lại mã&quot; (khóa trong 60 giây).</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Nhập OTP nhận được và chọn &quot;Xác nhận&quot;.</td><td>Kiểm tra OTP đúng và còn hạn, hiển thị ô đặt mật khẩu mới.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Nhập Mật khẩu mới, Xác nhận mật khẩu và chọn &quot;Đặt lại mật khẩu&quot;.</td><td>Kiểm tra mật khẩu đạt quy tắc và hai lần nhập trùng nhau.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Lưu mật khẩu mới, thu hồi mọi phiên đăng nhập của tài khoản. Chuyển về màn hình đăng nhập và báo &quot;Đặt lại mật khẩu thành công. Vui lòng đăng nhập&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi đang chờ mã OTP, người dùng chưa nhận được email và chọn &quot;Gửi lại mã&quot; sau khi hết 60 giây chờ.</td><td>Hủy OTP cũ (nếu có), gửi OTP mới theo điều kiện ở bước 3, đặt lại đồng hồ 5 phút. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi nhập Email để lấy lại mật khẩu, người dùng nhập Email sai định dạng.</td><td>Báo lỗi tại trường Email. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi gửi mã OTP, Dịch vụ Email báo lỗi. Thư OTP được xếp hàng gửi lại (NFR-18). Màn hình giữ nguyên thông báo chung để không lộ Email có tồn tại hay không. Tiếp tục bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi nhập mã OTP, người dùng nhập một mã bất kỳ trong khi Email không thuộc tài khoản Hoạt động (không có mã nào được gửi).</td><td>Báo &quot;Mã xác thực không đúng&quot; như trường hợp sai mã. Use case không thể thành công. Người dùng kiểm tra lại Email và quay lại bước 2 của luồng cơ bản, hoặc dừng.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi nhập mã OTP, người dùng nhập sai mã.</td><td>Báo &quot;Mã xác thực không đúng&quot; kèm số lần thử còn lại. Chưa đủ 5 lần sai thì quay lại bước 4 của luồng cơ bản. Sai đến lần thứ 5 thì hủy OTP, người dùng phải chọn &quot;Gửi lại mã&quot; để nhận mã mới.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi nhập mã OTP, người dùng nhập mã sau khi đã hết 5 phút.</td><td>Báo &quot;Mã xác thực đã hết hạn&quot; và yêu cầu chọn &quot;Gửi lại mã&quot; để nhận mã mới. Quay lại bước 4 của luồng cơ bản sau khi có mã mới.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi đặt mật khẩu mới, người dùng nhập mật khẩu không đạt quy tắc hoặc hai lần nhập khác nhau.</td><td>Báo lỗi tại trường tương ứng. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Thông báo ở bước 3 giống nhau cho mọi Email, không tiết lộ Email đã đăng ký hay chưa.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">OTP gồm 6 chữ số, gửi qua Email, hết hạn sau 5 phút, sai tối đa 5 lần, gửi lại sau ít nhất 60 giây (FR-1.3).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Chỉ tài khoản Hoạt động được đặt lại mật khẩu. Tài khoản Chưa kích hoạt dùng UC02. Tài khoản Đã khóa phải liên hệ trung tâm.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Đặt lại mật khẩu thu hồi mọi phiên đăng nhập của tài khoản (NFR-14).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Gửi OTP bị giới hạn tần suất theo Email (NFR-15). Mật khẩu được băm trước khi lưu (NFR-1).</td></tr>
</table>

<a id="table-2-16"></a>

*Bảng 2-16: Đặc tả use case UC05 Quên mật khẩu*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Email | Email đã đăng ký | Có | Đúng định dạng email, tối đa 254 ký tự | lan.nguyen@example.com |
| 2 | Mã OTP | Gửi qua Email | Có | Đúng 6 chữ số | 482913 |
| 3 | Mật khẩu mới |  | Có | 8–64 ký tự, có ít nhất một chữ cái và một chữ số | Matkhaumoi2026 |
| 4 | Xác nhận mật khẩu |  | Có | Trùng với Mật khẩu mới | Matkhaumoi2026 |

<a id="table-2-17"></a>

*Bảng 2-17: Dữ liệu đầu vào UC05 Quên mật khẩu*


<a id="sec-2-6-7"></a>

### 2.6.7 UC06 – Đổi mật khẩu

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC06</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Đổi mật khẩu</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên, Huấn luyện viên, Lễ tân, Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Người dùng đã đăng nhập đổi mật khẩu bằng cách nhập mật khẩu hiện tại và mật khẩu mới. Nhân sự dùng mật khẩu tạm bắt buộc đổi ở lần đăng nhập đầu.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Người dùng chọn &quot;Đổi mật khẩu&quot; trong menu tài khoản, hoặc nhân sự bị chuyển tới sau khi đăng nhập bằng mật khẩu tạm (UC03).</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Người dùng đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: mật khẩu mới có hiệu lực. Các phiên trên thiết bị khác bị thu hồi, phiên hiện tại giữ nguyên. Cờ mật khẩu tạm (nếu có) được xóa.<br>2. Thất bại: mật khẩu cũ giữ nguyên, các phiên không thay đổi.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.21, FR-1.7, NFR-1, NFR-14</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở menu tài khoản và chọn &quot;Đổi mật khẩu&quot;.</td><td>Hiển thị biểu mẫu Mật khẩu hiện tại, Mật khẩu mới, Xác nhận mật khẩu mới và nút &quot;Lưu&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập đủ ba trường và chọn &quot;Lưu&quot;.</td><td>Kiểm tra mật khẩu mới đạt quy tắc, khác mật khẩu hiện tại và trùng với ô xác nhận.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Kiểm tra mật khẩu hiện tại đúng.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Lưu mật khẩu mới, thu hồi các phiên trên thiết bị khác, giữ phiên hiện tại. Báo &quot;Đổi mật khẩu thành công&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Nhân sự vừa đăng nhập bằng mật khẩu tạm và bị chuyển từ UC03 tới màn hình đổi mật khẩu.</td><td>Hiển thị cùng biểu mẫu kèm lời nhắc &quot;Bạn cần đổi mật khẩu tạm trước khi tiếp tục&quot;. Chưa cho mở chức năng khác. Tiếp tục bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi lưu mật khẩu mới, hệ thống thấy tài khoản đang dùng mật khẩu tạm. Sau khi lưu, hệ thống xóa cờ mật khẩu tạm và chuyển tới trang chủ theo vai trò. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi được yêu cầu đổi mật khẩu tạm, nhân sự chọn &quot;Đăng xuất&quot; thay vì đổi.</td><td>Chuyển sang UC04. Lần đăng nhập sau vẫn bị yêu cầu đổi mật khẩu. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi nhập biểu mẫu đổi mật khẩu, người dùng bỏ trống trường, nhập mật khẩu mới không đạt quy tắc hoặc hai lần nhập khác nhau.</td><td>Báo lỗi tại trường tương ứng. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi nhập biểu mẫu đổi mật khẩu, người dùng nhập mật khẩu mới trùng mật khẩu hiện tại.</td><td>Báo &quot;Mật khẩu mới phải khác mật khẩu hiện tại&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi đổi mật khẩu, người dùng nhập sai mật khẩu hiện tại.</td><td>Báo &quot;Mật khẩu hiện tại không đúng&quot;, không lưu. Không tính vào bộ đếm tạm khóa đăng nhập. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Mật khẩu hiện tại phải đúng. Mật khẩu mới theo quy tắc Mật khẩu và khác mật khẩu hiện tại (FR-1.21).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Đổi mật khẩu thu hồi các phiên trên thiết bị khác, phiên hiện tại giữ nguyên (FR-1.21, NFR-14).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Tài khoản nhân sự có mật khẩu tạm không dùng được chức năng nào khác cho đến khi đổi mật khẩu (FR-1.7).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Mật khẩu được băm trước khi lưu (NFR-1).</td></tr>
</table>

<a id="table-2-18"></a>

*Bảng 2-18: Đặc tả use case UC06 Đổi mật khẩu*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Mật khẩu hiện tại | Mật khẩu đang dùng hoặc mật khẩu tạm | Có | Không rỗng | Matkhau2026 |
| 2 | Mật khẩu mới |  | Có | 8–64 ký tự, có ít nhất một chữ cái và một chữ số, khác mật khẩu hiện tại | Matkhaumoi2026 |
| 3 | Xác nhận mật khẩu mới |  | Có | Trùng với Mật khẩu mới | Matkhaumoi2026 |

<a id="table-2-19"></a>

*Bảng 2-19: Dữ liệu đầu vào UC06 Đổi mật khẩu*


<a id="sec-2-6-8"></a>

### 2.6.8 UC07 – Cập nhật hồ sơ cá nhân

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC07</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Cập nhật hồ sơ cá nhân</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Học viên xem và sửa thông tin cá nhân, mục tiêu tập luyện, ghi chú chấn thương, khai báo sức khỏe, người liên hệ khẩn cấp. Học viên cũng bật hoặc tắt đồng ý dùng dữ liệu cho AI.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên mở &quot;Hồ sơ của tôi&quot;. Hoặc Học viên được chuyển tới sau khi kích hoạt (UC02), hay khi thiếu người liên hệ khẩn cấp lúc mua gói, đăng ký lớp.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Học viên đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: hồ sơ được cập nhật. Thay đổi về đồng ý cho AI có hiệu lực từ thời điểm lưu.<br>2. Thất bại: hồ sơ giữ nguyên giá trị trước khi sửa.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.4, FR-1.5, FR-1.6, FR-1.24, FR-5.7, NFR-4, NFR-21, NFR-22</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Hồ sơ của tôi&quot;.</td><td>Hiển thị mã thành viên, Email đăng nhập (chỉ đọc, kèm nút &quot;Đổi Email&quot;), gói hiện tại và ngày hết hạn. Bên dưới là các trường hồ sơ (bao gồm Số điện thoại tùy chọn) ở bảng dữ liệu và nút &quot;Lưu&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Sửa một hoặc nhiều trường và chọn &quot;Lưu&quot;.</td><td>Kiểm tra từng trường theo bảng dữ liệu đầu vào.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Tính tuổi theo ngày sinh. Nếu dưới 16 tuổi thì kiểm tra đã có tên và SĐT người liên hệ khẩn cấp.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Lưu hồ sơ và báo &quot;Đã cập nhật hồ sơ&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem hồ sơ, Học viên chọn &quot;Đổi Email&quot;.</td><td>Chuyển sang UC08. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Học viên được chuyển tới từ UC15 hoặc UC27 vì dưới 16 tuổi mà thiếu người liên hệ khẩn cấp.</td><td>Hiển thị hồ sơ, đánh dấu hai trường người liên hệ khẩn cấp và nhắc &quot;Vui lòng bổ sung người liên hệ khẩn cấp&quot;. Tiếp tục bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi sửa hồ sơ, Học viên đánh dấu ô &quot;Đồng ý dùng dữ liệu tập luyện cho gợi ý AI&quot; và chọn &quot;Lưu&quot;.</td><td>Lưu như bước 4. Từ thời điểm này, dữ liệu tập luyện đã ẩn danh của Học viên được dùng cho gợi ý AI. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi sửa hồ sơ, Học viên bỏ đánh dấu ô đồng ý cho AI và chọn &quot;Lưu&quot;.</td><td>Lưu như bước 4. Từ thời điểm này, dữ liệu của Học viên không được dùng cho gợi ý AI. Các gợi ý cũ vẫn lưu để đối chiếu. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi sửa hồ sơ, Học viên bỏ trống trường bắt buộc hoặc nhập sai định dạng.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi sửa hồ sơ, Học viên tải ảnh đại diện sai định dạng hoặc lớn hơn 5 MB.</td><td>Báo &quot;Ảnh phải là JPG, PNG hoặc WebP, tối đa 5 MB&quot;, giữ ảnh cũ. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi lưu hồ sơ, Học viên dưới 16 tuổi để trống người liên hệ khẩn cấp.</td><td>Báo &quot;Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp&quot; tại hai trường đó, không lưu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Email đăng nhập và mã thành viên không sửa ở use case này. Đổi Email dùng UC08. Số điện thoại là tùy chọn và sửa trực tiếp tại hồ sơ.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Số điện thoại là tùy chọn, chỉ dùng làm thông tin liên hệ (FR-1.4).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Người dưới 16 tuổi bắt buộc có người liên hệ khẩn cấp (FR-1.5).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Mặc định không đồng ý cho AI. Chỉ dữ liệu đã ẩn danh của Học viên đồng ý mới được dùng cho AI (FR-1.6, FR-5.7, NFR-4).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Ghi chú chấn thương và khai báo sức khỏe chỉ Huấn luyện viên phụ trách, Huấn luyện viên dạy thay trong ngày dạy và Quản lý xem được. Lễ tân không xem được (FR-4.8, NFR-21).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Khai báo sức khỏe không bắt buộc. Có ít nhất một câu Có thì Huấn luyện viên phụ trách thấy cảnh báo trên danh sách học viên, Học viên thấy lời khuyên hỏi ý kiến bác sĩ. Không chặn đăng ký lớp (FR-1.24).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Khai báo sức khỏe không được gửi cho AI (FR-5.7). Chỉ số cơ thể được ghi ở UC50.</td></tr>
</table>

<a id="table-2-20"></a>

*Bảng 2-20: Đặc tả use case UC07 Cập nhật hồ sơ cá nhân*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Họ tên |  | Có | 2–100 ký tự, chữ cái có dấu và khoảng trắng | Nguyễn Thị Lan |
| 2 | Ngày sinh |  | Có | dd/mm/yyyy, không ở tương lai | 15/03/2001 |
| 3 | Giới tính |  | Có | Nam, Nữ hoặc Khác | Nữ |
| 4 | Số điện thoại | Thông tin liên hệ tùy chọn | Không | 10 chữ số, bắt đầu bằng 0 | 0912345678 |
| 5 | Ảnh đại diện |  | Không | JPG, PNG hoặc WebP, tối đa 5 MB |  |
| 6 | Mục tiêu tập luyện | Văn bản tự do | Không | Tối đa 2.000 ký tự | Giảm 5 kg trong 3 tháng |
| 7 | Ghi chú chấn thương | Huấn luyện viên phụ trách xem được (FR-4.8) | Không | Tối đa 2.000 ký tự | Đau gối phải khi chạy |
| 8 | Khai báo sức khỏe | 9 câu Có/Không dựa trên PAR-Q+ (FR-1.24) | Không | Mỗi câu Có hoặc Không hoặc để trống | Bệnh tim hoặc huyết áp cao: Có |
| 9 | Ghi chú sức khỏe | Mô tả thêm khi có câu trả lời Có | Không | Tối đa 2.000 ký tự | Đang dùng thuốc huyết áp |
| 10 | Tên người liên hệ khẩn cấp |  | Có nếu dưới 16 tuổi | 2–100 ký tự, chữ cái có dấu và khoảng trắng | Trần Văn Hùng |
| 11 | SĐT người liên hệ khẩn cấp |  | Có nếu dưới 16 tuổi | 10 chữ số, bắt đầu bằng 0 | 0987654321 |
| 12 | Đồng ý dùng dữ liệu cho AI | Ô đánh dấu | Không | Mặc định không đánh dấu |  |

<a id="table-2-21"></a>

*Bảng 2-21: Dữ liệu đầu vào UC07 Cập nhật hồ sơ cá nhân*


<a id="sec-2-6-9"></a>

### 2.6.9 UC08 – Đổi Email đăng nhập

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC08</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Đổi Email đăng nhập</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên (chính, tự đổi); Lễ tân (đổi hộ, quyền <code>member.change_email</code>); Dịch vụ Email (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Đổi Email đăng nhập của Học viên sang địa chỉ mới, xác minh bằng OTP gửi tới Email mới.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên chọn &quot;Đổi Email&quot; trong &quot;Hồ sơ của tôi&quot;. Hoặc Lễ tân chọn &quot;Đổi Email&quot; trên hồ sơ thành viên khi khách mất quyền truy cập Email cũ.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Học viên tự đổi: tài khoản ở trạng thái Hoạt động. Lễ tân đổi hộ: tài khoản ở trạng thái Hoạt động hoặc Chưa kích hoạt (sửa Email nhập nhầm khi đăng ký hộ).<br>2. Học viên tự đổi thì đã đăng nhập. Lễ tân đổi hộ thì đã đăng nhập, có quyền <code>member.change_email</code> và đã kiểm tra giấy tờ tùy thân của khách.<br>3. Dịch vụ Email đang hoạt động (hoặc bản giả lập được bật).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: Email mới là định danh đăng nhập. Mọi phiên đăng nhập của Học viên bị thu hồi. Thao tác được ghi nhật ký kèm Email cũ và mới.<br>2. Thất bại: Email cũ giữ nguyên, các phiên không thay đổi.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.18, FR-1.3, NFR-14</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Chọn &quot;Đổi Email&quot;.</td><td>Hiển thị biểu mẫu Mật khẩu hiện tại, Email mới và nút &quot;Gửi mã xác thực&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập mật khẩu hiện tại, Email mới và chọn &quot;Gửi mã xác thực&quot;.</td><td>Kiểm tra mật khẩu đúng, Email mới đúng định dạng, khác Email hiện tại và chưa thuộc tài khoản nào (không phân biệt hoa thường).</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Sinh OTP 6 chữ số, gửi qua Email tới địa chỉ mới. Hiển thị ô nhập OTP, đồng hồ đếm ngược 5 phút và nút &quot;Gửi lại mã&quot; (khóa trong 60 giây).</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Nhập OTP nhận được ở Email mới và chọn &quot;Xác nhận&quot;.</td><td>Kiểm tra OTP đúng và còn hạn.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Kiểm tra lại Email mới chưa thuộc tài khoản nào. Cập nhật Email, thu hồi mọi phiên của Học viên, ghi nhật ký. Báo &quot;Đã đổi Email đăng nhập. Vui lòng đăng nhập lại bằng Email mới&quot; và chuyển tới màn hình đăng nhập.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khách mất quyền truy cập Email cũ đến quầy. Lễ tân tìm thành viên (UC10), kiểm tra giấy tờ, chọn &quot;Đổi Email&quot;, nhập Email mới và chọn &quot;Gửi mã xác thực&quot;.</td><td>Kiểm tra Email mới như bước 2, không hỏi mật khẩu. Gửi OTP tới Email mới như bước 3. Tiếp tục bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi đang chờ mã OTP, người dùng chưa nhận được email và chọn &quot;Gửi lại mã&quot; sau khi hết 60 giây chờ.</td><td>Hủy OTP cũ, gửi OTP mới tới Email mới, đặt lại đồng hồ 5 phút. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi Lễ tân đổi hộ, Lễ tân nhập mã OTP do khách đọc lại từ Email mới và chọn &quot;Xác nhận&quot;.</td><td>Kiểm tra OTP như bước 4, rồi cập nhật như bước 5. Nhật ký ghi Lễ tân là người thao tác. Lễ tân ở lại hồ sơ thành viên. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi Học viên tự đổi, Học viên nhập sai mật khẩu hiện tại.</td><td>Báo &quot;Mật khẩu hiện tại không đúng&quot;, không gửi OTP. Không tính vào bộ đếm tạm khóa đăng nhập (như UC06). Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi nhập Email mới, người dùng nhập sai định dạng hoặc trùng Email hiện tại.</td><td>Báo lỗi tại trường Email mới, không gửi OTP. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi nhập Email mới, người dùng nhập Email đã thuộc một tài khoản khác.</td><td>Báo &quot;Email đã được đăng ký&quot;, không gửi OTP. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi gửi mã OTP tới Email mới, Dịch vụ Email báo lỗi. Hệ thống báo &quot;Không gửi được mã xác thực, vui lòng thử lại sau&quot;. Email giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi nhập mã OTP, người dùng nhập sai mã.</td><td>Báo &quot;Mã xác thực không đúng&quot; kèm số lần thử còn lại. Chưa đủ 5 lần sai thì quay lại bước 4 của luồng cơ bản. Sai đến lần thứ 5 thì hủy OTP, người dùng phải chọn &quot;Gửi lại mã&quot; để nhận mã mới.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi nhập mã OTP, người dùng nhập mã sau khi đã hết 5 phút.</td><td>Báo &quot;Mã xác thực đã hết hạn&quot; và yêu cầu chọn &quot;Gửi lại mã&quot; để nhận mã mới. Quay lại bước 4 của luồng cơ bản sau khi có mã mới.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Khi cập nhật Email, hệ thống phát hiện Email mới vừa được dùng cho một tài khoản khác trong lúc đang xác minh. Hệ thống báo &quot;Email đã được đăng ký&quot;, không cập nhật, các phiên giữ nguyên. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">OTP luôn gửi tới Email mới, để xác minh người dùng sở hữu Email mới (FR-1.18).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Email mới phải chưa thuộc tài khoản nào (không phân biệt hoa thường) (FR-1.18).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Học viên tự đổi phải nhập đúng mật khẩu hiện tại. Lễ tân đổi hộ không cần mật khẩu nhưng phải kiểm tra giấy tờ tùy thân trước.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Đổi Email thu hồi mọi phiên đăng nhập của Học viên (NFR-14). Mã thành viên không đổi.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Đổi Email được ghi nhật ký kèm người thao tác, Email cũ và Email mới.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">OTP theo quy tắc của FR-1.3.</td></tr>
</table>

<a id="table-2-22"></a>

*Bảng 2-22: Đặc tả use case UC08 Đổi Email đăng nhập*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Mật khẩu hiện tại |  | Có nếu Học viên tự đổi | Không rỗng | Matkhau2026 |
| 2 | Email mới |  | Có | Đúng định dạng email, tối đa 254 ký tự, khác Email hiện tại, chưa được dùng | lan.moi@example.com |
| 3 | Mã OTP | Gửi qua Email tới địa chỉ mới | Có | Đúng 6 chữ số | 731205 |

<a id="table-2-23"></a>

*Bảng 2-23: Dữ liệu đầu vào UC08 Đổi Email đăng nhập*


<a id="sec-2-6-10"></a>

### 2.6.10 UC09 – Đăng ký tài khoản hộ

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC09</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Đăng ký tài khoản hộ</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Lễ tân (chính, quyền <code>member.register</code>); Dịch vụ Email (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Lễ tân tạo tài khoản Học viên cho khách tại quầy. Khách nhận Email hướng dẫn để tự kích hoạt sau.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Khách đến quầy muốn mua gói hoặc đăng ký lớp nhưng chưa có tài khoản. Lễ tân chọn &quot;Thêm thành viên&quot;.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Lễ tân đã đăng nhập và có quyền <code>member.register</code>.<br>2. Khách cung cấp Email và thông tin cá nhân.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: tài khoản Học viên Chưa kích hoạt được tạo, có mã thành viên. Thao tác được ghi nhật ký. Khách nhận Email hướng dẫn kích hoạt.<br>2. Thất bại: không có tài khoản nào được tạo.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.2, FR-1.5</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Thành viên&quot; và chọn &quot;Thêm thành viên&quot;.</td><td>Hiển thị biểu mẫu Họ tên, Email, Ngày sinh, Giới tính, Số điện thoại (tùy chọn), Người liên hệ khẩn cấp và nút &quot;Lưu&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập thông tin của khách và chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Tính tuổi theo ngày sinh. Dưới 16 tuổi thì kiểm tra đã có người liên hệ khẩn cấp. Kiểm tra Email chưa thuộc tài khoản nào (không phân biệt hoa thường).</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Tạo tài khoản Học viên Chưa kích hoạt, sinh mã thành viên, lưu hồ sơ, ghi nhật ký.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Gửi Email hướng dẫn kích hoạt tới Email của khách.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Báo &quot;Đã thêm thành viên&quot;. Hiển thị hồ sơ thành viên mới gồm mã thành viên, trạng thái Chưa kích hoạt, nút &quot;Bán gói&quot; và &quot;Đăng ký lớp&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi tra cứu ở UC10 không thấy thành viên, Lễ tân chọn &quot;Thêm thành viên&quot; từ kết quả tìm kiếm.</td><td>Hiển thị biểu mẫu như bước 1, điền sẵn Email hoặc SĐT nếu từ khóa tìm kiếm khớp định dạng. Tiếp tục bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Sau khi thêm thành viên, Lễ tân chọn &quot;Bán gói&quot;.</td><td>Chuyển sang UC15 với thành viên vừa tạo. Nút chỉ hiển thị khi Lễ tân có quyền <code>membership.sell</code>. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Sau khi thêm thành viên, Lễ tân chọn &quot;Đăng ký lớp&quot;.</td><td>Chuyển sang UC27 với thành viên vừa tạo. Nút chỉ hiển thị khi Lễ tân có quyền <code>enrollment.create</code>. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi nhập thông tin khách, Lễ tân bỏ trống trường bắt buộc hoặc nhập sai định dạng.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi lưu, khách dưới 16 tuổi mà Lễ tân chưa nhập người liên hệ khẩn cấp.</td><td>Báo &quot;Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp&quot;, không lưu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi lưu, Lễ tân nhập Email đã thuộc một tài khoản.</td><td>Báo &quot;Email đã được đăng ký&quot;, không tạo tài khoản. Nếu đó là tài khoản Học viên thì kèm liên kết tới hồ sơ thành viên. Lễ tân sửa Email và quay lại bước 2 của luồng cơ bản, hoặc mở hồ sơ đã có và use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi gửi Email hướng dẫn kích hoạt, Dịch vụ Email báo lỗi. Tài khoản vẫn được tạo, thư hướng dẫn được xếp hàng gửi lại (NFR-18). Tiếp tục bước 6 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Tài khoản do Lễ tân tạo ở trạng thái Chưa kích hoạt. Khách tự kích hoạt bằng UC02 (FR-1.2).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Tài khoản Chưa kích hoạt không đăng nhập được, nhưng mua gói và đăng ký lớp tại quầy được (FR-1.2).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Email là định danh duy nhất (không phân biệt hoa thường). Mỗi Email chỉ thuộc một tài khoản.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Số điện thoại là thông tin liên hệ tùy chọn, không bắt buộc (FR-1.4).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Người dưới 16 tuổi bắt buộc có người liên hệ khẩn cấp (FR-1.5).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Thư hướng dẫn kích hoạt gửi qua Email. Tạo tài khoản Học viên được ghi nhật ký.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Mã thành viên do hệ thống sinh theo dạng M + 6 chữ số, không đổi.</td></tr>
</table>

<a id="table-2-24"></a>

*Bảng 2-24: Đặc tả use case UC09 Đăng ký tài khoản hộ*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Họ tên | Họ và tên đầy đủ | Có | 2–100 ký tự, chữ cái có dấu và khoảng trắng | Nguyễn Thị Lan |
| 2 | Email | Định danh đăng nhập của khách | Có | Đúng định dạng email, tối đa 254 ký tự, chưa được dùng | lan.nguyen@example.com |
| 3 | Ngày sinh |  | Có | dd/mm/yyyy, không ở tương lai | 15/03/2012 |
| 4 | Giới tính |  | Có | Nam, Nữ hoặc Khác | Nữ |
| 5 | Số điện thoại | Thông tin liên hệ tùy chọn | Không | 10 chữ số, bắt đầu bằng 0 | 0912345678 |
| 6 | Tên người liên hệ khẩn cấp |  | Có nếu dưới 16 tuổi | 2–100 ký tự, chữ cái có dấu và khoảng trắng | Trần Văn Hùng |
| 7 | SĐT người liên hệ khẩn cấp |  | Có nếu dưới 16 tuổi | 10 chữ số, bắt đầu bằng 0 | 0987654321 |

<a id="table-2-25"></a>

*Bảng 2-25: Dữ liệu đầu vào UC09 Đăng ký tài khoản hộ*


<a id="sec-2-6-11"></a>

### 2.6.11 UC10 – Tra cứu thành viên và ghi nhận lượt vào

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC10</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Tra cứu thành viên và ghi nhận lượt vào</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Lễ tân (quyền lõi <code>member.view</code>; ghi lượt vào cần <code>checkin.create</code>); Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Lễ tân tìm thành viên để xem tình trạng gói và lớp, rồi ghi nhận lượt vào khi thành viên đến trung tâm.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Thành viên đến quầy, hoặc Lễ tân cần xem thông tin một thành viên.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Lễ tân hoặc Quản lý đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: người dùng thấy hồ sơ thành viên. Nếu chọn ghi lượt vào thì một lượt vào được lưu kèm thời điểm và người ghi.<br>2. Thất bại: không có lượt vào nào được lưu.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.11, FR-1.17, BR-13</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Thành viên &gt; Tra cứu&quot;, nhập Email, SĐT, mã thành viên hoặc họ tên.</td><td>Tìm theo Email, SĐT, mã thành viên hoặc họ tên, không phân biệt hoa thường. Hiển thị tối đa 5 kết quả mỗi trang gồm họ tên, mã, Email, SĐT (nếu có), trạng thái tài khoản và trạng thái gói.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn một thành viên.</td><td>Hiển thị họ tên, ảnh, mã thành viên, trạng thái tài khoản, gói hiện tại và ngày hết hạn, gói nối tiếp. Kèm các lớp đang học, lượt vào gần nhất và nút &quot;Ghi nhận lượt vào&quot;.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn &quot;Ghi nhận lượt vào&quot;.</td><td>Kiểm tra thành viên chưa có lượt vào trong 30 phút gần nhất.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Lưu lượt vào gồm thời điểm và người ghi. Cập nhật mục lượt vào gần nhất và báo &quot;Đã ghi nhận lượt vào&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi tìm kiếm, có hơn 5 kết quả. Hệ thống hiển thị 5 dòng đầu và cho phép chuyển trang. Lễ tân chọn một dòng và tiếp tục bước 2 của luồng cơ bản, hoặc nhập lại từ khóa ở bước 1.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi hiển thị hồ sơ, gói của thành viên đã hết hạn hoặc thành viên chưa có gói. Hệ thống hiển thị cảnh báo nổi bật kèm nút &quot;Bán gói&quot; (UC15). Lễ tân vẫn ghi được lượt vào. Tiếp tục bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Sau khi xem hồ sơ, Lễ tân chỉ cần thông tin và không chọn &quot;Ghi nhận lượt vào&quot;.</td><td>Không lưu gì. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi ghi lượt vào, thành viên đã có lượt vào trong 30 phút gần nhất. Hệ thống hỏi &quot;Thành viên đã có lượt vào lúc hh:mm. Vẫn ghi thêm?&quot;. Lễ tân chọn &quot;Ghi thêm&quot; thì tiếp tục bước 4 của luồng cơ bản. Chọn &quot;Hủy&quot; thì không ghi và use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi tra cứu, Lễ tân để trống từ khóa hoặc chỉ nhập khoảng trắng.</td><td>Vô hiệu hóa nút Tra cứu và không gửi yêu cầu tìm kiếm. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi tìm kiếm, không có thành viên nào khớp từ khóa. Hệ thống báo &quot;Không tìm thấy thành viên&quot; và gợi ý &quot;Thêm thành viên&quot; (UC09) nếu Lễ tân có quyền <code>member.register</code>. Lễ tân nhập lại từ khóa ở bước 1 của luồng cơ bản, hoặc use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Hạn sử dụng hiển thị là ngày cuối chuỗi đã thanh toán theo UC15.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Tra cứu theo Email, SĐT, mã thành viên hoặc họ tên (FR-1.11).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Lượt vào chỉ để ghi nhận và thống kê, không chặn ai, không ảnh hưởng gói, không ghi giờ ra (FR-1.17, BR-13).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Lễ tân không có quyền <code>checkin.create</code> thì không thấy nút &quot;Ghi nhận lượt vào&quot;, API trả mã lỗi 403.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Màn hình của Lễ tân không hiển thị ghi chú chấn thương (FR-4.8).</td></tr>
</table>

<a id="table-2-26"></a>

*Bảng 2-26: Đặc tả use case UC10 Tra cứu thành viên và ghi nhận lượt vào*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Từ khóa tìm kiếm | Email, SĐT, mã thành viên hoặc họ tên | Có | Không để trống, tối đa 100 ký tự | An |

<a id="table-2-27"></a>

*Bảng 2-27: Dữ liệu đầu vào UC10 Tra cứu thành viên và ghi nhận lượt vào*


<a id="sec-2-6-12"></a>

### 2.6.12 UC11 – Quản lý thành viên

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC11</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quản lý thành viên</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý; Lễ tân (xem cần quyền lõi <code>member.view</code>, sửa hồ sơ cần <code>member.edit</code>, khóa hoặc mở khóa cần <code>member.lock</code>)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý xem danh sách Học viên, lọc theo trạng thái gói và lớp đang học. Quản lý sửa hồ sơ, khóa hoặc mở khóa tài khoản kèm lý do.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Quản lý cần rà soát thành viên, sửa thông tin sai, hoặc khóa một tài khoản vi phạm.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Người dùng đã đăng nhập với vai trò Quản lý, hoặc Lễ tân có quyền tương ứng với thao tác.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: thay đổi được lưu và ghi nhật ký. Học viên bị khóa không đăng nhập được, gói và lớp đã trả giữ nguyên.<br>2. Thất bại: hồ sơ và trạng thái tài khoản giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.15, FR-1.5, NFR-11, NFR-14</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Thành viên &gt; Danh sách&quot;.</td><td>Hiển thị danh sách gồm mã, họ tên, Email, SĐT (nếu có), trạng thái tài khoản, trạng thái gói, ngày hết hạn, số lớp đang học. Có ô tìm kiếm, bộ lọc và phân trang 5 dòng.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn bộ lọc trạng thái gói, lớp đang học hoặc trạng thái tài khoản.</td><td>Hiển thị danh sách đã lọc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn một thành viên và chọn &quot;Sửa hồ sơ&quot;.</td><td>Hiển thị biểu mẫu Họ tên, Ngày sinh, Giới tính, Số điện thoại (tùy chọn), Ảnh, Mục tiêu tập luyện, Ghi chú chấn thương (không hiển thị với Lễ tân), Người liên hệ khẩn cấp.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Sửa thông tin và chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu như UC07, gồm quy tắc người liên hệ khẩn cấp cho người dưới 16 tuổi.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Lưu hồ sơ, ghi nhật ký giá trị cũ và mới. Báo &quot;Đã cập nhật hồ sơ thành viên&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem danh sách, người dùng nhập Email, SĐT, mã thành viên hoặc họ tên vào ô tìm kiếm.</td><td>Hiển thị các thành viên khớp từ khóa, giữ bộ lọc đang chọn. Tiếp tục bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi chọn thành viên, người dùng chọn một thành viên Hoạt động, chọn &quot;Khóa tài khoản&quot; và nhập lý do.</td><td>Hỏi xác nhận. Sau khi xác nhận, tài khoản chuyển Đã khóa, mọi phiên bị thu hồi, ghi nhật ký kèm lý do. Gói và lớp đã trả giữ nguyên. Báo &quot;Đã khóa tài khoản&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi chọn thành viên, người dùng chọn một thành viên Đã khóa, chọn &quot;Mở khóa&quot; và nhập lý do.</td><td>Tài khoản chuyển Hoạt động, ghi nhật ký kèm lý do. Báo &quot;Đã mở khóa tài khoản&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xem hồ sơ thành viên, người dùng chọn &quot;Đổi Email&quot;.</td><td>Chuyển sang UC08 (luồng Lễ tân đổi hộ). Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi lọc danh sách, không có thành viên nào phù hợp. Hệ thống báo &quot;Không có thành viên phù hợp với bộ lọc&quot; kèm nút &quot;Xóa bộ lọc&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi khóa hoặc mở khóa, người dùng không nhập lý do hoặc nhập lý do dưới 5 ký tự.</td><td>Báo &quot;Vui lòng nhập lý do (5–500 ký tự)&quot;, không đổi trạng thái. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi được hỏi xác nhận khóa tài khoản, người dùng chọn &quot;Hủy&quot;.</td><td>Đóng hộp xác nhận, trạng thái tài khoản giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi sửa hồ sơ, người dùng bỏ trống trường bắt buộc hoặc nhập sai định dạng.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi sửa hồ sơ của thành viên dưới 16 tuổi, người dùng để trống người liên hệ khẩn cấp.</td><td>Báo &quot;Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp&quot;, không lưu. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Quản lý xem lịch sử và khai báo PAR-Q+ đã có kể cả khi tài khoản bị khóa hoặc chưa kích hoạt. Danh sách hội viên không hiển thị tình trạng khai báo và tách ngày hết hạn thành cột riêng bên cạnh trạng thái gói. Phân biệt chưa khai báo, chưa đo và lỗi tải. Không mở thêm quyền chỉnh sửa (NFR-21).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Khóa hoặc mở khóa tài khoản Học viên bắt buộc nhập lý do (FR-1.15).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Học viên bị khóa không đăng nhập được. Gói và lớp đã trả giữ nguyên (FR-1.15). Khóa thu hồi mọi phiên (NFR-14).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Chỉ khóa được tài khoản Hoạt động, chỉ mở khóa được tài khoản Đã khóa. Khóa tài khoản có bước xác nhận (NFR-11).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Email đăng nhập, mã thành viên và sự đồng ý cho AI không sửa ở đây. Email đổi qua UC08, đồng ý cho AI do Học viên tự đổi ở UC07.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Lễ tân không thấy và không sửa ghi chú chấn thương (FR-4.8).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Lễ tân thiếu quyền <code>member.edit</code> hoặc <code>member.lock</code> thì nút tương ứng bị ẩn, API trả mã lỗi 403.</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Sửa hồ sơ, khóa, mở khóa Học viên được ghi nhật ký.</td></tr>
</table>

<a id="table-2-28"></a>

*Bảng 2-28: Đặc tả use case UC11 Quản lý thành viên*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Trạng thái gói | Bộ lọc | Không | Đang sử dụng, Đã hết hạn hoặc Chưa có gói | Đang sử dụng |
| 2 | Lớp đang học | Bộ lọc theo lớp | Không | Một lớp trong danh sách lớp Mở đăng ký hoặc Đang diễn ra | Bơi cơ bản 12 buổi – tối 2-4-6 |
| 3 | Trạng thái tài khoản | Bộ lọc | Không | Chưa kích hoạt, Hoạt động hoặc Đã khóa | Hoạt động |
| 4 | Các trường hồ sơ | Họ tên, ngày sinh, giới tính, số điện thoại (tùy chọn), ảnh, mục tiêu, ghi chú chấn thương, người liên hệ khẩn cấp | Như UC07 | Như bảng dữ liệu của UC07 |  |
| 5 | Lý do | Lý do khóa hoặc mở khóa | Có khi khóa hoặc mở khóa | 5–500 ký tự | Gây rối nhiều lần tại phòng tập |

<a id="table-2-29"></a>

*Bảng 2-29: Dữ liệu đầu vào UC11 Quản lý thành viên*


<a id="sec-2-6-13"></a>

### 2.6.13 UC12 – Quản lý tài khoản nhân sự

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC12</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quản lý tài khoản nhân sự</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý tạo, xem, sửa, khóa, mở khóa tài khoản Huấn luyện viên, Lễ tân, Quản lý và đặt lại mật khẩu cho nhân sự.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Trung tâm tuyển thêm nhân sự, nhân sự nghỉ việc, hoặc nhân sự quên mật khẩu.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Quản lý đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: tài khoản được tạo hoặc cập nhật. Tạo, khóa, mở khóa, đặt lại mật khẩu được ghi nhật ký.<br>2. Thất bại: tài khoản giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.7, FR-1.19, NFR-11, NFR-14</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Nhân sự&quot;.</td><td>Hiển thị danh sách gồm họ tên, Email, SĐT (nếu có), vai trò, trạng thái. Có bộ lọc theo vai trò và trạng thái, ô tìm kiếm và nút &quot;Thêm nhân sự&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Thêm nhân sự&quot;.</td><td>Hiển thị biểu mẫu Họ tên, Email, Số điện thoại (tùy chọn), Vai trò (Huấn luyện viên, Lễ tân hoặc Quản lý).</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập thông tin và chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu và kiểm tra Email chưa thuộc tài khoản nào (không phân biệt hoa thường).</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Tạo tài khoản Hoạt động với mật khẩu tạm ngẫu nhiên, đánh dấu phải đổi ở lần đăng nhập đầu. Nếu là Huấn luyện viên thì tạo hồ sơ Huấn luyện viên trống. Ghi nhật ký.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Hiển thị mật khẩu tạm một lần kèm nút &quot;Sao chép&quot; và cảnh báo &quot;Mật khẩu này sẽ không hiển thị lại&quot;. Quản lý trao mật khẩu cho nhân sự.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem danh sách nhân sự, Quản lý chọn một nhân sự, chọn &quot;Sửa&quot;, đổi họ tên hoặc số điện thoại rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu như bước 3, lưu thay đổi và báo &quot;Đã cập nhật nhân sự&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi xem danh sách nhân sự, Quản lý chọn một nhân sự Hoạt động, chọn &quot;Khóa tài khoản&quot; và nhập lý do.</td><td>Kiểm tra điều kiện khóa, hỏi xác nhận. Sau khi xác nhận, tài khoản chuyển Đã khóa, mọi phiên bị thu hồi, ghi nhật ký kèm lý do. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi xem danh sách nhân sự, Quản lý chọn một nhân sự Đã khóa và chọn &quot;Mở khóa&quot;.</td><td>Tài khoản trở lại Hoạt động, ghi nhật ký. Báo &quot;Đã mở khóa tài khoản&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xem danh sách nhân sự, Quản lý chọn một nhân sự và chọn &quot;Đặt lại mật khẩu&quot;.</td><td>Hỏi xác nhận. Sinh mật khẩu tạm mới như bước 4 và 5, thu hồi mọi phiên của nhân sự đó, ghi nhật ký. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi xem danh sách nhân sự, Quản lý chọn một Huấn luyện viên và chọn &quot;Hồ sơ HLV&quot;.</td><td>Chuyển sang UC18 để Quản lý sửa hồ sơ công khai của Huấn luyện viên. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi khóa tài khoản, Quản lý chọn khóa chính tài khoản của mình.</td><td>Báo &quot;Bạn không thể tự khóa tài khoản của mình&quot;. Trạng thái giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi khóa tài khoản, Quản lý chọn khóa Quản lý hoạt động cuối cùng.</td><td>Báo &quot;Hệ thống cần ít nhất một Quản lý hoạt động&quot;. Trạng thái giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi khóa tài khoản, Quản lý chọn khóa một Huấn luyện viên còn buổi chưa diễn ra (buổi phụ trách hoặc buổi dạy thay).</td><td>Báo &quot;Huấn luyện viên còn buổi chưa diễn ra&quot; kèm danh sách buổi và liên kết đổi Huấn luyện viên, gán dạy thay (UC31). Không khóa. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi khóa tài khoản, Quản lý không nhập lý do hoặc nhập lý do dưới 5 ký tự.</td><td>Báo &quot;Vui lòng nhập lý do (5–500 ký tự)&quot;, không khóa. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi được hỏi xác nhận khóa tài khoản hoặc đặt lại mật khẩu, Quản lý chọn &quot;Hủy&quot;.</td><td>Đóng hộp xác nhận, tài khoản giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi thêm hoặc sửa nhân sự, Quản lý bỏ trống trường bắt buộc hoặc nhập sai định dạng.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2">Khi thêm nhân sự, Quản lý nhập Email đã thuộc một tài khoản.</td><td>Báo &quot;Email đã được đăng ký&quot;, không tạo tài khoản. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Quản lý gán một hoặc nhiều bộ môn đang hoạt động khi tạo hoặc sửa Huấn luyện viên. Có thể để trống nếu chưa phân công dạy thay. Chỉ danh sách này xác định điều kiện chuyên môn dạy thay tại UC31. Nội dung chuyên môn do Huấn luyện viên tự giới thiệu không thay đổi danh sách.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Tài khoản mới có mật khẩu tạm, bắt đổi ở lần đăng nhập đầu (FR-1.7). Mật khẩu tạm chỉ hiển thị một lần.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Quản lý đầu tiên được tạo sẵn bằng dữ liệu khởi tạo (FR-1.7).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Không ai tự khóa được tài khoản của mình. Hệ thống luôn còn ít nhất một Quản lý hoạt động (FR-1.7).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Không khóa được Huấn luyện viên còn buổi chưa diễn ra, kể cả buổi dạy thay. Quản lý phải đổi Huấn luyện viên hoặc gán dạy thay trước (FR-1.7, FR-2.20, FR-2.21).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Khóa tài khoản và đặt lại mật khẩu thu hồi mọi phiên của người đó (NFR-14). Khóa có bước xác nhận (NFR-11).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Tạo Huấn luyện viên thì tạo kèm hồ sơ Huấn luyện viên trống để Quản lý cập nhật (FR-1.19).</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Mỗi tài khoản có đúng một vai trò. Vai trò và Email đăng nhập không sửa ở luồng &quot;Sửa&quot;.</td></tr>
</table>

<a id="table-2-30"></a>

*Bảng 2-30: Đặc tả use case UC12 Quản lý tài khoản nhân sự*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Bộ môn được dạy thay | Chỉ dành cho Huấn luyện viên | Không | Chọn các môn hoạt động, không trùng | Bơi lội |
| 2 | Họ tên |  | Có | 2–100 ký tự, chữ cái có dấu và khoảng trắng | Lê Minh Tuấn |
| 3 | Email | Định danh đăng nhập | Có | Đúng định dạng email, tối đa 254 ký tự, chưa được dùng | coach.an@kinetra.vn |
| 4 | Số điện thoại | Thông tin liên hệ tùy chọn | Không | 10 chữ số, bắt đầu bằng 0 | 0903456789 |
| 5 | Vai trò |  | Có | Huấn luyện viên, Lễ tân hoặc Quản lý | Huấn luyện viên |
| 6 | Lý do khóa |  | Có khi khóa | 5–500 ký tự | Nghỉ việc từ 01/12/2026 |

<a id="table-2-31"></a>

*Bảng 2-31: Dữ liệu đầu vào UC12 Quản lý tài khoản nhân sự*


<a id="sec-2-6-14"></a>

### 2.6.14 UC13 – Phân quyền vai trò

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC13</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Phân quyền vai trò</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý bật hoặc tắt các quyền trong danh mục quyền cấu hình được cho vai trò Huấn luyện viên và Lễ tân.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Trung tâm muốn giao thêm hoặc thu hẹp việc mà Huấn luyện viên hay Lễ tân được làm.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Quản lý đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: quyền mới có hiệu lực ngay với mọi tài khoản của vai trò đó. Thay đổi được ghi nhật ký kèm giá trị cũ và mới.<br>2. Thất bại: quyền của các vai trò giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.8, NFR-10, NFR-16</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Phân quyền&quot;.</td><td>Hiển thị bảng quyền theo nhóm, cột Huấn luyện viên và Lễ tân. Ô của quyền không áp cho vai trò thì không hiển thị. Quyền lõi hiển thị bật và bị khóa.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Bật hoặc tắt một số quyền và chọn &quot;Lưu&quot;.</td><td>Áp quy tắc phụ thuộc. Bật quyền con thì tự bật quyền cha, tắt quyền cha thì tự tắt quyền con.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Hiển thị danh sách thay đổi theo vai trò, gồm cả quyền bị bật hoặc tắt theo phụ thuộc, kèm nút &quot;Xác nhận&quot; và &quot;Hủy&quot;.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Xác nhận&quot;.</td><td>Lưu quyền, làm mới bộ nhớ đệm quyền, ghi nhật ký giá trị cũ và mới. Báo &quot;Đã cập nhật phân quyền&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem bảng quyền, Quản lý chọn &quot;Khôi phục mặc định&quot; cho một vai trò.</td><td>Tính các quyền sẽ thay đổi so với mặc định và hiển thị danh sách như bước 3. Tiếp tục bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi chỉnh bảng quyền, Quản lý thử tắt một quyền lõi.</td><td>Ô bị khóa, không tác động được. Quyền lõi luôn bật. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Quản lý chọn &quot;Lưu&quot; khi không có ô nào thay đổi, hoặc chọn &quot;Khôi phục mặc định&quot; khi quyền của vai trò đã ở mặc định.</td><td>Báo &quot;Không có thay đổi để lưu&quot;. Quyền giữ nguyên. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi xem danh sách thay đổi, Quản lý chọn &quot;Hủy&quot; thay vì &quot;Xác nhận&quot;.</td><td>Đóng danh sách, bảng quyền trở về trạng thái đã lưu. Không thay đổi gì. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Chỉ cấu hình quyền cho Huấn luyện viên và Lễ tân. Quyền của Quản lý và Học viên cố định.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Mỗi quyền chỉ hiển thị ở cột của vai trò được phép nhận nó, nên không thể cấp sai.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Quyền lõi luôn bật (<code>member.view</code>, <code>attendance.own</code>, <code>plan.manage</code>).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Quyền phụ thuộc: <code>receipt.void</code> cần <code>receipt.print</code>, <code>health.record</code> cần <code>health.view</code> (quyền <code>message.email</code> đã tắt do tin nhắn lớp chỉ gửi trong ứng dụng).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Đổi quyền có hiệu lực ngay, kể cả với người đang đăng nhập, ở yêu cầu kế tiếp. Kiểm tra quyền thực hiện ở máy chủ (NFR-16).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Quyền bị tắt thì nút tương ứng bị ẩn (NFR-10), API trả mã lỗi 403.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Không tạo vai trò mới, không cấp quyền riêng cho từng người.</td></tr>
</table>

<a id="table-2-32"></a>

*Bảng 2-32: Đặc tả use case UC13 Phân quyền vai trò*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Trạng thái quyền | Mỗi ô theo mã quyền và vai trò | Có | Bật hoặc Tắt. Quyền lõi luôn Bật | `member.edit` cho Lễ tân: Bật |

<a id="table-2-33"></a>

*Bảng 2-33: Dữ liệu đầu vào UC13 Phân quyền vai trò*


<a id="sec-2-6-15"></a>

### 2.6.15 UC14 – Quản lý danh mục gói thành viên

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC14</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quản lý danh mục gói thành viên</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý thêm, sửa, ngừng bán, bán lại hoặc xóa gói thành viên trong danh mục, gồm tên, giá, thời hạn và mô tả.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Trung tâm ra gói mới, đổi giá, hoặc thôi bán một gói.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Quản lý đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: danh mục gói được cập nhật. Mọi thao tác thêm, sửa, ngừng bán, bán lại, xóa gói đều được ghi nhật ký.<br>2. Thất bại: danh mục giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.9, FR-1.12, BR-10</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Danh mục &gt; Gói thành viên&quot;.</td><td>Hiển thị danh sách gói gồm tên, giá, thời hạn, số gói đã bán, trạng thái, cùng ô tìm kiếm và nút &quot;Thêm gói&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Thêm gói&quot;.</td><td>Hiển thị biểu mẫu Tên gói, Giá, Thời hạn (số ngày), Mô tả.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập thông tin và chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu và kiểm tra tên gói chưa tồn tại.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Lưu gói ở trạng thái Đang bán, ghi nhật ký, cập nhật danh sách và báo &quot;Đã thêm gói thành viên&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn một gói, chọn &quot;Sửa&quot;, đổi thông tin rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra như bước 3, lưu và ghi nhật ký giá trị cũ và mới. Đơn và gói của Học viên đã tạo giữ nguyên giá và thời hạn cũ. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn một gói Đang bán và chọn &quot;Ngừng bán&quot;.</td><td>Hỏi xác nhận. Sau khi xác nhận, gói chuyển Ngừng bán, ghi nhật ký. Gói không còn hiển thị ở UC15 và UC19. Gói Học viên đã mua không bị ảnh hưởng. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn một gói Ngừng bán và chọn &quot;Bán lại&quot;.</td><td>Gói chuyển Đang bán, ghi nhật ký. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn một gói chưa từng bán và chọn &quot;Xóa&quot;.</td><td>Hỏi xác nhận. Sau khi xác nhận, xóa gói, ghi nhật ký và báo &quot;Đã xóa gói thành viên&quot;. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn &quot;Xóa&quot; một gói đã từng bán.</td><td>Báo &quot;Gói đã từng được bán, không thể xóa&quot; và gợi ý &quot;Ngừng bán&quot;. Danh mục giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi được hỏi xác nhận ngừng bán hoặc xóa gói, Quản lý chọn &quot;Hủy&quot;.</td><td>Đóng hộp xác nhận. Danh mục giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi thêm hoặc sửa gói, Quản lý bỏ trống trường bắt buộc hoặc nhập sai định dạng.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi thêm hoặc sửa gói, Quản lý nhập thời hạn ngoài khoảng 1–180 ngày.</td><td>Báo &quot;Thời hạn phải từ 1 đến 180 ngày&quot;, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi thêm hoặc sửa gói, Quản lý nhập tên trùng với một gói đã có (không phân biệt hoa thường).</td><td>Báo &quot;Tên gói đã tồn tại&quot;, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Gói bán theo thời hạn, từ 1 đến 180 ngày (FR-1.9, BR-10).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Đổi giá hoặc thời hạn không ảnh hưởng đơn và gói đã tạo.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Gói đã từng bán thì không xóa, chỉ ngừng bán.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Chỉ gói Đang bán hiển thị cho Khách, Học viên và Lễ tân khi mua gói.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Thêm, sửa, ngừng bán, bán lại và xóa gói đều được ghi nhật ký (mục <a href="#nhat-ky">2.11</a>).</td></tr>
</table>

<a id="table-2-34"></a>

*Bảng 2-34: Đặc tả use case UC14 Quản lý danh mục gói thành viên*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Tên gói |  | Có | 1–150 ký tự, duy nhất | Gói 3 tháng |
| 2 | Giá | VND | Có | Số nguyên, lớn hơn 0 | 1.200.000 ₫ |
| 3 | Thời hạn | Số ngày sử dụng | Có | Số nguyên, 1–180 | 90 |
| 4 | Mô tả | Giới thiệu quyền lợi của gói | Không | Tối đa 2.000 ký tự | Tập không giới hạn khu gym và hồ bơi trong giờ mở cửa |

<a id="table-2-35"></a>

*Bảng 2-35: Dữ liệu đầu vào UC14 Quản lý danh mục gói thành viên*


<a id="sec-2-6-16"></a>

### 2.6.16 UC15 – Mua gói thành viên

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC15</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Mua gói thành viên</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên; Lễ tân (quyền <code>membership.sell</code>, tạo QR tại quầy cần <code>payment.qr</code>, thu tiền mặt cần <code>payment.cash</code>); Dịch vụ thanh toán VietQR (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Học viên tự mua hoặc Lễ tân bán hộ một gói thành viên theo thời hạn, trả bằng QR hoặc tiền mặt. Gói mới bắt đầu ngay hoặc nối tiếp gói đang có.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên chọn &quot;Mua gói&quot;, hoặc Lễ tân chọn &quot;Bán gói&quot; trên hồ sơ thành viên.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Học viên tự mua thì đã đăng nhập, tài khoản Hoạt động.<br>2. Lễ tân bán hộ thì đã đăng nhập, có quyền <code>membership.sell</code>. Tài khoản Học viên ở trạng thái Hoạt động hoặc Chưa kích hoạt.<br>3. Danh mục có ít nhất một gói Đang bán.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: đơn Đã thanh toán. Gói Đang hiệu lực hoặc Chờ hiệu lực, biên nhận được phát hành, Học viên nhận thông báo qua email và ứng dụng.<br>2. Thất bại: không có gói mới nào có hiệu lực. Đơn (nếu đã tạo) ở trạng thái Hết hạn, Đã hủy hoặc Chờ đối soát. Gói gắn với đơn chuyển Đã hủy.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.5, FR-1.10, FR-1.12, FR-3.1, FR-3.3, FR-3.6, FR-3.7, BR-1, BR-4, BR-10, BR-11</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Chọn &quot;Mua gói&quot; hoặc &quot;Bán gói&quot;.</td><td>Hiển thị các gói Đang bán gồm tên, giá, thời hạn, mô tả. Kèm gói hiện tại và ngày hết hạn cuối cùng của Học viên (nếu có).</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn một gói.</td><td>Kiểm tra Học viên dưới 16 tuổi đã có người liên hệ khẩn cấp. Tính ngày bắt đầu là hôm nay nếu không còn gói, hoặc ngày ngay sau ngày hết hạn cuối cùng nếu còn gói. Tính ngày hết hạn theo thời hạn của gói.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Kiểm tra tổng thời gian từ hôm nay đến ngày hết hạn mới không vượt trần cấu hình (mặc định 180 ngày) (BR-10).</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Hiển thị tóm tắt gồm tên gói, giá, ngày bắt đầu, ngày hết hạn và phương thức thanh toán cho phép.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Chọn phương thức và chọn &quot;Xác nhận&quot;. Học viên chỉ chọn được QR, Lễ tân chọn QR hoặc tiền mặt.</td><td>Kiểm tra gói vẫn Đang bán và Học viên chưa có đơn mua gói nào đang Chờ thanh toán. Tạo gói của Học viên ở trạng thái Chờ thanh toán và đơn Chờ thanh toán có hạn 15 phút gắn với gói đó. Chuyển sang UC35 (QR) hoặc UC36 (tiền mặt).</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Thanh toán thành công. Đơn chuyển Đã thanh toán, gói chuyển Đang hiệu lực (bắt đầu hôm nay) hoặc Chờ hiệu lực (nối tiếp). Phát hành biên nhận, gửi thông báo qua email và ứng dụng.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Lễ tân bán gói cho một tài khoản Chưa kích hoạt, ví dụ vừa tạo ở UC09.</td><td>Xử lý như luồng cơ bản từ bước 2. Học viên xem được gói sau khi kích hoạt tài khoản (UC02).</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi đơn đã Hết hạn và gói đã chuyển Đã hủy, tiền về đúng số tiền của đơn (qua webhook hoặc đối soát, UC35). Hệ thống tự hoàn tất (FR-3.6). Đơn chuyển từ Hết hạn sang Đã thanh toán. Gói chuyển từ Đã hủy sang Đang hiệu lực hoặc Chờ hiệu lực, ngày bắt đầu và ngày hết hạn tính lại theo chuỗi gói của Học viên lúc nhận tiền, không kiểm tra lại trần cấu hình. Phát hành biên nhận, gửi thông báo qua email và ứng dụng. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi chọn gói, Học viên dưới 16 tuổi chưa có người liên hệ khẩn cấp.</td><td>Báo &quot;Vui lòng bổ sung người liên hệ khẩn cấp trước khi mua gói&quot;, không tạo đơn. Học viên tự mua thì được chuyển tới UC07. Lễ tân bán hộ thì bổ sung ở UC11 (cần quyền <code>member.edit</code>) hoặc nhờ khách tự bổ sung ở UC07. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi kiểm tra trần, ngày hết hạn mới vượt trần cấu hình tính từ hôm nay. Hệ thống báo &quot;Bạn chỉ có thể mua thêm tối đa N ngày&quot;, không tạo đơn. Quay lại bước 1 của luồng cơ bản để chọn gói khác.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi tạo đơn, gói vừa chuyển Ngừng bán. Hệ thống báo &quot;Gói không còn được bán&quot;, không tạo đơn. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi tạo đơn, Học viên đang có một đơn mua gói Chờ thanh toán khác. Hệ thống báo &quot;Bạn đang có đơn mua gói chưa thanh toán&quot;, kèm nút mở đơn đó (UC35) và nút &quot;Hủy đơn&quot;. Không tạo đơn mới. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi chờ thanh toán, hết 15 phút mà chưa nhận được tiền. Đơn chuyển Hết hạn, QR bị hủy ở phía dịch vụ thanh toán, gói gắn với đơn chuyển Đã hủy. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi chờ thanh toán, người mua chọn &quot;Hủy đơn&quot;.</td><td>Đơn chuyển Đã hủy, QR bị hủy, gói gắn với đơn chuyển Đã hủy. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Khi đơn đã bị hủy, tiền chuyển khoản của đơn đó mới về. Hệ thống không kích hoạt gói, gói giữ Đã hủy. Đơn chuyển từ Đã hủy sang Chờ đối soát, thông báo cho Quản lý và Lễ tân qua ứng dụng. Xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2"></td><td>Khi chờ thanh toán hoặc sau khi đơn hết hạn, số tiền nhận không khớp số tiền của đơn. Hệ thống không kích hoạt gói. Đơn chuyển Chờ đối soát, gói gắn với đơn chuyển Đã hủy. Thông báo cho Quản lý và Lễ tân qua ứng dụng. Xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>9</b></td><td colspan="2"></td><td>Khi đơn đã thanh toán (ví dụ Lễ tân đã thu tiền mặt), tiền QR của cùng đơn vẫn về. Đơn và gói giữ nguyên. Giao dịch được đánh dấu Trả trùng và vào danh sách cần xử lý, thông báo cho Quản lý và Lễ tân qua ứng dụng. Xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Học viên, Lễ tân và Quản lý xem hạn cuối cộng dồn của chuỗi gói đã thanh toán. Lưu lịch sử riêng từng lần mua, giữ Chờ hiệu lực trong dữ liệu. Không cộng đơn chờ thanh toán hay đã hủy, không cho sử dụng sớm.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Gói thành viên và lớp là hai sản phẩm độc lập (BR-1).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Mỗi Học viên có tối đa một gói Đang hiệu lực. Gói mua thêm khi còn hạn ở trạng thái Chờ hiệu lực và nối tiếp ngay sau gói cũ. Không tự gia hạn (FR-1.12).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Tổng thời gian từ hôm nay đến ngày hết hạn cuối cùng không vượt trần cấu hình (mặc định 180 ngày) khi mua (BR-10).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Đơn có hạn 15 phút, không làm mới (BR-4). Mỗi khoản thanh toán gắn với đúng một đơn (BR-11).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Mỗi Học viên chỉ có một đơn mua gói Chờ thanh toán tại một thời điểm, để hai đơn không cùng nối tiếp một ngày hết hạn rồi vượt trần cấu hình.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Đơn hết hạn hoặc bị hủy thì gói gắn với đơn chuyển Đã hủy (vòng đời gói). Tiền về trễ đúng số tiền sau khi đơn hết hạn thì tự hoàn tất, gói tính lại ngày theo chuỗi gói lúc nhận tiền, không kiểm tra lại trần cấu hình. Tiền về khi đơn đã bị hủy, hoặc số tiền không khớp, thì đơn chuyển Chờ đối soát. Đơn đã thanh toán mà nhận thêm giao dịch thì giao dịch là Trả trùng (FR-3.6, UC37).</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Chỉ Lễ tân thu được tiền mặt. Học viên chỉ trả bằng QR (FR-1.10, FR-3.3).</td></tr>
<tr><td style="text-align:center">R9</td><td colspan="3">Giá của đơn lấy theo giá gói tại thời điểm tạo đơn.</td></tr>
<tr><td style="text-align:center">R10</td><td colspan="3">Thanh toán thành công thì phát hành biên nhận (FR-3.7) và thông báo Học viên qua email và ứng dụng.</td></tr>
</table>

<a id="table-2-36"></a>

*Bảng 2-36: Đặc tả use case UC15 Mua gói thành viên*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Gói thành viên | Gói chọn từ danh mục | Có | Gói ở trạng thái Đang bán | Gói 3 tháng – 1.200.000 ₫ |
| 2 | Phương thức thanh toán |  | Có | QR, hoặc Tiền mặt (chỉ Lễ tân) | QR |

<a id="table-2-37"></a>

*Bảng 2-37: Dữ liệu đầu vào UC15 Mua gói thành viên*


<a id="sec-2-6-17"></a>

### 2.6.17 UC16 – Cộng bù ngày gói

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC16</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Cộng bù ngày gói</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý; Lễ tân (quyền <code>membership.adjust</code>)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý hoặc Lễ tân được cấp quyền cộng thêm 1–90 ngày vào hạn gói của Học viên, bắt buộc nhập lý do.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Trung tâm cần bù ngày cho Học viên, ví dụ phòng tập đóng cửa bảo trì hoặc Học viên gặp sự cố được trung tâm chấp nhận.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Người dùng đã đăng nhập với vai trò Quản lý, hoặc Lễ tân có quyền <code>membership.adjust</code>.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: ngày hết hạn của gói được cập nhật. Học viên nhận thông báo trong ứng dụng. Thao tác được ghi nhật ký kèm lý do.<br>2. Thất bại: ngày hết hạn của gói giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.16, BR-10</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở hồ sơ thành viên (UC10 hoặc UC11) và chọn &quot;Cộng bù ngày&quot;.</td><td>Hiển thị gói sẽ được cộng (gói cuối cùng trong chuỗi), ngày hết hạn hiện tại, ô Số ngày và ô Lý do.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập số ngày, lý do và chọn &quot;Tiếp tục&quot;.</td><td>Kiểm tra số ngày từ 1 đến 90 và lý do hợp lệ. Tính ngày hết hạn mới.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Hiển thị tóm tắt gồm tên gói, ngày hết hạn cũ, ngày hết hạn mới, lý do, kèm nút &quot;Xác nhận&quot; và &quot;Hủy&quot;.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Xác nhận&quot;.</td><td>Kiểm tra lại gói vẫn Đang hiệu lực hoặc Chờ hiệu lực. Cập nhật ngày hết hạn, ghi nhật ký (số ngày, ngày cũ, ngày mới, lý do). Gửi thông báo trong ứng dụng cho Học viên. Báo &quot;Đã cộng bù N ngày&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi tính ngày hết hạn mới, tổng thời hạn còn lại vượt trần cấu hình. Hệ thống hiển thị lưu ý &quot;Vượt trần N ngày, cộng bù được phép&quot;. Tiếp tục bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi mở hồ sơ, Học viên không có gói Đang hiệu lực hoặc Chờ hiệu lực. Nút &quot;Cộng bù ngày&quot; không hiển thị. Nếu gọi API thì báo &quot;Thành viên không có gói còn hiệu lực để cộng bù&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi nhập thông tin cộng bù, người dùng nhập số ngày không phải số nguyên hoặc ngoài khoảng 1–90.</td><td>Báo &quot;Số ngày phải từ 1 đến 90&quot; tại trường đó. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi nhập thông tin cộng bù, người dùng bỏ trống lý do hoặc nhập lý do dưới 5 ký tự.</td><td>Báo &quot;Vui lòng nhập lý do (5–500 ký tự)&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xem tóm tắt, người dùng chọn &quot;Hủy&quot; thay vì &quot;Xác nhận&quot;.</td><td>Không thay đổi gì, quay lại hồ sơ thành viên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi xác nhận, gói vừa chuyển Hết hạn do tác vụ hết hạn gói chạy lúc 00:05. Hệ thống báo &quot;Thành viên không có gói còn hiệu lực để cộng bù&quot;, không cập nhật. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Số ngày cộng bù từ 1 đến 90, bắt buộc nhập lý do (FR-1.16).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Cộng bù không bị giới hạn trần cấu hình (BR-10).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Không cộng bù cho gói đã Hết hạn.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Ngày được cộng vào gói cuối cùng trong chuỗi, tức gói nối tiếp cuối cùng nếu có, nếu không thì gói Đang hiệu lực.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Cộng bù không tạo đơn, không thu tiền.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Cộng bù được ghi nhật ký. Học viên được thông báo qua ứng dụng.</td></tr>
</table>

<a id="table-2-38"></a>

*Bảng 2-38: Đặc tả use case UC16 Cộng bù ngày gói*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Số ngày | Số ngày cộng thêm vào hạn gói | Có | Số nguyên, 1–90 | 7 |
| 2 | Lý do |  | Có | 5–500 ký tự | Bù 7 ngày do hồ bơi đóng cửa bảo trì |

<a id="table-2-39"></a>

*Bảng 2-39: Dữ liệu đầu vào UC16 Cộng bù ngày gói*


<a id="sec-2-6-18"></a>

### 2.6.18 UC17 – Gửi và xử lý phiếu hỗ trợ

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC17</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Gửi và xử lý phiếu hỗ trợ</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên (tạo phiếu); Huấn luyện viên (chỉ tạo phiếu Cơ sở vật chất, quyền <code>ticket.facility</code>); Lễ tân (tạo hộ, xử lý phiếu cần <code>ticket.handle</code>, báo hỏng cần <code>ticket.facility</code>); Quản lý (xử lý)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Người dùng tạo phiếu hỗ trợ gồm tiêu đề, nội dung, loại. Lễ tân hoặc Quản lý ghi phản hồi và đổi trạng thái đến khi xong.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên cần hỗ trợ về thanh toán, lớp học, tài khoản. Hoặc Huấn luyện viên, Lễ tân phát hiện thiết bị hỏng.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Người dùng đã đăng nhập và có quyền tương ứng với thao tác.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: phiếu được lưu hoặc cập nhật. Người tạo nhận thông báo trong ứng dụng khi phiếu được phản hồi hoặc đổi trạng thái.<br>2. Thất bại: không có phiếu mới, phiếu đang có giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.14, FR-2.24</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Hỗ trợ&quot; và chọn &quot;Tạo phiếu&quot;.</td><td>Hiển thị biểu mẫu Loại, Tiêu đề, Nội dung. Khi chọn loại Cơ sở vật chất thì hiện thêm Phòng và Thiết bị.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn loại, nhập thông tin và chọn &quot;Gửi&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Lưu phiếu ở trạng thái Mới kèm người tạo và thời điểm. Báo &quot;Đã gửi phiếu hỗ trợ&quot;. Phiếu hiện trong &quot;Phiếu của tôi&quot; và hàng đợi xử lý.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Lễ tân hoặc Quản lý mở &quot;Hỗ trợ &gt; Phiếu cần xử lý&quot; và chọn một phiếu.</td><td>Hiển thị danh sách lọc theo loại và trạng thái. Hiển thị chi tiết phiếu, người tạo và lịch sử phản hồi.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Nhập phản hồi, chọn trạng thái Đang xử lý và chọn &quot;Lưu&quot;.</td><td>Lưu phản hồi, đổi trạng thái, gửi thông báo trong ứng dụng cho người tạo.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi đã giải quyết xong, nhập phản hồi cuối, chọn trạng thái Đã xong và chọn &quot;Lưu&quot;.</td><td>Lưu phản hồi, chuyển phiếu Đã xong, khóa sửa phiếu. Gửi thông báo trong ứng dụng cho người tạo.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khách nhờ Lễ tân tạo phiếu tại quầy. Lễ tân tìm thành viên (UC10), chọn &quot;Tạo phiếu hộ&quot; và nhập phiếu cho khách.</td><td>Xử lý như bước 2 và 3. Phiếu gắn với Học viên đó, Học viên xem được trong &quot;Phiếu của tôi&quot;. Tiếp tục bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Huấn luyện viên phát hiện thiết bị hỏng và chọn &quot;Tạo phiếu&quot;.</td><td>Chỉ cho chọn loại Cơ sở vật chất. Tiếp tục bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Người tạo muốn trao đổi tiếp về vấn đề của một phiếu đã ở trạng thái Đã xong.</td><td>Tạo phiếu mới như luồng cơ bản từ bước 1. Phiếu cũ giữ nguyên ở chế độ chỉ đọc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xử lý phiếu, người xử lý nhập thêm phản hồi mà không đổi trạng thái.</td><td>Lưu phản hồi, gửi thông báo trong ứng dụng cho người tạo. Trạng thái giữ nguyên. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi xử lý phiếu Cơ sở vật chất, Quản lý thấy thiết bị cần sửa lâu. Quản lý cập nhật số đang hỏng (UC21) hoặc chặn phòng loại Bảo trì (UC25).</td><td>Lưu thay đổi ở use case tương ứng. Quản lý quay lại phiếu. Tiếp tục bước 6 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi tạo phiếu, người dùng bỏ trống trường bắt buộc hoặc nhập quá độ dài cho phép.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi tạo phiếu loại Cơ sở vật chất, người dùng chưa chọn phòng hoặc thiết bị.</td><td>Báo &quot;Vui lòng chọn phòng và thiết bị&quot;, không lưu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi mở hàng đợi xử lý, người xử lý chọn một phiếu đã ở trạng thái Đã xong.</td><td>Hiển thị phiếu ở chế độ chỉ đọc. Không cho phản hồi hay đổi trạng thái. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi đóng phiếu (chuyển sang Đã xong), người xử lý chọn &quot;Lưu&quot; mà phiếu chưa có phản hồi nào.</td><td>Báo &quot;Vui lòng nhập nội dung phản hồi&quot;, không lưu. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Loại phiếu gồm Thanh toán, Lớp học, Tài khoản, Cơ sở vật chất, Khác (FR-1.14).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Loại Cơ sở vật chất dùng để báo hỏng thiết bị, bắt buộc chọn phòng và thiết bị (FR-1.14, FR-2.24).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Huấn luyện viên chỉ tạo được phiếu Cơ sở vật chất. Lễ tân hoặc Quản lý xử lý phiếu.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Học viên chỉ xem phiếu của mình.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Trạng thái đi một chiều Mới → Đang xử lý → Đã xong, cho phép bỏ qua Đang xử lý để đóng trực tiếp Mới → Đã xong nếu phiếu đã có (hoặc nhập kèm) ít nhất một phản hồi; không bắt buộc nhập thêm phản hồi mới nếu phiếu đã có phản hồi trước đó. Đã xong là trạng thái cuối, không sửa được, người tạo có thể tạo phiếu mới.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Người tạo phiếu nhận thông báo trong ứng dụng khi phiếu được phản hồi hoặc đổi trạng thái.</td></tr>
</table>

<a id="table-2-40"></a>

*Bảng 2-40: Đặc tả use case UC17 Gửi và xử lý phiếu hỗ trợ*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Loại |  | Có | Thanh toán, Lớp học, Tài khoản, Cơ sở vật chất hoặc Khác | Cơ sở vật chất |
| 2 | Tiêu đề |  | Có | 1–150 ký tự | Máy chạy bộ số 3 không khởi động |
| 3 | Nội dung | Mô tả chi tiết vấn đề | Có | 1–2.000 ký tự | Máy báo lỗi E02 khi bật nguồn từ sáng nay |
| 4 | Phòng | Phòng có thiết bị hỏng | Có nếu loại Cơ sở vật chất | Phòng đang có trong danh mục | Phòng Gym 1 |
| 5 | Thiết bị | Thiết bị bị hỏng | Có nếu loại Cơ sở vật chất | Thiết bị có trong danh sách thiết bị của phòng đã chọn | Máy chạy bộ |
| 6 | Phản hồi | Nội dung trả lời của người xử lý | Có khi đóng phiếu chưa có phản hồi (tùy chọn khi nhận sang Đang xử lý hoặc khi đã có phản hồi trước đó) | 1–2.000 ký tự | Đã báo kỹ thuật kiểm tra trong chiều nay |
| 7 | Trạng thái |  | Có khi xử lý phiếu | Đang xử lý hoặc Đã xong (cho phép Mới → Đã xong trực tiếp) | Đang xử lý |

<a id="table-2-41"></a>

*Bảng 2-41: Dữ liệu đầu vào UC17 Gửi và xử lý phiếu hỗ trợ*


<a id="sec-2-6-19"></a>

### 2.6.19 UC18 – Quản lý hồ sơ Huấn luyện viên

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC18</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quản lý hồ sơ Huấn luyện viên</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý cập nhật hồ sơ Huấn luyện viên công khai gồm ảnh, giới thiệu ngắn, số năm kinh nghiệm, chuyên môn và chứng chỉ.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Huấn luyện viên mới được tạo tài khoản cần điền hồ sơ, hoặc thông tin của Huấn luyện viên thay đổi.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Hồ sơ Huấn luyện viên đã tồn tại (tạo trống khi Quản lý tạo tài khoản Huấn luyện viên ở UC12).<br>2. Quản lý đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: hồ sơ Huấn luyện viên công khai được cập nhật và hiển thị ngay ở UC19.<br>2. Thất bại: hồ sơ giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.19, FR-4.12</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Quản lý mở &quot;Quản lý nhân sự&quot;, chọn &quot;Hồ sơ HLV&quot; tại dòng Huấn luyện viên cần cập nhật.</td><td>Hiển thị ảnh, giới thiệu ngắn, số năm kinh nghiệm, chuyên môn, chứng chỉ và nút &quot;Sửa&quot;. Điểm đánh giá trung bình chỉ hiện khi có ít nhất 3 lượt.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Sửa&quot;.</td><td>Hiển thị biểu mẫu các trường ở bảng dữ liệu đầu vào. Chứng chỉ hiển thị dạng danh sách kèm nút &quot;Thêm chứng chỉ&quot;.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Sửa thông tin và chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Lưu hồ sơ, cập nhật hồ sơ công khai và báo &quot;Đã cập nhật hồ sơ Huấn luyện viên&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi sửa hồ sơ, Quản lý chọn &quot;Thêm chứng chỉ&quot; và nhập tên chứng chỉ, hoặc chọn &quot;Xóa&quot; ở một chứng chỉ.</td><td>Thêm hoặc bỏ dòng chứng chỉ trong biểu mẫu. Thay đổi chỉ được lưu khi chọn &quot;Lưu&quot;. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi không có vai trò Quản lý, người dùng yêu cầu truy cập hoặc sửa hồ sơ nội bộ của Huấn luyện viên.</td><td>Từ chối truy cập với mã 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi sửa hồ sơ, Quản lý nhập sai định dạng hoặc quá độ dài cho phép.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi sửa hồ sơ, Quản lý tải ảnh sai định dạng hoặc lớn hơn 5 MB.</td><td>Báo &quot;Ảnh phải là JPG, PNG hoặc WebP, tối đa 5 MB&quot;, giữ ảnh cũ. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Chỉ Quản lý được sửa hồ sơ Huấn luyện viên (FR-1.19).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Điểm đánh giá trung bình do hệ thống tính từ đánh giá lớp (FR-4.12), không sửa được. Chỉ hiển thị khi có ít nhất 3 lượt đánh giá (Phụ lục B).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Họ tên, SĐT, email là thông tin tài khoản, sửa ở UC12. Hồ sơ công khai không hiển thị SĐT và email.</td></tr>
</table>

<a id="table-2-42"></a>

*Bảng 2-42: Đặc tả use case UC18 Quản lý hồ sơ Huấn luyện viên*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Ảnh | Ảnh đại diện công khai | Không | JPG, PNG hoặc WebP, tối đa 5 MB |  |
| 2 | Giới thiệu ngắn |  | Không | Tối đa 3.000 ký tự | 8 năm huấn luyện bơi cho trẻ em và người lớn |
| 3 | Số năm kinh nghiệm |  | Không | Số nguyên, 0–60 | 8 |
| 4 | Chuyên môn |  | Không | Tối đa 500 ký tự | Bơi, Yoga |
| 5 | Chứng chỉ | Danh sách chứng chỉ | Không | Tối đa 20 dòng, mỗi dòng 1–150 ký tự | Chứng chỉ huấn luyện viên bơi cấp quốc gia |

<a id="table-2-43"></a>

*Bảng 2-43: Dữ liệu đầu vào UC18 Quản lý hồ sơ Huấn luyện viên*


<a id="sec-2-6-20"></a>

### 2.6.20 UC19 – Xem thông tin công khai

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC19</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Xem thông tin công khai</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Khách, Học viên (chính); mọi vai trò đã đăng nhập cũng xem được</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Người dùng xem khóa học, lớp đang mở, gói thành viên, hồ sơ Huấn luyện viên và giờ mở cửa. Không cần đăng nhập.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Người dùng mở trang chủ của trung tâm để tìm lớp hoặc gói phù hợp.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Không có.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: người dùng thấy thông tin cần xem. Không có dữ liệu nào thay đổi.<br>2. Thất bại: không có dữ liệu nào thay đổi.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.20, FR-2.10, FR-2.9</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở trang chủ.</td><td>Hiển thị giờ mở cửa theo thứ trong tuần và các mục &quot;Lớp đang mở&quot; (hỗ trợ lọc theo khóa học), &quot;Gói thành viên&quot;, &quot;Huấn luyện viên&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Lớp đang mở&quot;.</td><td>Hiển thị các lớp Mở đăng ký gồm khóa học, môn, cấp độ, Huấn luyện viên, lịch, ngày bắt đầu, giá, số chỗ còn lại, nhãn. Kèm bộ lọc môn, khóa học, cấp độ, ngày.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn một hoặc nhiều bộ lọc.</td><td>Hiển thị các lớp thỏa mọi bộ lọc đã chọn.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn một lớp.</td><td>Hiển thị mục tiêu đầu ra, đề cương, Huấn luyện viên, danh sách buổi, giá, số chỗ còn lại. Kèm nhãn &quot;Sắp đầy&quot; và nút &quot;Đăng ký lớp&quot;. Lớp đã đầy thì hiển thị nhãn &quot;Đã đầy&quot; thay cho nút &quot;Đăng ký lớp&quot;.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Chọn &quot;Đăng ký lớp&quot;.</td><td>Khách chưa đăng nhập thì chuyển tới Đăng nhập (UC03), kèm liên kết Đăng ký (UC01). Học viên đã đăng nhập thì chuyển sang UC27.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Ở trang chủ hoặc danh sách lớp, người dùng lọc theo khóa học cụ thể.</td><td>Hiển thị các lớp đang mở thuộc khóa học đã chọn kèm thông tin khóa (môn, cấp độ, số buổi chuẩn, mục tiêu đầu ra, đề cương). Tiếp tục bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Ở trang chủ, người dùng chọn &quot;Gói thành viên&quot;.</td><td>Hiển thị các gói Đang bán gồm tên, giá, thời hạn, mô tả, nút &quot;Mua gói&quot;. Chọn &quot;Mua gói&quot; thì chuyển tới UC03 nếu chưa đăng nhập, hoặc UC15 nếu là Học viên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Ở trang chủ, người dùng chọn &quot;Huấn luyện viên&quot; và chọn một Huấn luyện viên.</td><td>Hiển thị ảnh, giới thiệu, số năm kinh nghiệm, chuyên môn, chứng chỉ và các lớp đang mở của Huấn luyện viên. Điểm đánh giá trung bình chỉ hiện khi có ít nhất 3 lượt. Chọn một lớp thì tiếp tục bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi lọc lớp, không có lớp nào thỏa bộ lọc. Hệ thống báo &quot;Không có lớp phù hợp với bộ lọc&quot; kèm nút &quot;Xóa bộ lọc&quot;. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi mở chi tiết lớp, lớp vừa đóng đăng ký hoặc bị hủy. Hệ thống báo &quot;Lớp không còn mở đăng ký&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Khách xem được khóa học, lớp đang mở, gói thành viên, hồ sơ Huấn luyện viên, giờ mở cửa. Muốn mua gói hoặc đăng ký lớp phải đăng nhập (FR-1.20).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Nhãn &quot;Sắp đầy&quot; khi còn ≤ 20% chỗ. Nhãn &quot;Đã đầy&quot; khi hết chỗ, lớp không nhận đăng ký mới và không có nút &quot;Đăng ký lớp&quot; (FR-2.10). Ngưỡng cấu hình được (Phụ lục B).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Chỉ hiển thị lớp Mở đăng ký, khóa học Hoạt động và gói Đang bán.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Giờ mở cửa hiển thị công khai và được hệ thống áp dụng khi xếp lịch lớp/buổi học (FR-2.9).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Không hiển thị danh sách học viên, SĐT hay email của Huấn luyện viên.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Nút &quot;Đăng ký lớp&quot;, &quot;Mua gói&quot; chỉ hiển thị cho Khách và Học viên. Nhân sự đã đăng nhập chỉ xem.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Use case không thay đổi dữ liệu.</td></tr>
</table>

<a id="table-2-44"></a>

*Bảng 2-44: Đặc tả use case UC19 Xem thông tin công khai*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Môn | Bộ lọc | Không | Môn đang sử dụng trong danh mục | Bơi |
| 2 | Khóa học | Bộ lọc | Không | Khóa học Hoạt động | Bơi cơ bản 12 buổi |
| 3 | Cấp độ | Bộ lọc | Không | Cấp độ đã khai báo ở khóa học | Cơ bản |
| 4 | Ngày | Bộ lọc theo ngày bắt đầu của lớp | Không | Khoảng dd/mm/yyyy – dd/mm/yyyy, ngày đầu không sau ngày cuối | 01/12/2026 – 31/12/2026 |

<a id="table-2-45"></a>

*Bảng 2-45: Dữ liệu đầu vào UC19 Xem thông tin công khai*


<a id="sec-2-6-21"></a>

### 2.6.21 UC20 – Quản lý môn học

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC20</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quản lý môn học</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý thêm, sửa, ngừng sử dụng hoặc xóa môn học trong danh mục để làm cơ sở tạo khóa học và xếp phòng.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Trung tâm mở thêm một bộ môn mới, đổi thông tin giới thiệu, hoặc thôi kinh doanh một môn.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Quản lý đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: danh mục môn được cập nhật. Thao tác được ghi nhật ký.<br>2. Thất bại: danh mục giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.1</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Danh mục &gt; Môn học&quot;.</td><td>Hiển thị danh sách môn gồm tên, số khóa học, trạng thái, cùng ô tìm kiếm và nút &quot;Thêm môn&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Thêm môn&quot;.</td><td>Hiển thị biểu mẫu Tên môn, Mô tả, Ảnh.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập thông tin và chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu và kiểm tra tên môn chưa tồn tại.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Lưu môn ở trạng thái Đang sử dụng, ghi nhật ký, cập nhật danh sách và báo &quot;Đã thêm môn học&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem danh sách môn, Quản lý chọn một môn, chọn &quot;Sửa&quot;, đổi thông tin rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra như bước 3, lưu thay đổi và ghi nhật ký giá trị cũ và mới. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi xem danh sách môn, Quản lý chọn một môn Đang sử dụng và chọn &quot;Ngừng sử dụng&quot;.</td><td>Hỏi xác nhận. Sau khi xác nhận, môn chuyển Ngừng sử dụng, ghi nhật ký. Môn không chọn được khi tạo khóa học mới hoặc khi khai báo môn phù hợp cho phòng. Khóa học và lớp đang có không bị ảnh hưởng. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi xem danh sách môn, Quản lý chọn một môn Ngừng sử dụng và chọn &quot;Sử dụng lại&quot;.</td><td>Môn chuyển Đang sử dụng, ghi nhật ký. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xem danh sách môn, Quản lý chọn một môn chưa có khóa học nào và chọn &quot;Xóa&quot;.</td><td>Hỏi xác nhận. Sau khi xác nhận, xóa môn và ghi nhật ký. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem danh sách môn, Quản lý chọn &quot;Xóa&quot; một môn đã có khóa học.</td><td>Báo &quot;Môn đã có khóa học, không thể xóa&quot; và gợi ý &quot;Ngừng sử dụng&quot;. Danh mục giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi được hỏi xác nhận ngừng sử dụng hoặc xóa môn, Quản lý chọn &quot;Hủy&quot;.</td><td>Đóng hộp xác nhận. Danh mục giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi thêm hoặc sửa môn, Quản lý bỏ trống tên hoặc nhập sai định dạng.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi thêm hoặc sửa môn, Quản lý nhập tên trùng với một môn đã có (không phân biệt hoa thường).</td><td>Báo &quot;Tên môn đã tồn tại&quot;, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Tên môn là duy nhất trong danh mục, không phân biệt hoa thường.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Môn đã có khóa học thì không xóa, chỉ ngừng sử dụng.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Ngừng sử dụng một môn không làm thay đổi các khóa học, lớp, phòng đã gắn với môn đó.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Thêm, sửa, ngừng sử dụng, sử dụng lại và xóa môn đều được ghi nhật ký (mục <a href="#nhat-ky">2.11</a>).</td></tr>
</table>

<a id="table-2-46"></a>

*Bảng 2-46: Đặc tả use case UC20 Quản lý môn học*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Tên môn |  | Có | 1–150 ký tự, duy nhất | Bơi |
| 2 | Mô tả | Giới thiệu môn cho khách | Không | Tối đa 2.000 ký tự | Bơi ếch và bơi sải cho mọi lứa tuổi |
| 3 | Ảnh | Ảnh đại diện của môn | Không | JPG, PNG hoặc WebP, tối đa 5 MB |  |

<a id="table-2-47"></a>

*Bảng 2-47: Dữ liệu đầu vào UC20 Quản lý môn học*


<a id="sec-2-6-22"></a>

### 2.6.22 UC21 – Quản lý phòng và thiết bị

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC21</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quản lý phòng và thiết bị</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý thêm, sửa, ngừng sử dụng phòng, khai báo môn phù hợp của phòng, quản lý danh mục thiết bị và số lượng thiết bị của từng phòng.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Trung tâm có phòng mới, đổi công năng hoặc sức chứa của phòng, mua thêm thiết bị, hoặc cần cập nhật số thiết bị đang hỏng.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Quản lý đã đăng nhập.<br>2. Có ít nhất một môn ở trạng thái Đang sử dụng (UC20).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: phòng, danh mục thiết bị hoặc thiết bị của phòng được cập nhật và ghi nhật ký. Mọi vai trò đã đăng nhập thấy dữ liệu mới.<br>2. Thất bại: dữ liệu phòng và thiết bị giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.2, FR-2.24, BR-14, BR-15</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Danh mục &gt; Phòng&quot;.</td><td>Hiển thị danh sách phòng gồm tên, loại, sức chứa, vị trí, môn phù hợp, trạng thái. Kèm ô tìm kiếm, nút &quot;Thêm phòng&quot; và thẻ &quot;Danh mục thiết bị&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Thêm phòng&quot;.</td><td>Hiển thị biểu mẫu Tên phòng, Loại phòng, Sức chứa, Diện tích, Vị trí, Mô tả, Ảnh và danh sách chọn Môn phù hợp. Danh sách chỉ gồm môn Đang sử dụng.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập thông tin, chọn ít nhất một môn phù hợp và chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào và kiểm tra tên phòng chưa tồn tại.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Lưu phòng ở trạng thái Hoạt động, ghi nhật ký, báo &quot;Đã thêm phòng&quot; và mở trang chi tiết phòng. Mục &quot;Thiết bị của phòng&quot; đang trống, có nút &quot;Thêm thiết bị&quot;.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Chọn &quot;Thêm thiết bị&quot;, chọn một thiết bị trong danh mục, nhập Số lượng tổng và Số đang hỏng, rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra số lượng hợp lệ, số đang hỏng không vượt số lượng tổng và thiết bị chưa có trong phòng.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Lưu dòng thiết bị của phòng, ghi nhật ký, cập nhật mục &quot;Thiết bị của phòng&quot; và báo &quot;Đã cập nhật thiết bị&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem danh sách phòng, Quản lý mở thẻ &quot;Danh mục thiết bị&quot;, chọn &quot;Thêm thiết bị&quot;, nhập Tên thiết bị, Nhóm, Đơn vị rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu và tên thiết bị chưa tồn tại. Lưu vào danh mục, ghi nhật ký và báo &quot;Đã thêm thiết bị vào danh mục&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Trong thẻ &quot;Danh mục thiết bị&quot;, Quản lý chọn một thiết bị, chọn &quot;Sửa&quot;, đổi thông tin rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra như khi thêm, lưu thay đổi và ghi nhật ký giá trị cũ và mới. Mọi phòng đang có thiết bị này hiển thị theo thông tin mới. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Trong danh mục thiết bị, Quản lý chọn một thiết bị và chọn &quot;Xóa thiết bị&quot;.</td><td>Hỏi xác nhận và kiểm tra thiết bị không còn gán trong phòng tập nào và chưa có phiếu hỗ trợ báo hỏng liên quan. Hợp lệ thì xóa mềm thiết bị, ghi nhật ký và ẩn khỏi danh mục; nếu còn gắn phòng hoặc có phiếu liên quan thì báo lỗi xung đột (409) và không xóa. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xem danh sách phòng, Quản lý chọn một phòng, chọn &quot;Sửa&quot;, đổi thông tin rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra như bước 3. Nếu sức chứa giảm, kiểm tra thêm sức chứa mới không nhỏ hơn sĩ số của lớp và số người đã đăng ký của mọi buổi sắp tới trong phòng. Hợp lệ thì lưu thay đổi và ghi nhật ký giá trị cũ và mới. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi sửa phòng, Quản lý bỏ một môn khỏi danh sách môn phù hợp.</td><td>Kiểm tra phòng không còn buổi học sắp tới (Đã lên lịch, chưa bắt đầu) thuộc môn cần gỡ. Hợp lệ thì lưu thay đổi và ghi nhật ký; nếu còn buổi sắp tới thì báo lỗi xung đột (409) và yêu cầu xử lý lịch trước. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi xem danh sách phòng, Quản lý chọn một phòng Hoạt động và chọn &quot;Ngừng sử dụng&quot;.</td><td>Hỏi xác nhận và kiểm tra phòng không còn buổi học sắp tới (Đã lên lịch, chưa bắt đầu). Hợp lệ thì phòng chuyển Ngừng sử dụng, ghi nhật ký và không chọn được cho lớp hoặc buổi mới; nếu còn buổi sắp tới thì báo lỗi xung đột (409) và yêu cầu dời hoặc xử lý lịch trước. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2">Khi xem danh sách phòng, Quản lý chọn một phòng Ngừng sử dụng và chọn &quot;Sử dụng lại&quot;.</td><td>Phòng chuyển Hoạt động, ghi nhật ký. Phòng chọn lại được cho lớp, buổi mới. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2">Ở trang chi tiết phòng, Quản lý chọn một dòng thiết bị đã có, sửa Số lượng tổng hoặc Số đang hỏng rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra như bước 5, lưu và ghi nhật ký giá trị cũ và mới. Nếu hỏng cần sửa lâu, Quản lý chặn phòng loại Bảo trì theo UC25. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>9</b></td><td colspan="2">Ở trang chi tiết phòng, Quản lý chọn một dòng thiết bị và chọn &quot;Bỏ khỏi phòng&quot;.</td><td>Hỏi xác nhận. Sau khi xác nhận, xóa dòng thiết bị khỏi phòng và ghi nhật ký. Thiết bị vẫn còn trong danh mục. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi thêm hoặc sửa thiết bị trong danh mục, Quản lý nhập tên trùng với thiết bị đã có.</td><td>Báo &quot;Tên thiết bị đã tồn tại&quot;, không lưu. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi được hỏi xác nhận ngừng sử dụng phòng hoặc bỏ thiết bị khỏi phòng, Quản lý chọn &quot;Hủy&quot;.</td><td>Đóng hộp xác nhận. Dữ liệu giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi thêm hoặc sửa phòng, Quản lý bỏ trống trường bắt buộc, nhập sai định dạng hoặc không chọn môn phù hợp nào.</td><td>Báo lỗi ngay tại trường đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi thêm hoặc sửa phòng, Quản lý nhập tên phòng trùng với một phòng đã có (không phân biệt hoa thường).</td><td>Báo &quot;Tên phòng đã tồn tại&quot;, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi thêm hoặc sửa phòng, Quản lý nhập sức chứa ngoài khoảng 1–500 hoặc không phải số nguyên.</td><td>Báo &quot;Sức chứa phải là số nguyên từ 1 đến 500&quot;, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi sửa phòng, Quản lý nhập sức chứa nhỏ hơn sĩ số của một lớp hoặc số người đã đăng ký của một buổi sắp tới trong phòng.</td><td>Báo &quot;Sức chứa nhỏ hơn sĩ số lớp hoặc số người đã đăng ký&quot; và liệt kê các lớp, buổi đó. Không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2">Khi thêm hoặc sửa thiết bị của phòng, Quản lý nhập Số đang hỏng lớn hơn Số lượng tổng, hoặc nhập số âm.</td><td>Báo &quot;Số đang hỏng không được vượt số lượng tổng&quot;, không lưu. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2">Khi thêm thiết bị vào phòng, Quản lý chọn một thiết bị đã có trong phòng.</td><td>Báo &quot;Thiết bị đã có trong phòng, vui lòng sửa dòng hiện có&quot;. Không lưu. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Tải ảnh từ máy, xem và gỡ trước khi lưu. Sức chứa tính bằng số học viên mỗi buổi. Vị trí chỉ tầng hoặc khu vực. Tìm theo tên, lọc nhóm và thêm nhiều thiết bị vào phòng trong một lần lưu. Bảng tổng hợp tách số đã lắp, số hoạt động tốt (đã lắp trừ hỏng), hỏng và số phòng. Mở chi tiết để xem từng phòng.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Sức chứa là số nguyên từ 1 đến 500.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Không giảm sức chứa xuống dưới sĩ số của lớp hoặc số người đã đăng ký của bất kỳ buổi sắp tới nào trong phòng (BR-14).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Phòng Ngừng sử dụng không chọn được cho lớp hoặc buổi mới. Buổi đã xếp trước đó không bị ảnh hưởng (FR-2.2).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Lớp chỉ được xếp vào phòng có môn phù hợp (BR-15). Bỏ một môn khỏi danh sách môn phù hợp thì các lớp đã xếp vẫn giữ nguyên.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Số đang hỏng không vượt số lượng tổng của thiết bị trong phòng (FR-2.24).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Chỉ Quản lý sửa phòng và thiết bị. Mọi vai trò đã đăng nhập xem được thiết bị của phòng (FR-2.24).</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Báo hỏng thiết bị đi qua phiếu hỗ trợ loại Cơ sở vật chất (UC17). Hỏng cần sửa lâu thì Quản lý chặn phòng loại Bảo trì (UC25).</td></tr>
<tr><td style="text-align:center">R9</td><td colspan="3">Phòng không bị xóa, chỉ chuyển Ngừng sử dụng, theo vòng đời Hoạt động ⇄ Ngừng sử dụng. Thiết bị trong danh mục chỉ được xóa mềm khi không còn gán trong phòng tập nào và chưa có phiếu báo hỏng liên quan (FR-2.24).</td></tr>
<tr><td style="text-align:center">R10</td><td colspan="3">Mọi thao tác thêm, sửa, ngừng sử dụng, sử dụng lại phòng, thêm, sửa hoặc xóa mềm thiết bị trong danh mục, thêm, sửa hoặc bỏ thiết bị khỏi phòng đều được ghi nhật ký (mục <a href="#nhat-ky">2.11</a>).</td></tr>
</table>

<a id="table-2-48"></a>

*Bảng 2-48: Đặc tả use case UC21 Quản lý phòng và thiết bị*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Tên phòng |  | Có | 1–150 ký tự, duy nhất, không phân biệt hoa thường | Hồ bơi 1 |
| 2 | Loại phòng | Chọn loại có sẵn hoặc chọn “Khác” để nhập tay | Có | 1–150 ký tự | Hồ bơi trong nhà |
| 3 | Sức chứa | Số người tối đa trong một buổi | Có | Số nguyên 1–500 | 30 |
| 4 | Diện tích | Đơn vị m² | Không | Số dương, tối đa 2 chữ số thập phân, không quá 100.000 | 312,5 |
| 5 | Vị trí | Tầng hoặc khu trong trung tâm | Không | 1–150 ký tự | Tầng 1 khu B |
| 6 | Mô tả | Giới thiệu phòng | Không | Tối đa 2.000 ký tự | Hồ 25 m có 6 làn |
| 7 | Ảnh | Ảnh phòng | Không | JPG, PNG hoặc WebP, tối đa 5 MB mỗi ảnh, tối đa 10 ảnh |  |
| 8 | Môn phù hợp | Các môn được xếp lớp vào phòng | Có | Ít nhất một môn Đang sử dụng | Bơi |
| 9 | Tên thiết bị | Chọn tên có sẵn để tự điền nhóm và đơn vị tính hoặc chọn “Khác” để nhập tay | Có | 1–150 ký tự, duy nhất trong danh mục | Phao tập bơi |
| 10 | Nhóm thiết bị | Chọn một nhóm | Có | Máy tập, Tạ và thanh đòn, Dụng cụ thể thao, Dụng cụ bổ trợ, Dụng cụ dưới nước, Thiết bị điện tử, Thiết bị tiện ích, Khác | Dụng cụ dưới nước |
| 11 | Đơn vị | Chọn đơn vị có sẵn hoặc chọn “Khác” để nhập tay | Có | 1–50 ký tự | cái |
| 12 | Số lượng tổng | Số thiết bị trong phòng | Có | Số nguyên 1–9.999 | 40 |
| 13 | Số đang hỏng |  | Có | Số nguyên từ 0 đến Số lượng tổng | 3 |

<a id="table-2-49"></a>

*Bảng 2-49: Dữ liệu đầu vào UC21 Quản lý phòng và thiết bị*


<a id="sec-2-6-23"></a>

### 2.6.23 UC22 – Quản lý khóa học

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC22</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quản lý khóa học</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý tạo, sửa, ngừng mở, mở lại hoặc xóa khóa học. Khóa học là khuôn để mở lớp, gồm mục tiêu đầu ra, đề cương, số buổi chuẩn.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Trung tâm thiết kế một chương trình học mới, cập nhật đề cương, hoặc thôi mở một chương trình.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Quản lý đã đăng nhập.<br>2. Có ít nhất một môn ở trạng thái Đang sử dụng (UC20).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: khóa học được lưu ở trạng thái Hoạt động hoặc Ngừng mở, hoặc được xóa. Mọi thao tác thêm, sửa, ngừng mở, mở lại, xóa đều được ghi nhật ký.<br>2. Thất bại: danh mục khóa học giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.18, FR-2.19, FR-2.3, FR-2.22</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Danh mục &gt; Khóa học&quot;.</td><td>Hiển thị danh sách khóa gồm tên, môn, cấp độ, số buổi chuẩn, sĩ số tối thiểu, số lớp, trạng thái. Kèm bộ lọc theo môn và nút &quot;Thêm khóa học&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Thêm khóa học&quot;.</td><td>Hiển thị biểu mẫu theo bảng dữ liệu đầu vào. Danh sách Môn học chỉ gồm môn Đang sử dụng.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập thông tin và chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào và kiểm tra tên khóa chưa trùng trong cùng môn.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Lưu khóa học ở trạng thái Hoạt động, ghi nhật ký, cập nhật danh sách và báo &quot;Đã thêm khóa học&quot;. Khóa sẵn sàng để tạo lớp (UC23).</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn một khóa không có lớp nào ở trạng thái Mở đăng ký hoặc Đang diễn ra, chọn &quot;Sửa&quot;, đổi thông tin rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra như bước 3, lưu thay đổi và ghi nhật ký giá trị cũ và mới. Thay đổi chỉ áp cho lớp tạo sau đó. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn một khóa Hoạt động và chọn &quot;Ngừng mở&quot;.</td><td>Hỏi xác nhận. Sau khi xác nhận, khóa chuyển Ngừng mở và không tạo được lớp mới. Các lớp đang có không bị ảnh hưởng. Ghi nhật ký. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn một khóa Ngừng mở và chọn &quot;Mở lại&quot;.</td><td>Khóa chuyển Hoạt động, tạo lớp mới được trở lại. Ghi nhật ký. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn một khóa chưa từng có lớp và chọn &quot;Xóa&quot;.</td><td>Hỏi xác nhận. Sau khi xác nhận, xóa khóa học khỏi danh mục, ghi nhật ký và cập nhật danh sách. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn &quot;Sửa&quot; một khóa đang có lớp ở trạng thái Mở đăng ký hoặc Đang diễn ra.</td><td>Từ chối với thông báo &quot;Khóa học đang có lớp mở đăng ký hoặc đang diễn ra, không thể sửa&quot; và liệt kê các lớp đó. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi xem danh sách, Quản lý chọn &quot;Xóa&quot; một khóa đã từng có lớp.</td><td>Báo &quot;Khóa học đã có lớp, không thể xóa&quot; và đề nghị chuyển &quot;Ngừng mở&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi được hỏi xác nhận ngừng mở hoặc xóa khóa, Quản lý chọn &quot;Hủy&quot;.</td><td>Đóng hộp xác nhận. Danh mục giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi thêm hoặc sửa khóa, Quản lý bỏ trống trường bắt buộc hoặc nhập sai định dạng.</td><td>Báo lỗi ngay tại từng trường, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi thêm hoặc sửa khóa, Quản lý nhập tên trùng với một khóa đã có trong cùng môn (không phân biệt hoa thường).</td><td>Báo &quot;Tên khóa học đã tồn tại trong môn này&quot;, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Tên khóa học không trùng trong cùng một môn, không phân biệt hoa thường.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Không sửa được khóa khi đang có lớp của khóa ở trạng thái Mở đăng ký hoặc Đang diễn ra (FR-2.19).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Khóa đã từng có lớp thì không xóa được, chỉ chuyển Ngừng mở (FR-2.19). Vòng đời là Hoạt động ⇄ Ngừng mở.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Khóa Ngừng mở không tạo được lớp mới. Các lớp đã có của khóa vẫn chạy bình thường.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Đề cương lưu dưới dạng văn bản, hỗ trợ xem trước Markdown gồm tiêu đề, danh sách, chữ đậm và xuống dòng. Không thực thi HTML. Xem mục tiêu và đề cương ở chi tiết. Chỉ nhập học phí khi tạo lớp (FR-2.3).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Sĩ số tối thiểu dùng cho cảnh báo thiếu sĩ số trước buổi đầu 48 giờ (FR-2.22).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Thêm, sửa, ngừng mở, mở lại và xóa khóa học đều được ghi nhật ký, gồm giá trị cũ và mới (mục <a href="#nhat-ky">2.11</a>).</td></tr>
</table>

<a id="table-2-50"></a>

*Bảng 2-50: Đặc tả use case UC22 Quản lý khóa học*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Tên khóa học |  | Có | 1–150 ký tự, không trùng trong cùng môn | Bơi cơ bản 12 buổi |
| 2 | Môn học |  | Có | Môn Đang sử dụng | Bơi |
| 3 | Cấp độ |  | Không | Cơ bản, Trung cấp hoặc Nâng cao | Cơ bản |
| 4 | Số buổi chuẩn | Số buổi của mỗi lớp mở từ khóa | Có | Số nguyên 1–100 | 12 |
| 5 | Sĩ số tối thiểu | Dùng cho cảnh báo thiếu sĩ số (FR-2.22) | Không | Số nguyên ≥ 1 | 5 |
| 6 | Mục tiêu đầu ra | Kết quả học viên đạt được sau khóa | Có | Tối đa 2.000 ký tự | Bơi ếch liên tục 25 m |
| 7 | Đề cương | Theo buổi hoặc theo tuần | Có | Tối đa 10.000 ký tự | Buổi 1–3: làm quen nước, thở |

<a id="table-2-51"></a>

*Bảng 2-51: Dữ liệu đầu vào UC22 Quản lý khóa học*


<a id="sec-2-6-24"></a>

### 2.6.24 UC23 – Tạo lớp và sinh lịch

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC23</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Tạo lớp và sinh lịch</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý mở một lớp từ khóa học. Hệ thống sinh đủ số buổi chuẩn theo quy tắc lặp, bỏ qua ngày nghỉ lễ, kiểm tra xung đột rồi lưu lớp ở trạng thái Nháp.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Quản lý chọn &quot;Tạo lớp&quot; trên một khóa học Hoạt động.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Quản lý đã đăng nhập.<br>2. Khóa học ở trạng thái Hoạt động (UC22).<br>3. Có ít nhất một Huấn luyện viên Hoạt động và một phòng Hoạt động phù hợp với môn của khóa (UC12, UC21).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: lớp ở trạng thái Nháp với đủ số buổi chuẩn, các buổi ở trạng thái Đã lên lịch, không có xung đột. Thao tác được ghi nhật ký.<br>2. Thất bại: không có lớp hay buổi nào được lưu.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.3, FR-2.4, FR-2.5, FR-2.8, FR-2.9, BR-14, BR-15</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở một khóa học Hoạt động và chọn &quot;Tạo lớp&quot;.</td><td>Hiển thị biểu mẫu, điền sẵn tên lớp mặc định, để trống học phí. Danh sách Huấn luyện viên chỉ gồm Huấn luyện viên Hoạt động. Danh sách phòng chỉ gồm phòng Hoạt động phù hợp môn của khóa (BR-15), kèm sức chứa và lịch bận 7 ngày tới của phòng đang chọn.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập các trường theo bảng dữ liệu đầu vào và chọn &quot;Xem trước lịch&quot;.</td><td>Kiểm tra dữ liệu, kiểm tra sĩ số không vượt sức chứa phòng (BR-14) và giờ học nằm trong giờ mở cửa trung tâm của từng thứ đã chọn (FR-2.9).</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Sinh các buổi từ ngày bắt đầu theo các ngày trong tuần đã chọn, bỏ qua ngày nghỉ lễ, cho đến khi đủ số buổi chuẩn. Tính ngày kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Kiểm tra từng buổi về trùng phòng, trùng Huấn luyện viên và phòng bị chặn (FR-2.5).</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Hiển thị danh sách buổi gồm ngày, giờ, phòng, Huấn luyện viên, ngày kết thúc lớp và kết quả &quot;Không có xung đột&quot;. Bật nút &quot;Lưu&quot;.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Xem lại và chọn &quot;Lưu&quot;.</td><td>Kiểm tra lại xung đột trong cùng giao dịch lưu. Lưu lớp ở trạng thái Nháp cùng các buổi Đã lên lịch.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Ghi nhật ký, báo &quot;Đã tạo lớp ở trạng thái Nháp&quot; và mở trang chi tiết lớp có nút &quot;Mở đăng ký&quot; (UC24).</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi nhập thông tin lớp, Quản lý nhập giá bằng 0.</td><td>Chấp nhận. Lớp là lớp miễn phí, học viên đăng ký thành công ngay mà không tạo đơn (FR-3.9). Tiếp tục bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi sinh lịch, một số ngày rơi vào ngày nghỉ lễ. Hệ thống bỏ qua các ngày đó, sinh thêm buổi ở các ngày lặp kế tiếp cho đủ số buổi và đánh dấu &quot;Đã bỏ qua ngày nghỉ&quot; trong bản xem trước. Tiếp tục bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi xem bản xem trước, Quản lý đổi giờ hoặc phòng của riêng một buổi.</td><td>Kiểm tra lại riêng buổi đó về trùng phòng, trùng Huấn luyện viên, phòng bị chặn, phòng phù hợp môn (BR-15) và sức chứa (BR-14). Hợp lệ thì cập nhật bản xem trước. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xem bản xem trước, Quản lý đổi phòng mặc định, giờ, ngày bắt đầu, ngày trong tuần hoặc Huấn luyện viên rồi chọn &quot;Xem trước lịch&quot; lần nữa.</td><td>Bỏ bản xem trước cũ (trừ trường hợp kèm danh sách điều chỉnh từng buổi <code>sessionOverrides</code>). Quay lại bước 2 của luồng cơ bản để kiểm tra và sinh lại lịch.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi nhập thông tin lớp, Quản lý bỏ trống trường bắt buộc hoặc nhập sai định dạng.</td><td>Báo lỗi ngay tại từng trường, không sinh lịch. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi nhập thông tin lớp, Quản lý nhập ngày bắt đầu là hôm nay hoặc ngày đã qua.</td><td>Báo &quot;Ngày bắt đầu phải từ ngày mai trở đi&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi nhập thông tin lớp, Quản lý nhập giờ kết thúc không sau giờ bắt đầu, hoặc thời lượng ngoài 30–240 phút.</td><td>Báo &quot;Thời lượng buổi phải từ 30 đến 240 phút&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi nhập thông tin lớp, Quản lý nhập sĩ số lớn hơn sức chứa phòng đã chọn.</td><td>Báo &quot;Sĩ số vượt sức chứa phòng (tối đa N người)&quot; và yêu cầu giảm sĩ số hoặc chọn phòng khác. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi kiểm tra lịch, có buổi bị trùng phòng, trùng Huấn luyện viên hoặc rơi vào phòng bị chặn. Hệ thống đánh dấu từng buổi kèm lý do và khóa nút &quot;Lưu&quot;. Quản lý đổi giờ, phòng riêng buổi đó, hoặc đổi thông tin và xem trước lại. Quay lại bước 5 của luồng cơ bản khi hết xung đột.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Khi lưu lớp, một buổi vừa bị xung đột do một thay đổi khác được lưu trước. Hệ thống báo &quot;Lịch vừa thay đổi, vui lòng kiểm tra lại&quot;, không lưu lớp. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Quản lý là người chọn phòng. Hệ thống chỉ lọc phòng Hoạt động, phù hợp môn và kiểm tra sức chứa, xung đột; không tự chọn hay xếp hạng gợi ý phòng (FR-2.3).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Chỉ chọn được phòng Hoạt động có môn phù hợp với môn của khóa (BR-15).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Sĩ số không vượt sức chứa phòng, kể cả phòng đổi riêng cho một buổi (BR-14).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Hệ thống sinh buổi cho đến khi đủ số buổi chuẩn của khóa, bỏ qua ngày nghỉ lễ, rồi tự tính ngày kết thúc. Không sinh lịch cả năm (FR-2.4).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Không cho trùng phòng, trùng Huấn luyện viên theo từng buổi, không đặt vào phòng đang bị chặn (FR-2.5). Ràng buộc được kiểm tra cả ở mức cơ sở dữ liệu (NFR-2).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Chỉ Quản lý đặt giá lớp. Nhập học phí khi tạo lớp, nhập 0 cho lớp miễn phí (FR-2.3).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Lớp mới luôn ở trạng thái Nháp, chưa hiển thị cho Khách và Học viên cho đến khi mở đăng ký (UC24).</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Tạo lớp được ghi nhật ký.</td></tr>
</table>

<a id="table-2-52"></a>

*Bảng 2-52: Đặc tả use case UC23 Tạo lớp và sinh lịch*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Tên lớp | Mặc định: tên khóa + tháng bắt đầu | Có | 1–150 ký tự | Bơi cơ bản – T12/2026 |
| 2 | Huấn luyện viên phụ trách |  | Có | Tài khoản Huấn luyện viên Hoạt động | Huấn luyện viên Minh |
| 3 | Phòng |  | Có | Phòng Hoạt động, phù hợp môn (BR-15) | Hồ bơi 1 |
| 4 | Sĩ số | Số chỗ tối đa của lớp | Có | Số nguyên ≥ 1, không vượt sức chứa phòng (BR-14) | 15 |
| 5 | Giá | Học phí cả lớp | Có | VND, số nguyên, không âm, có thể bằng 0 | 1.200.000 |
| 6 | Ngày bắt đầu |  | Có | dd/mm/yyyy, từ ngày mai trở đi | 01/12/2026 |
| 7 | Ngày trong tuần | Quy tắc lặp | Có | Ít nhất một ngày từ Thứ 2 đến Chủ nhật | Thứ 2, 4, 6 |
| 8 | Giờ bắt đầu và giờ kết thúc | Áp cho mọi buổi | Có | Kết thúc sau bắt đầu, thời lượng 30–240 phút | 18:00–19:00 |

<a id="table-2-53"></a>

*Bảng 2-53: Dữ liệu đầu vào UC23 Tạo lớp và sinh lịch*


<a id="sec-2-6-25"></a>

### 2.6.25 UC24 – Mở đăng ký và cập nhật lớp

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC24</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Mở đăng ký và cập nhật lớp</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý (chính); Bộ lập lịch (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý chuyển lớp từ Nháp sang Mở đăng ký, sửa lớp theo quy tắc của từng trạng thái, tăng sĩ số lớp đang mở hoặc xóa lớp Nháp.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Quản lý đã xem lại lớp Nháp và muốn mở bán, hoặc cần chỉnh thông tin, tăng sĩ số của một lớp.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Quản lý đã đăng nhập.<br>2. Lớp tồn tại (UC23).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: lớp ở trạng thái mới hoặc thông tin lớp được cập nhật. Lớp Mở đăng ký hiển thị cho Khách và Học viên. Thao tác được ghi nhật ký.<br>2. Thất bại: lớp giữ nguyên trạng thái và thông tin.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.16, FR-2.10, BR-7, BR-14</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Lớp học&quot; và chọn một lớp Nháp.</td><td>Hiển thị chi tiết lớp gồm thông tin, danh sách buổi và các nút &quot;Sửa&quot;, &quot;Xóa&quot;, &quot;Mở đăng ký&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Mở đăng ký&quot;.</td><td>Kiểm tra lớp có đủ số buổi chuẩn, các buổi không xung đột và buổi đầu chưa bắt đầu.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Hỏi xác nhận kèm lưu ý &quot;Sau khi mở đăng ký, lớp không sửa được giá và không giảm được sĩ số&quot;.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Xác nhận&quot;.</td><td>Chuyển lớp sang Mở đăng ký, ghi nhật ký và báo &quot;Lớp đã mở đăng ký&quot;.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Lớp xuất hiện trong danh sách lớp đang mở (UC19) với số chỗ còn lại. Học viên đăng ký được theo UC27.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Ở trang chi tiết lớp Nháp, Quản lý chọn &quot;Sửa&quot;, đổi bất kỳ thông tin nào rồi chọn &quot;Lưu&quot;.</td><td>Nếu chỉ đổi Huấn luyện viên (không đổi ngày bắt đầu, thứ, khung giờ chung, phòng mặc định hay điều chỉnh buổi), hệ thống kiểm tra xung đột Huấn luyện viên mới trên các buổi hiện có và giữ nguyên phòng/giờ đã tùy chỉnh của từng buổi. Nếu đổi quy tắc lịch hoặc phòng mặc định, hệ thống kiểm tra và sinh lại lịch như UC23 từ bước 2 đến bước 5. Khi hợp lệ thì lưu thay đổi và ghi nhật ký giá trị cũ và mới. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Ở trang chi tiết lớp Nháp, Quản lý chọn &quot;Xóa&quot;.</td><td>Hỏi xác nhận. Sau khi xác nhận, xóa lớp cùng mọi buổi của lớp, ghi nhật ký và cập nhật danh sách. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Quản lý chọn một lớp Mở đăng ký, chọn &quot;Tăng sĩ số&quot;, nhập sĩ số mới và chọn &quot;Lưu&quot;.</td><td>Kiểm tra sĩ số mới lớn hơn sĩ số hiện tại và không vượt sức chứa phòng của mọi buổi (BR-14). Lưu và ghi nhật ký. Chỗ tăng thêm mở cho bất kỳ ai đăng ký trước (BR-7). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Trên lớp Mở đăng ký hoặc Đang diễn ra, Quản lý chọn đổi giờ, đổi phòng, hủy một buổi hoặc đổi Huấn luyện viên.</td><td>Chuyển sang UC30 cho thao tác trên buổi, UC31 cho đổi Huấn luyện viên. Lớp Mở đăng ký muốn hủy cả lớp thì chuyển sang UC32. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi buổi đầu bắt đầu, Bộ lập lịch chuyển lớp sang Đang diễn ra và đóng đăng ký. Đơn đang chờ thanh toán vẫn trả được nếu QR còn hạn (FR-2.16). Khi buổi cuối kết thúc, lớp chuyển Kết thúc. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trên lớp Mở đăng ký, Quản lý cố sửa giá, giảm sĩ số hoặc sửa thông tin khác ngoài sĩ số.</td><td>Các trường này bị khóa. Báo &quot;Lớp đã mở đăng ký, chỉ được tăng sĩ số&quot;. Thông tin lớp giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi tăng sĩ số, Quản lý nhập sĩ số vượt sức chứa phòng của một buổi, hoặc không lớn hơn sĩ số hiện tại.</td><td>Báo &quot;Sĩ số vượt sức chứa phòng&quot; và liệt kê các buổi có phòng nhỏ hơn, hoặc báo &quot;Sĩ số mới phải lớn hơn sĩ số hiện tại&quot;. Không lưu. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Quản lý chọn một lớp Đang diễn ra, Kết thúc hoặc Đã hủy để sửa thông tin lớp.</td><td>Không hiển thị nút &quot;Sửa&quot;. Báo &quot;Lớp ở trạng thái này không sửa được thông tin&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Quản lý chọn &quot;Xóa&quot; trên lớp không ở trạng thái Nháp.</td><td>Không cho xóa. Nếu lớp đang Mở đăng ký thì gợi ý &quot;Hủy lớp&quot; (UC32). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi được hỏi xác nhận xóa lớp Nháp hoặc mở đăng ký, Quản lý chọn &quot;Hủy&quot;.</td><td>Đóng hộp xác nhận. Lớp giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Khi kiểm tra trước khi mở đăng ký, lớp có buổi xung đột, ví dụ phòng bị chặn sau khi tạo lớp. Hệ thống báo &quot;Lớp có buổi xung đột&quot; và liệt kê các buổi. Không mở đăng ký. Quản lý sửa lớp Nháp rồi quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Khi kiểm tra trước khi mở đăng ký, buổi đầu đã bắt đầu hoặc đã qua. Hệ thống báo &quot;Buổi đầu đã qua, vui lòng sửa ngày bắt đầu&quot;. Không mở đăng ký. Quản lý sửa lớp Nháp rồi quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Vòng đời lớp là Nháp → Mở đăng ký → Đang diễn ra → Kết thúc, hoặc Mở đăng ký → Đã hủy (FR-2.16).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Lớp Nháp sửa được mọi thông tin và xóa thẳng được.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Lớp Mở đăng ký chỉ được tăng sĩ số, không vượt sức chứa phòng (BR-14). Giá chỉ sửa khi lớp còn Nháp.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Chỗ tăng thêm mở cho bất kỳ ai đăng ký trước (BR-7).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Lịch từng buổi đổi qua UC30, Huấn luyện viên đổi qua UC31. Lớp Đang diễn ra, Kết thúc, Đã hủy không sửa thông tin lớp.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Đăng ký đóng khi buổi đầu bắt đầu. Bộ lập lịch tự chuyển trạng thái lớp sang Đang diễn ra và Kết thúc.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Lớp Nháp không hiển thị cho Khách và Học viên (FR-2.10 chỉ liệt kê lớp đang mở).</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Mở đăng ký, sửa lớp Nháp, tăng sĩ số và xóa lớp Nháp đều được ghi nhật ký (mục <a href="#nhat-ky">2.11</a>).</td></tr>
</table>

<a id="table-2-54"></a>

*Bảng 2-54: Đặc tả use case UC24 Mở đăng ký và cập nhật lớp*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Sĩ số mới | Khi tăng sĩ số lớp Mở đăng ký | Có nếu tăng sĩ số | Số nguyên lớn hơn sĩ số hiện tại, không vượt sức chứa phòng của mọi buổi | 20 |
| 2 | Thông tin lớp | Khi sửa lớp Nháp | Có nếu sửa lớp Nháp | Như bảng dữ liệu đầu vào của UC23 |  |

<a id="table-2-55"></a>

*Bảng 2-55: Dữ liệu đầu vào UC24 Mở đăng ký và cập nhật lớp*


<a id="sec-2-6-26"></a>

### 2.6.26 UC25 – Chặn phòng

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC25</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Chặn phòng</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý đặt, sửa hoặc hủy chặn một phòng trong một khoảng thời gian với loại Bảo trì, Sự kiện hoặc Khác. Buổi đã có bị trùng được liệt kê để Quản lý xử lý từng buổi.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Phòng cần bảo trì, sửa thiết bị hỏng lâu, dùng cho sự kiện, hoặc không dùng được vì lý do khác.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Quản lý đã đăng nhập.<br>2. Phòng tồn tại (UC21).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: lưu lịch chặn cùng tất cả đổi hoặc hủy buổi đã chọn. Không còn buổi trùng chưa xử lý. Ghi nhật ký và gửi thông báo.<br>2. Thất bại: không có lần chặn nào được lưu. Lịch phòng giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.6, FR-2.7, FR-2.5, mục <a href="#gio-quy-dinh">2.7.2</a></td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Chặn phòng tập&quot;.</td><td>Hiển thị các lần chặn của phòng gồm thời gian từ, đến, loại, ghi chú, trạng thái, cùng nút &quot;Tạo lịch chặn phòng&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Tạo lịch chặn phòng&quot;.</td><td>Hiển thị lựa chọn Bắt đầu ngay hoặc mốc tương lai, giờ kết thúc, loại và ghi chú.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập thông tin và chọn &quot;Xem trước buổi trùng&quot;.</td><td>Kiểm tra dữ liệu, rồi tìm các buổi Đã lên lịch của phòng có thời gian giao với khoảng chặn.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn phương án cho từng buổi bị ảnh hưởng nếu có và xác nhận lưu.</td><td>Kiểm tra lại tất cả phương án rồi lưu đồng thời thay đổi lịch và lần chặn ở trạng thái Có hiệu lực, ghi nhật ký và báo &quot;Đã chặn phòng&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Ở danh sách chặn phòng, Quản lý chọn một lần chặn Có hiệu lực, chọn &quot;Sửa&quot;, đổi thời gian, loại hoặc ghi chú rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra và tìm buổi trùng như bước 3. Buổi mới bị trùng được liệt kê và xử lý như khi thêm lần chặn. Lưu thay đổi và ghi nhật ký giá trị cũ và mới. Buổi đã hủy do lần chặn cũ không tự khôi phục. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Ở danh sách chặn phòng, Quản lý chọn một lần chặn Có hiệu lực và chọn &quot;Hủy chặn&quot;.</td><td>Hỏi xác nhận. Sau khi xác nhận, lần chặn chuyển Đã hủy, ghi nhật ký. Phòng xếp lại được trong khoảng đó. Buổi đã hủy do lần chặn này không tự khôi phục, hệ thống báo &quot;Các buổi đã hủy không được khôi phục&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi có buổi trùng, hiển thị lớp, phòng, ngày giờ, Huấn luyện viên và số học viên. Nếu có buổi đang học, đề xuất bắt đầu chặn khi buổi kết thúc và kiểm tra lại cả các buổi nối tiếp. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Với từng buổi trong danh sách &quot;Buổi cần xử lý&quot;, Quản lý chọn &quot;Đổi phòng&quot;, &quot;Đổi giờ&quot; hoặc &quot;Hủy buổi&quot;.</td><td>Áp dụng kiểm tra UC30. Khi tất cả phương án hợp lệ và được xác nhận, lưu đồng thời, ghi nhật ký, thông báo học viên và Huấn luyện viên. Nếu có lỗi, không ghi thay đổi nào. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi được hỏi xác nhận hủy chặn, Quản lý chọn &quot;Hủy&quot;.</td><td>Đóng hộp xác nhận. Lần chặn giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi nhập thông tin chặn, Quản lý bỏ trống trường bắt buộc hoặc nhập thời điểm Đến không sau thời điểm Từ.</td><td>Báo lỗi ngay tại trường đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi nhập lịch chặn, Quản lý chọn thời điểm bắt đầu đã qua hoặc kết thúc không hợp lệ.</td><td>Yêu cầu chọn Bắt đầu ngay hoặc mốc tương lai, kết thúc sau bắt đầu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xem danh sách buổi bị trùng, Quản lý chọn &quot;Quay lại&quot; thay vì &quot;Xác nhận chặn&quot;.</td><td>Không lưu lần chặn. Quay lại bước 3 của luồng cơ bản với dữ liệu đã nhập.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi xử lý buổi cần xử lý, Quản lý chọn đổi hoặc hủy một buổi còn dưới 12 giờ trước khi bắt đầu.</td><td>Yêu cầu xác nhận thay đổi sát giờ và nhập lý do. Không vượt quy tắc phòng và trùng lịch. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Không cho phép hai lịch chặn có hiệu lực trùng nhau tại cùng phòng. Chỉ Quản lý xem ghi chú bảo trì. Học viên và Huấn luyện viên xem thay đổi liên quan đến lịch của mình. Khoảng chặn tính từ lúc bắt đầu đến trước thời điểm kết thúc, không tính buổi vừa kết thúc đúng giờ bắt đầu chặn (FR-2.6).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Trong khoảng chặn, không xếp được lớp hay buổi mới vào phòng (FR-2.5).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Chặn trùng buổi đã có thì hệ thống liệt kê các buổi, Quản lý đổi phòng, đổi giờ hoặc hủy từng buổi theo UC30 (FR-2.7).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Bản thân việc đặt chặn không bị giới hạn giờ. Việc xử lý từng buổi bị trùng áp giờ quy định của UC30 (mục <a href="#gio-quy-dinh">2.7.2</a>).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Buổi đã hủy không tự khôi phục khi sửa hoặc hủy lần chặn (FR-2.7).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Vòng đời lần chặn là Có hiệu lực → Đã hủy.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Đặt, sửa và hủy chặn phòng được ghi nhật ký.</td></tr>
</table>

<a id="table-2-56"></a>

*Bảng 2-56: Đặc tả use case UC25 Chặn phòng*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Từ | Thời điểm bắt đầu chặn | Có | Bắt đầu ngay hoặc ngày giờ tương lai | 07/12/2026 06:00 |
| 2 | Đến | Thời điểm kết thúc chặn | Có | dd/mm/yyyy hh:mm, sau Từ và sau thời điểm hiện tại | 07/12/2026 22:00 |
| 3 | Loại |  | Có | Bảo trì, Sự kiện hoặc Khác | Bảo trì |
| 4 | Ghi chú | Lý do hoặc nội dung chặn | Không | Tối đa 2.000 ký tự | Thay hệ thống lọc nước |

<a id="table-2-57"></a>

*Bảng 2-57: Dữ liệu đầu vào UC25 Chặn phòng*


<a id="sec-2-6-27"></a>

### 2.6.27 UC26 – Quản lý ngày nghỉ lễ

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC26</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quản lý ngày nghỉ lễ</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý thêm, sửa, xóa ngày nghỉ (một ngày hoặc một khoảng ngày) kèm tên. Lịch sinh sau đó bỏ qua ngày nghỉ. Buổi đã sinh rơi vào ngày nghỉ được Quản lý xử lý từng buổi.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Đầu năm Quản lý nhập lịch nghỉ lễ, hoặc trung tâm quyết định nghỉ thêm một ngày.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Quản lý đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: ngày nghỉ được lưu. Mọi lịch sinh sau đó bỏ qua ngày nghỉ. Buổi đã sinh bị ảnh hưởng được hủy hoặc dời, học viên và Huấn luyện viên được thông báo. Thao tác được ghi nhật ký.<br>2. Thất bại: danh sách ngày nghỉ và lịch các buổi giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.8, FR-2.4, FR-2.5, mục <a href="#gio-quy-dinh">2.7.2</a></td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Danh mục &gt; Ngày nghỉ&quot;.</td><td>Hiển thị danh sách ngày nghỉ theo năm gồm tên, từ ngày, đến ngày, cùng nút &quot;Thêm ngày nghỉ&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Thêm ngày nghỉ&quot;.</td><td>Hiển thị biểu mẫu Tên, Từ ngày, Đến ngày. Chọn hai ngày giống nhau khi nghỉ một ngày.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập thông tin và chọn &quot;Xem trước buổi trùng&quot;.</td><td>Kiểm tra dữ liệu, rồi tìm các buổi Đã lên lịch rơi vào ngày nghỉ.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn phương án cho từng buổi bị ảnh hưởng nếu có và xác nhận lưu.</td><td>Kiểm tra lại danh sách và từng phương án. Lưu đồng thời ngày nghỉ và các thay đổi buổi học, ghi nhật ký, cập nhật danh sách và báo &quot;Đã thêm ngày nghỉ&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trên danh sách ngày nghỉ, Quản lý chọn một ngày nghỉ, chọn &quot;Sửa&quot;, đổi tên hoặc khoảng ngày rồi chọn &quot;Lưu&quot;.</td><td>Kiểm tra như khi tạo, yêu cầu xử lý hết các buổi trùng trước khi lưu. Không tự khôi phục buổi cũ. Ghi nhật ký. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Trên danh sách ngày nghỉ, Quản lý chọn một ngày nghỉ và chọn &quot;Xóa&quot;.</td><td>Hỏi xác nhận, rồi xóa và ghi nhật ký. Lịch sinh sau đó không bỏ qua ngày này nữa. Buổi đã hủy hoặc đã dời không tự khôi phục. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi phát hiện buổi trùng ngày nghỉ, liệt kê theo lớp và yêu cầu chọn phương án cho từng buổi trước khi xác nhận. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Trong danh sách &quot;Buổi cần xử lý&quot;, Quản lý chọn một buổi và chọn &quot;Hủy buổi&quot;.</td><td>Yêu cầu lý do hủy. Kiểm tra điều kiện theo UC30 và đưa vào danh sách phương án chờ xác nhận chung. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Trong danh sách &quot;Buổi cần xử lý&quot;, Quản lý chọn một buổi, chọn &quot;Dời sang ngày khác&quot;, nhập ngày giờ mới và xác nhận.</td><td>Kiểm tra theo UC30, giữ thời lượng, không nằm trong ngày nghỉ và thêm phương án vào bản xem trước. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Trong danh sách &quot;Buổi cần xử lý&quot;, Quản lý chọn một buổi và chọn &quot;Dời xuống cuối khóa&quot;.</td><td>Đề xuất ngày lặp tiếp theo sau ngày kết thúc lớp, bỏ qua ngày nghỉ, dùng giờ chuẩn. Cho áp dụng theo đợt và kiểm tra từng lịch mới trước khi lưu. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi thêm hoặc sửa ngày nghỉ, Quản lý bỏ trống tên hoặc Từ ngày, hoặc nhập Đến ngày trước Từ ngày.</td><td>Báo lỗi ngay tại trường đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi thêm hoặc sửa ngày nghỉ, Quản lý nhập khoảng ngày giao với một ngày nghỉ đã khai báo.</td><td>Báo &quot;Khoảng ngày trùng với ngày nghỉ đã có&quot;, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi xử lý buổi cần xử lý, Quản lý chọn hủy hoặc dời một buổi còn dưới 12 giờ trước khi bắt đầu mà chưa bật cờ khẩn cấp.</td><td>Yêu cầu cờ thay đổi sát giờ và lý do. Chưa xác nhận thì chưa lưu ngày nghỉ. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi dời một buổi sang ngày khác hoặc xuống cuối khóa, thời điểm mới bị trùng phòng, trùng Huấn luyện viên, phòng bị chặn hoặc rơi vào ngày nghỉ. Báo lý do xung đột, không lưu. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi bật cờ khẩn cấp, Quản lý bỏ trống lý do hoặc nhập lý do dưới 5 ký tự.</td><td>Báo &quot;Vui lòng nhập lý do từ 5 đến 500 ký tự&quot;, không lưu. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi chọn hủy buổi bị ảnh hưởng, buổi đó là buổi hoạt động (chưa hủy) cuối cùng còn lại của lớp.</td><td>Báo lỗi yêu cầu dùng chức năng &quot;Hủy cả lớp&quot; (UC32) và không hủy buổi này. Use case kết thúc hoặc Quản lý chọn phương án dời buổi.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Ngày nghỉ do Quản lý nhập tay, gồm một ngày hoặc một khoảng ngày (FR-2.8).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Không tạo ngày nghỉ trong quá khứ hoặc hôm nay nếu đã có buổi bị ảnh hưởng bắt đầu. Không sửa hay xóa ngày nghỉ đã kết thúc. Lịch mới bỏ qua ngày nghỉ (FR-2.4).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Thêm ngày nghỉ sau khi lịch đã sinh thì Quản lý chọn hủy, dời sang ngày khác, hoặc dời xuống cuối khóa cho từng buổi bị ảnh hưởng (FR-2.8).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Dời xuống cuối khóa giữ cho lớp đủ số buổi chuẩn. Buổi mới đặt theo quy tắc lặp của lớp.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Hủy hoặc đổi giờ từng buổi áp giờ quy định 12 giờ và ngoại lệ khẩn cấp (mục <a href="#gio-quy-dinh">2.7.2</a>). Hệ thống không tự thêm buổi bù khi Quản lý chọn hủy và không cho hủy buổi hoạt động cuối cùng của lớp (phải dùng UC32). Mọi thao tác hủy, dời sang ngày khác hoặc dời xuống cuối khóa đều cập nhật lại ngày bắt đầu/kết thúc lớp theo các buổi chưa hủy còn lại.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Chỉ lưu ngày nghỉ và toàn bộ phương án cùng lúc sau khi kiểm tra lại, kể cả trùng giữa các phương án. Nếu thiếu, trùng, sai buổi hoặc xung đột thì không ghi dữ liệu. Áp dụng BR-2, BR-14, BR-15 và FR-2.5.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Thông báo đổi hoặc hủy buổi gửi học viên đã đăng ký và Huấn luyện viên liên quan qua email và ứng dụng.</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Thêm, sửa, xóa ngày nghỉ, hủy buổi, dời buổi đều được ghi nhật ký (mục <a href="#nhat-ky">2.11</a>).</td></tr>
</table>

<a id="table-2-58"></a>

*Bảng 2-58: Đặc tả use case UC26 Quản lý ngày nghỉ lễ*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Tên ngày nghỉ |  | Có | 1–150 ký tự | Tết Dương lịch |
| 2 | Từ ngày |  | Có | dd/mm/yyyy | 01/01/2027 |
| 3 | Đến ngày | Bỏ trống nếu nghỉ một ngày | Không | dd/mm/yyyy, không trước Từ ngày | 01/01/2027 |
| 4 | Phương án xử lý | Cho từng buổi bị ảnh hưởng | Có nếu có buổi bị ảnh hưởng | Hủy buổi, Dời sang ngày khác hoặc Dời xuống cuối khóa | Dời xuống cuối khóa |
| 5 | Ngày giờ mới |  | Có nếu chọn Dời sang ngày khác | Sau thời điểm hiện tại, thời lượng giữ nguyên | 03/01/2027 18:00 |
| 6 | Cờ khẩn cấp | Chỉ vượt mốc báo trước | Không | Bật hoặc tắt | Tắt |
| 7 | Lý do |  | Có nếu hủy hoặc bật cờ khẩn cấp | 5–500 ký tự | Nghỉ lễ đột xuất theo thông báo |

<a id="table-2-59"></a>

*Bảng 2-59: Dữ liệu đầu vào UC26 Quản lý ngày nghỉ lễ*


<a id="sec-2-6-28"></a>

### 2.6.28 UC27 – Đăng ký lớp

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC27</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Đăng ký lớp</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên (chính); Lễ tân (đăng ký hộ, cần quyền <code>enrollment.create</code>); Dịch vụ thanh toán VietQR (phụ); Bộ lập lịch (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Học viên đăng ký cả lớp một lần. Lớp miễn phí thì đăng ký thành công ngay. Lớp có giá thì hệ thống giữ một chỗ và tạo đơn có hạn 15 phút để thanh toán.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên chọn &quot;Đăng ký&quot; trên trang lớp, hoặc Lễ tân chọn &quot;Đăng ký lớp&quot; trên hồ sơ thành viên.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Học viên đã đăng nhập, hoặc Lễ tân đã đăng nhập và đã mở hồ sơ thành viên (UC10).<br>2. Lớp ở trạng thái Mở đăng ký và buổi đầu chưa bắt đầu.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: lớp miễn phí thì đăng ký ở trạng thái Đã đăng ký. Lớp có giá thì đăng ký Đã đăng ký sau khi đơn được thanh toán, kèm biên nhận.<br>2. Thất bại: không có đăng ký nào được tạo. Nếu đơn hết hạn chưa trả thì đơn và đăng ký chuyển Hết hạn, chỗ được nhả. Nếu tiền về trễ khi lớp đã hết chỗ, hoặc số tiền không khớp, thì đơn chuyển Chờ đối soát (UC37), đăng ký vẫn hết hạn và nhả chỗ như bình thường.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.11, FR-3.1, FR-3.6, FR-3.7, FR-3.9, BR-1, BR-2, BR-3, BR-4, BR-5, BR-9</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Học viên: mở trang lớp và chọn &quot;Đăng ký&quot;. Lễ tân: trên hồ sơ thành viên chọn &quot;Đăng ký lớp&quot; rồi chọn lớp.</td><td>Kiểm tra lớp còn Mở đăng ký và buổi đầu chưa bắt đầu.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Kiểm tra không trùng giờ với lớp Học viên đang có (BR-2), không trùng môn với lớp đang học hoặc sắp học (BR-9). Kiểm tra Học viên chưa có đăng ký Chờ thanh toán hoặc Đã đăng ký ở lớp này. Kiểm tra người dưới 16 tuổi đã có người liên hệ khẩn cấp.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Hiển thị tóm tắt gồm lớp, lịch các buổi, phòng, Huấn luyện viên, giá, số chỗ còn lại và chính sách &quot;Không hoàn tiền khi tự hủy&quot; (BR-5). Kèm nút &quot;Xác nhận đăng ký&quot;.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Xác nhận đăng ký&quot;.</td><td>Trong một giao dịch, kiểm tra lớp còn chỗ và giữ một chỗ. Tạo đăng ký Chờ thanh toán và đơn Chờ thanh toán có hạn theo cấu hình (<code>payment.order_expiry_minutes</code>, mặc định 15 phút — BR-3, BR-4).</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Học viên: dùng QR. Lễ tân: chọn phương thức &quot;QR&quot; hoặc &quot;Tiền mặt&quot; theo lựa chọn của khách.</td><td>Chuyển sang UC35 để thanh toán bằng QR, hoặc UC36 để thu tiền mặt. Màn hình hiển thị rõ hạn đơn, không có nút làm mới.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Thanh toán thành công: đơn chuyển Đã thanh toán, đăng ký chuyển Đã đăng ký, phát hành biên nhận. Gửi thông báo thanh toán thành công cho Học viên qua email và ứng dụng.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Hiển thị &quot;Đăng ký thành công&quot;. Các buổi của lớp xuất hiện trong lịch học của Học viên (UC29). Nếu Lễ tân làm hộ thì ghi nhật ký.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Ở bước xác nhận, Học viên hoặc Lễ tân xác nhận đăng ký một lớp có giá bằng 0.</td><td>Trong một giao dịch, giữ chỗ và tạo đăng ký Đã đăng ký ngay, không tạo đơn (FR-3.9). Gửi thông báo &quot;Đăng ký lớp miễn phí thành công&quot; cho Học viên qua ứng dụng. Quay lại bước 7 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi đơn còn hạn, Học viên đóng màn hình thanh toán rồi mở lại đơn trong &quot;Lịch học của tôi&quot;.</td><td>Hiển thị lại QR cũ và thời gian còn lại của đơn. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi đơn đã chuyển Hết hạn, tiền chuyển khoản đúng số tiền của đơn mới về và lớp vẫn còn chỗ (FR-3.6). Đơn chuyển từ Hết hạn sang Đã thanh toán, đăng ký chuyển từ Hết hạn sang Đã đăng ký, giữ lại một chỗ, phát hành biên nhận và gửi thông báo thanh toán thành công. Quay lại bước 7 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi Học viên hoặc Lễ tân chọn đăng ký, lớp không còn Mở đăng ký hoặc buổi đầu đã bắt đầu. Báo &quot;Lớp đã đóng đăng ký&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi kiểm tra điều kiện, lớp có buổi trùng giờ với lớp Học viên đang có (BR-2). Báo &quot;Lịch học bị trùng giờ với lớp …&quot; và nêu buổi bị trùng. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi kiểm tra điều kiện, Học viên đã có một lớp cùng môn đang học hoặc sắp học (BR-9). Báo &quot;Bạn đã có lớp … cùng môn&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi kiểm tra điều kiện, Học viên đã có đăng ký Chờ thanh toán hoặc Đã đăng ký ở lớp này. Báo &quot;Bạn đã đăng ký lớp này&quot;. Nếu đăng ký đang Chờ thanh toán thì hiển thị liên kết tới đơn. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi kiểm tra điều kiện, Học viên dưới 16 tuổi chưa có người liên hệ khẩn cấp. Báo yêu cầu bổ sung hồ sơ (UC07). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Khi xác nhận đăng ký, lớp vừa hết chỗ do người khác giữ chỗ trước. Báo &quot;Lớp đã đầy&quot;, lớp hiển thị nhãn &quot;Đã đầy&quot; (FR-2.10). Không tạo đăng ký. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Khi chờ thanh toán, đơn hết thời hạn cấu hình (<code>payment.order_expiry_minutes</code>, mặc định 15 phút) mà chưa được trả. Bộ lập lịch chuyển đơn và đăng ký sang Hết hạn, hủy QR, nhả chỗ. Chỗ nhả mở lại cho bất kỳ ai đăng ký trước (BR-7). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2">Khi đơn còn Chờ thanh toán, Học viên hoặc Lễ tân chọn &quot;Hủy&quot; đơn.</td><td>Chuyển sang UC28 để hủy đơn chưa trả. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>9</b></td><td colspan="2"></td><td>Khi đơn đã chuyển Hết hạn, tiền chuyển khoản mới về nhưng lớp đã hết chỗ (FR-3.6). Đơn chuyển Chờ đối soát, đăng ký giữ Hết hạn, không giữ chỗ. Thông báo Quản lý và Lễ tân qua ứng dụng, xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>10</b></td><td colspan="2"></td><td>Khi chờ thanh toán hoặc sau khi đơn hết hạn, số tiền nhận không khớp số tiền của đơn (FR-3.6). Đơn chuyển Chờ đối soát, không kích hoạt đăng ký. Đăng ký vẫn chuyển Hết hạn khi tới hạn đơn, nhả chỗ như bình thường (BR-7). Thông báo Quản lý và Lễ tân qua ứng dụng, xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>11</b></td><td colspan="2"></td><td>Khi Lễ tân đã thu tiền mặt cho đơn, tiền QR của cùng đơn vẫn về (FR-3.6). Đơn và đăng ký giữ nguyên. Giao dịch được đánh dấu Trả trùng và vào danh sách cần xử lý, thông báo Quản lý và Lễ tân qua ứng dụng, xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Học viên đăng ký cả lớp một lần và tự có tất cả buổi của lớp (FR-2.11). Đăng ký lớp không cần có gói thành viên (BR-1).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Không trùng giờ với buổi của lớp mà Học viên đang có đăng ký Chờ thanh toán hoặc Đã đăng ký (BR-2).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Mỗi Học viên chỉ có một lớp của cùng một môn ở trạng thái đang học hoặc sắp học (BR-9).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Chỗ được giữ từ lúc tạo đơn đến hết hạn đơn. Đơn hết hạn theo cấu hình (<code>payment.order_expiry_minutes</code>, mặc định 15 phút), không làm mới (BR-3, BR-4, FR-3.1).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Lớp giá bằng 0 thì đăng ký thành công ngay, không tạo đơn (FR-3.9).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Chính sách hoàn tiền khi hủy lớp trước khai giảng (mốc cấu hình <code>policy.member_cancel_refund_hours</code>, mặc định 24 giờ theo BR-5) được hiển thị trước khi xác nhận.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Đăng ký đồng thời không được vượt sĩ số (NFR-2).</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Lễ tân cần quyền <code>enrollment.create</code>. Thu bằng QR cần <code>payment.qr</code>, thu tiền mặt cần <code>payment.cash</code>. Thiếu quyền thì nút bị ẩn và API trả lỗi 403. Đăng ký hộ được ghi nhật ký.</td></tr>
<tr><td style="text-align:center">R9</td><td colspan="3">Lễ tân đăng ký hộ được cho cả tài khoản Chưa kích hoạt (FR-1.2).</td></tr>
</table>

<a id="table-2-60"></a>

*Bảng 2-60: Đặc tả use case UC27 Đăng ký lớp*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Lớp | Lớp cần đăng ký | Có | Lớp Mở đăng ký và buổi đầu chưa bắt đầu | Bơi cơ bản – T12/2026 |
| 2 | Thành viên | Khi Lễ tân đăng ký hộ | Có nếu Lễ tân thực hiện | Tra cứu theo Email/SĐT hoặc mã thành viên (UC10) | M000123 |
| 3 | Phương thức thanh toán | Khi lớp có giá | Có nếu lớp có giá | Học viên chỉ dùng QR. Lễ tân chọn QR hoặc Tiền mặt | QR |

<a id="table-2-61"></a>

*Bảng 2-61: Dữ liệu đầu vào UC27 Đăng ký lớp*


<a id="sec-2-6-29"></a>

### 2.6.29 UC28 – Hủy đăng ký lớp

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC28</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Hủy đăng ký lớp</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên (chính); Lễ tân (làm hộ, cần quyền <code>enrollment.cancel</code>); Quản lý (làm hộ); Dịch vụ thanh toán VietQR (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Học viên (hoặc Lễ tân/Quản lý hủy hộ) hủy đăng ký đã thanh toán trước khi lớp khai giảng, hoặc hủy đơn chưa trả. Hủy trước mốc giờ cấu hình (mặc định 24 giờ trước buổi đầu) được chuyển chờ hoàn 100%; hủy sát giờ hơn thì không hoàn tiền.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên chọn &quot;Hủy đăng ký lớp&quot; trong chi tiết buổi học hoặc &quot;Hủy đơn chưa thanh toán&quot; trên màn hình QR, hoặc Lễ tân/Quản lý chọn &quot;Hủy đăng ký&quot; trên hồ sơ thành viên.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Học viên đã đăng nhập, hoặc Lễ tân/Quản lý đã đăng nhập và đã mở hồ sơ thành viên (UC10).<br>2. Học viên có đăng ký Chờ thanh toán hoặc Đã đăng ký.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: đơn chưa trả hoặc hủy sát giờ (ngắn hơn mốc cấu hình <code>policy.member_cancel_refund_hours</code>, mặc định 24 giờ) / lớp 0đ chuyển Đã hủy; đăng ký đã thanh toán hủy trước mốc cấu hình chuyển Chờ hoàn tiền (<code>AWAITING_REFUND</code>). Chỗ được nhả ngay và mở lại cho bất kỳ ai đăng ký trước. Thao tác của nhân sự được ghi nhật ký.<br>2. Thất bại: đăng ký giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.12, FR-3.1, FR-3.6, FR-3.10, BR-5, BR-7, BR-8</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Học viên: trong &quot;Lịch học của tôi&quot; chọn lớp đã đăng ký và chọn &quot;Hủy đăng ký&quot;. Lễ tân/Quản lý: làm tương tự trên hồ sơ thành viên.</td><td>Kiểm tra đăng ký ở trạng thái Đã đăng ký và buổi đầu của lớp chưa bắt đầu.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Hiển thị cảnh báo rõ chính sách hoàn tiền theo mốc cấu hình <code>policy.member_cancel_refund_hours</code> (mặc định 24 giờ trước buổi đầu): hủy trước mốc giờ sẽ chuyển Chờ hoàn tiền 100%, hủy sát giờ hơn mốc cấu hình không được hoàn tiền; kèm số tiền đã trả và hai nút &quot;Xác nhận hủy&quot;, &quot;Quay lại&quot;.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn &quot;Xác nhận hủy&quot;.</td><td>Nếu đăng ký lớp có thu phí và còn ít nhất <code>policy.member_cancel_refund_hours</code> trước buổi đầu thì chuyển Chờ hoàn tiền (<code>AWAITING_REFUND</code>) để nhân sự hoàn 100% ở UC37; ngược lại (hủy sát giờ hơn mốc cấu hình hoặc lớp miễn phí 0đ) chuyển Đã hủy (<code>CANCELLED</code>) và không tạo yêu cầu hoàn tiền. Nhả chỗ ngay. Biên nhận đã phát hành (nếu có) giữ nguyên (BR-8).</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Chỗ vừa nhả mở lại cho bất kỳ ai đăng ký trước (BR-7). Nếu Lễ tân hoặc Quản lý làm hộ thì ghi nhật ký. Báo &quot;Đã hủy đăng ký&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi đăng ký đang Chờ thanh toán, Học viên chọn &quot;Hủy đơn&quot; trong thẻ &quot;Đơn chờ thanh toán&quot; của lịch học hoặc &quot;Hủy đơn chưa thanh toán&quot; trên màn hình QR (UC35) hoặc nhân sự chọn hủy đơn trên hồ sơ thành viên.</td><td>Đơn và đăng ký chuyển Đã hủy, QR bị hủy ở phía dịch vụ thanh toán, chỗ được nhả. Không hiện cảnh báo hoàn tiền. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi người dùng chọn hủy đăng ký đã thanh toán, buổi đầu của lớp đã bắt đầu. Báo &quot;Lớp đã khai giảng, không thể hủy đăng ký&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi người dùng chọn hủy, đăng ký đang ở trạng thái Chờ chọn vì trung tâm hủy lớp. Báo &quot;Lớp đã bị hủy, vui lòng chọn phương án&quot; và chuyển sang UC33. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi người dùng hủy đơn chưa trả, webhook thanh toán hoặc thao tác thu tiền mặt của đơn đó được ghi nhận trước. Hệ thống khóa đơn nên chỉ một thao tác thành công. Báo &quot;Đơn đã được thanh toán&quot;, đăng ký đã chuyển Đã đăng ký. Muốn hủy thì làm lại từ bước 1 của luồng cơ bản. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Sau khi đơn chưa trả đã bị hủy, tiền chuyển khoản của đơn đó mới về (FR-3.6). Đơn chuyển từ Đã hủy sang Chờ đối soát. Đăng ký giữ Đã hủy, chỗ đã nhả không được giữ lại. Thông báo Quản lý và Lễ tân qua ứng dụng, xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Lễ tân không có quyền <code>enrollment.cancel</code> mở hồ sơ thành viên để hủy hộ.</td><td>Nút &quot;Hủy đăng ký&quot; và &quot;Hủy&quot; bị ẩn. Gọi trực tiếp API thì nhận lỗi 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Ở hộp cảnh báo hủy đăng ký, người dùng chọn &quot;Quay lại&quot; thay vì &quot;Xác nhận hủy&quot;.</td><td>Không thay đổi gì. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Hủy đơn chưa thanh toán làm được bất cứ lúc nào (FR-2.12).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Hủy đăng ký ở trạng thái Đã đăng ký (bao gồm cả lớp có phí lẫn lớp miễn phí 0đ) chỉ làm được trước khi buổi đầu bắt đầu (FR-2.12, BR-5). Với lớp có phí, hủy trước <code>policy.member_cancel_refund_hours</code> (mặc định 24 giờ) chuyển <code>AWAITING_REFUND</code> để hoàn 100%; hủy trong vòng dưới mốc giờ này hoặc lớp miễn phí 0đ chuyển <code>CANCELLED</code> và không tạo yêu cầu hoàn tiền.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Hủy đăng ký đã thanh toán là thao tác không hoàn tác được, phải có bước xác nhận kèm cảnh báo (NFR-11).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Học viên tự hủy làm nhả chỗ. Chỗ nhả mở lại cho bất kỳ ai đăng ký trước (BR-7).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Biên nhận đã phát hành không sửa, không xóa khi hủy đăng ký (BR-8).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Tiền về sau khi đơn chưa trả đã bị hủy thì đơn chuyển Chờ đối soát, đăng ký không được khôi phục (FR-3.6, UC37).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Lễ tân cần quyền <code>enrollment.cancel</code>; Quản lý có sẵn quyền hủy hộ. Hủy hộ do Lễ tân hoặc Quản lý thực hiện đều được ghi nhật ký (ghi rõ người thao tác và học viên được hỗ trợ).</td></tr>
</table>

<a id="table-2-62"></a>

*Bảng 2-62: Đặc tả use case UC28 Hủy đăng ký lớp*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Đăng ký | Đối tượng cần hủy | Có | Đăng ký Chờ thanh toán hoặc Đã đăng ký | Bơi cơ bản – T12/2026 |
| 2 | Xác nhận | Nút "Xác nhận hủy" | Có | Người dùng chọn xác nhận ở hộp thoại cảnh báo |  |

<a id="table-2-63"></a>

*Bảng 2-63: Dữ liệu đầu vào UC28 Hủy đăng ký lớp*


<a id="sec-2-6-30"></a>

### 2.6.30 UC29 – Xem lịch học cá nhân

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC29</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Xem lịch học cá nhân</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên (chính); Bộ lập lịch (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Học viên xem các buổi của lớp đã đăng ký theo tuần, tháng hoặc danh sách và xem thông tin Huấn luyện viên cùng các đơn chờ thanh toán. Hệ thống nhắc trước mỗi buổi 2 giờ.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên mở &quot;Lịch học của tôi&quot;, hoặc chạm vào thông báo nhắc buổi học.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Học viên đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: Học viên thấy lịch học và thông tin liên quan. Không có dữ liệu nào thay đổi.<br>2. Thất bại: không có dữ liệu nào thay đổi.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.13, FR-2.17, FR-1.19</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Lịch học của tôi&quot;.</td><td>Hiển thị lịch tuần hiện tại gồm các buổi của lớp có đăng ký Đã đăng ký. Mỗi buổi có ngày, giờ, lớp, phòng, Huấn luyện viên, trạng thái buổi.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn chế độ &quot;Tuần&quot;, &quot;Tháng&quot; hoặc &quot;Danh sách&quot;, hoặc chuyển sang tuần, tháng khác.</td><td>Hiển thị các buổi trong khoảng đã chọn hoặc tất cả các buổi ở chế độ &quot;Danh sách&quot;.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn một buổi.</td><td>Hiển thị chi tiết buổi gồm lớp, khóa học, phòng, giờ, trạng thái và Huấn luyện viên dạy buổi đó.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn tên Huấn luyện viên.</td><td>Hiển thị hồ sơ Huấn luyện viên công khai gồm ảnh, giới thiệu, kinh nghiệm, chuyên môn, chứng chỉ và điểm đánh giá nếu đủ điều kiện (FR-1.19).</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trên màn hình &quot;Lịch học của tôi&quot;, Học viên mở thẻ &quot;Đơn chờ thanh toán&quot;.</td><td>Hiển thị các đơn đăng ký lớp chưa trả kèm đồng hồ đếm ngược, nút &quot;Thanh toán&quot; (UC35) và &quot;Hủy&quot; (UC28). Use case kết thúc khi Học viên chuyển sang UC tương ứng.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi mở &quot;Lịch học của tôi&quot;, Học viên có đăng ký Chờ chọn do trung tâm hủy lớp. Hiển thị lớp đó kèm hạn chọn còn lại và nút &quot;Chọn phương án&quot; (UC33). Tiếp tục bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Trước buổi học 2 giờ, Học viên nhận nhắc buổi học trong ứng dụng và chạm vào thông báo.</td><td>Bộ lập lịch đã gửi nhắc qua ứng dụng (FR-2.17). Mở thẳng chi tiết buổi. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Học viên chọn một buổi đã bị hủy hoặc có Huấn luyện viên dạy thay.</td><td>Buổi đã hủy hiển thị với nhãn &quot;Đã hủy&quot;. Buổi có Huấn luyện viên dạy thay hiển thị tên Huấn luyện viên dạy thay. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi mở &quot;Lịch học của tôi&quot;, Học viên chưa có lớp nào Đã đăng ký. Hiển thị &quot;Bạn chưa đăng ký lớp nào&quot; và liên kết &quot;Xem lớp đang mở&quot; (UC19). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi Học viên chuyển tuần hoặc tháng, khoảng đã chọn không có buổi nào. Hiển thị &quot;Không có buổi học trong khoảng này&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Học viên mở liên kết tới một buổi của lớp mà mình không đăng ký.</td><td>Báo &quot;Bạn không có quyền xem buổi học này&quot; (lỗi 403). Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Học viên chỉ thấy lịch và dữ liệu của mình (NFR-1).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Lịch chỉ gồm buổi của lớp có đăng ký Đã đăng ký. Đơn chưa trả hiển thị ở thẻ riêng.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Buổi đã hủy vẫn hiển thị với nhãn &quot;Đã hủy&quot;. Buổi có Huấn luyện viên dạy thay hiển thị tên Huấn luyện viên dạy thay.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Nhắc buổi học gửi qua ứng dụng, trước 2 giờ (FR-2.17). Mốc 2 giờ cấu hình được (Phụ lục B).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Ngày hiển thị dạng dd/mm/yyyy, giờ theo giờ Việt Nam (NFR-8).</td></tr>
</table>

<a id="table-2-64"></a>

*Bảng 2-64: Đặc tả use case UC29 Xem lịch học cá nhân*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Chế độ xem |  | Có | Tuần, Tháng hoặc Danh sách | Tuần |
| 2 | Khoảng thời gian | Tuần hoặc tháng đang xem | Có | Mặc định là tuần hoặc tháng hiện tại | 30/11/2026–06/12/2026 |

<a id="table-2-65"></a>

*Bảng 2-65: Dữ liệu đầu vào UC29 Xem lịch học cá nhân*


<a id="sec-2-6-31"></a>

### 2.6.31 UC30 – Quản lý lịch từng buổi và học bù

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC30</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Quản lý lịch từng buổi và học bù</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý đổi lịch, hủy buổi, thêm buổi bổ sung, xếp bù hoặc hủy kèm xếp bù. Hệ thống thông báo các bên liên quan.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Quản lý mở lịch, chọn Thêm buổi trong chi tiết lớp hoặc xử lý ảnh hưởng từ UC25 và UC26.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Quản lý đã đăng nhập.<br>2. Đổi hoặc hủy chỉ áp dụng với buổi đã lên lịch chưa bắt đầu. Thêm mới áp dụng cho lớp Mở đăng ký hoặc Đang diễn ra.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: lưu thay đổi, tính lại ngày lớp, lịch các bên, nhắc lịch và báo cáo. Gửi thông báo trong ứng dụng và email, ghi nhật ký.<br>2. Thất bại: buổi giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.14, FR-2.5, FR-2.7, FR-2.8, BR-14, BR-15, mục <a href="#gio-quy-dinh">2.7.2</a></td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở lịch, chọn một buổi và chọn &quot;Đổi giờ/phòng&quot;.</td><td>Kiểm tra còn ít nhất 12 giờ trước khi buổi bắt đầu. Hiển thị biểu mẫu với ngày, giờ, phòng hiện tại và số học viên đã đăng ký.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập ngày, giờ mới hoặc chọn phòng mới, rồi chọn &quot;Kiểm tra&quot;.</td><td>Kiểm tra trùng phòng, trùng Huấn luyện viên, phòng bị chặn, phòng phù hợp môn và sức chứa đủ sĩ số tối đa của lớp.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Không có vấn đề. Hiển thị so sánh trước và sau, số học viên sẽ được thông báo, cùng nút &quot;Xác nhận&quot;.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Xác nhận&quot;.</td><td>Lưu thay đổi, ghi nhật ký giá trị cũ và mới.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Gửi thông báo đổi buổi cho học viên đã đăng ký và Huấn luyện viên của buổi qua email và ứng dụng. Báo &quot;Đã cập nhật buổi học&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trên buổi đã chọn, Quản lý chọn &quot;Hủy buổi&quot;, nhập lý do và xác nhận.</td><td>Kiểm tra giờ quy định 12 giờ như bước 1. Buổi chuyển Đã hủy, hệ thống không tự thêm buổi bù. Ghi nhật ký kèm lý do, thông báo học viên đã đăng ký và Huấn luyện viên của buổi qua email và ứng dụng. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Buổi còn dưới 12 giờ trước khi bắt đầu, Quản lý bật cờ &quot;Khẩn cấp&quot; và nhập lý do.</td><td>Cho phép đổi giờ, đổi phòng hoặc hủy buổi. Nhật ký ghi cờ khẩn cấp và lý do, thông báo được gửi ngay cho học viên. Quay lại bước 2 của luồng cơ bản, hoặc hủy buổi như nhánh &quot;Hủy buổi&quot;.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi cần bổ sung lịch, Quản lý chọn Thêm buổi, chọn Học bù hoặc Bổ sung, chọn ngày giờ, phòng và Huấn luyện viên trên lịch tuần.</td><td>Kiểm tra điều kiện lịch, buổi gốc khi học bù và quyền dạy thay theo UC31. Lưu buổi mới, cập nhật lịch, nhật ký và thông báo. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Quản lý mở buổi từ danh sách &quot;Buổi cần xử lý&quot; của chặn phòng (UC25) hoặc ngày nghỉ (UC26).</td><td>Kiểm tra phương án trước khi xác nhận chung theo UC25 hoặc UC26. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi cần thay buổi đã lên lịch, Quản lý chọn Hủy và xếp lịch bù, nhập lý do và chọn lịch mới.</td><td>Hủy buổi gốc và tạo một buổi bù cùng giao dịch. Không kết thúc lớp giữa hai bước. Nếu thất bại thì giữ nguyên buổi gốc. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi Quản lý chọn đổi hoặc hủy, buổi bắt đầu sau chưa đầy 12 giờ và chưa bật cờ khẩn cấp. Báo &quot;Buổi bắt đầu sau chưa đầy 12 giờ. Bật Khẩn cấp để tiếp tục&quot;, không cho sửa. Quản lý bật cờ khẩn cấp hoặc use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Quản lý chọn một buổi đã bắt đầu, đã Hoàn thành hoặc Đã hủy.</td><td>Không hiển thị thao tác đổi hoặc hủy. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi hủy buổi, buổi đang chọn là buổi hoạt động (chưa hủy) cuối cùng còn lại của lớp.</td><td>Báo lỗi yêu cầu dùng chức năng &quot;Hủy cả lớp&quot; (UC32) và không hủy buổi này. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi hủy buổi hoặc bật cờ khẩn cấp, Quản lý bỏ trống lý do hoặc nhập lý do dưới 5 ký tự.</td><td>Báo &quot;Vui lòng nhập lý do từ 5 đến 500 ký tự&quot;, không lưu. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi đổi giờ, Quản lý nhập giờ kết thúc không sau giờ bắt đầu, thời lượng ngoài 30–240 phút, hoặc thời điểm mới đã qua.</td><td>Báo lỗi tại trường đó. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Khi kiểm tra thời điểm hoặc phòng mới, hệ thống phát hiện trùng phòng, trùng Huấn luyện viên hoặc phòng bị chặn. Báo lý do cụ thể. Cờ khẩn cấp không vượt được lỗi này. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Khi phòng sai môn hoặc thiếu sức chứa, báo lỗi kể cả khi thay đổi sát giờ. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Khi đổi phòng, Quản lý tự chọn phòng mới. Hệ thống chỉ lọc và kiểm tra, không tự chọn hay gợi ý phòng (FR-2.3).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Đổi giờ, đổi phòng hoặc hủy một buổi phải còn ít nhất 12 giờ trước khi buổi bắt đầu (mục <a href="#gio-quy-dinh">2.7.2</a>).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Quản lý vượt giới hạn trên khi bật cờ khẩn cấp và nhập lý do. Ghi nhật ký và thông báo ngay cho học viên.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Phòng hoạt động, đúng bộ môn và đủ sức chứa theo sĩ số tối đa (BR-14, BR-15). Kiểm tra BR-2 với cả chỗ giữ còn hạn. Quy tắc áp dụng khi thêm, dời, xếp bù và lưu theo đợt.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Không cho trùng phòng, trùng Huấn luyện viên, không đặt vào phòng đang bị chặn, kể cả khi bật cờ khẩn cấp (FR-2.5). Đổi giờ buổi học cũng kiểm tra giờ mở cửa trung tâm (FR-2.9), ngày nghỉ lễ (FR-2.8). Đổi giờ hoặc hủy buổi tự cập nhật lại ngày bắt đầu/kết thúc lớp theo các buổi chưa hủy còn lại.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Hủy độc lập không tự bù, không hoàn (BR-5). Không hủy đơn lẻ nếu không còn buổi nào khác chưa hủy (UC32). Nếu các buổi khác đều đã hoàn thành, cảnh báo lớp sẽ kết thúc, cho chọn hủy và kết thúc hoặc hủy kèm xếp bù.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Có thể vượt số buổi chuẩn hoặc chèn giữa lịch mà không đánh lại số cũ. Xếp theo thời gian, giữ nguyên giá và đăng ký. Buổi bổ sung và học bù dùng chung quy tắc điểm danh, chuyên cần, dạy thay, kế hoạch, AI và ghi kết quả.</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Một buổi đã hủy cùng lớp có tối đa một buổi bù chưa hủy. Nếu hủy buổi bù, có thể xếp lại. Dời buổi xuống cuối khóa giữ nguyên buổi và không tạo bản ghi bù.</td></tr>
<tr><td style="text-align:center">R9</td><td colspan="3">Thêm buổi xét hạn báo trước theo giờ mới. Đổi và hủy xét theo giờ gốc. Dùng cấu hình mặc định 12 giờ. Chỉ được vượt hạn báo trước khi nhập lý do và đánh dấu sát giờ.</td></tr>
<tr><td style="text-align:center">R10</td><td colspan="3">Thông báo đổi hoặc hủy buổi gửi học viên đã đăng ký và Huấn luyện viên liên quan qua email và ứng dụng.</td></tr>
<tr><td style="text-align:center">R11</td><td colspan="3">Hủy buổi, đổi giờ, đổi phòng được ghi nhật ký kèm cờ khẩn cấp và lý do.</td></tr>
</table>

<a id="table-2-66"></a>

*Bảng 2-66: Đặc tả use case UC30 Quản lý lịch từng buổi và học bù*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Ngày mới |  | Có nếu đổi giờ | dd/mm/yyyy, không ở quá khứ | 10/12/2026 |
| 2 | Giờ bắt đầu và giờ kết thúc mới |  | Có nếu đổi giờ | Kết thúc sau bắt đầu, thời lượng 30–240 phút | 19:00–20:00 |
| 3 | Phòng mới |  | Có nếu đổi phòng | Phòng Hoạt động | Hồ bơi 2 |
| 4 | Cờ khẩn cấp | Chỉ vượt mốc báo trước | Không | Bật hoặc tắt | Tắt |
| 5 | Lý do |  | Có nếu hủy buổi hoặc bật cờ khẩn cấp | 5–500 ký tự | Huấn luyện viên ốm đột xuất |
| 6 | Loại buổi |  | Có khi thêm | Học bù hoặc bổ sung | Bổ sung |
| 7 | Buổi gốc |  | Có khi học bù | Cùng lớp và đã hủy hoặc hủy cùng giao dịch | Buổi 4 |
| 8 | Huấn luyện viên |  | Có khi thêm | HLV chính hoặc dạy thay hợp lệ theo UC31 | Nguyễn Văn An |

<a id="table-2-67"></a>

*Bảng 2-67: Dữ liệu đầu vào UC30 Quản lý lịch từng buổi và học bù*


<a id="sec-2-6-32"></a>

### 2.6.32 UC31 – Đổi Huấn luyện viên và gán dạy thay

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC31</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Đổi Huấn luyện viên và gán dạy thay</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý đổi Huấn luyện viên phụ trách cho mọi buổi chưa diễn ra của lớp, hoặc gán Huấn luyện viên dạy thay cho riêng một buổi. Thao tác không bị giới hạn giờ quy định.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Huấn luyện viên nghỉ việc, nghỉ dài ngày, bận đột xuất một buổi, hoặc Quản lý cần khóa tài khoản một Huấn luyện viên còn buổi chưa diễn ra (FR-1.7).</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Quản lý đã đăng nhập.<br>2. Lớp ở trạng thái Mở đăng ký hoặc Đang diễn ra.<br>3. Có ít nhất một Huấn luyện viên Hoạt động khác Huấn luyện viên hiện tại.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: Huấn luyện viên của các buổi được cập nhật. Học viên, Huấn luyện viên cũ và Huấn luyện viên mới được thông báo. Thao tác được ghi nhật ký.<br>2. Thất bại: Huấn luyện viên của lớp và các buổi giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.20, FR-2.21, FR-2.5, FR-1.7, FR-4.8, FR-4.12</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở một lớp Mở đăng ký hoặc Đang diễn ra và chọn &quot;Đổi Huấn luyện viên&quot;.</td><td>Hiển thị Huấn luyện viên phụ trách hiện tại, số buổi chưa diễn ra và danh sách Huấn luyện viên Hoạt động.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn Huấn luyện viên mới và chọn &quot;Kiểm tra&quot;.</td><td>Kiểm tra Huấn luyện viên mới không trùng lịch với bất kỳ buổi chưa diễn ra nào của lớp (FR-2.5).</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Không trùng lịch. Hiển thị tóm tắt gồm Huấn luyện viên cũ, Huấn luyện viên mới, số buổi được chuyển, cùng nút &quot;Xác nhận&quot;.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Xác nhận&quot;.</td><td>Gán Huấn luyện viên mới làm Huấn luyện viên phụ trách của lớp và của mọi buổi chưa diễn ra. Buổi đã diễn ra giữ Huấn luyện viên cũ. Ghi nhật ký.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Gửi thông báo đổi Huấn luyện viên cho học viên đã đăng ký, Huấn luyện viên cũ và Huấn luyện viên mới qua email và ứng dụng. Báo &quot;Đã đổi Huấn luyện viên&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trên lớp đang mở, Quản lý chọn một buổi chưa diễn ra, chọn &quot;Gán dạy thay&quot;, chọn một Huấn luyện viên Hoạt động khác Huấn luyện viên phụ trách rồi chọn &quot;Xác nhận&quot;.</td><td>Kiểm tra Huấn luyện viên dạy thay đã được gán môn của lớp tại UC12 và không trùng lịch ở buổi đó. Lưu Huấn luyện viên dạy thay cho buổi, ghi nhật ký. Thông báo học viên đã đăng ký, Huấn luyện viên phụ trách và Huấn luyện viên dạy thay qua email và ứng dụng. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Trên một buổi đã gán dạy thay, Quản lý chọn &quot;Đổi Huấn luyện viên dạy thay&quot; hoặc &quot;Trả về Huấn luyện viên phụ trách&quot;.</td><td>Kiểm tra trùng lịch của Huấn luyện viên được gán, lưu, ghi nhật ký và thông báo học viên cùng các Huấn luyện viên liên quan qua email và ứng dụng. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi đổi Huấn luyện viên cả lớp, lớp có buổi chưa diễn ra đã gán dạy thay. Các buổi đó giữ Huấn luyện viên dạy thay, các buổi còn lại chuyển cho Huấn luyện viên mới. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi gán hoặc đổi Huấn luyện viên dạy thay, Huấn luyện viên được chọn chưa được gán bộ môn hoặc trùng lịch ở buổi đó. Báo nguyên nhân, không lưu. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Quản lý mở một lớp Nháp, Kết thúc hoặc Đã hủy.</td><td>Không hiển thị nút &quot;Đổi Huấn luyện viên&quot;. Lớp Nháp đổi Huấn luyện viên bằng cách sửa lớp (UC24). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Quản lý chọn &quot;Gán dạy thay&quot; cho buổi đã bắt đầu, đã Hoàn thành hoặc Đã hủy.</td><td>Báo &quot;Chỉ gán dạy thay cho buổi chưa diễn ra&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi kiểm tra Huấn luyện viên mới, Huấn luyện viên đó trùng lịch ở một số buổi chưa diễn ra của lớp. Liệt kê các buổi trùng kèm lớp đang chiếm giờ đó. Không lưu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi Quản lý xác nhận, Huấn luyện viên vừa chọn bị khóa hoặc vừa có lịch trùng do thao tác khác. Báo lỗi, không lưu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Đổi Huấn luyện viên của cả lớp áp cho mọi buổi chưa diễn ra (FR-2.20).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Dạy thay chỉ áp cho một buổi. Huấn luyện viên dạy thay điểm danh và ghi kết quả cho buổi đó (FR-2.21).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Không cho trùng lịch Huấn luyện viên theo từng buổi (FR-2.5).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Đổi Huấn luyện viên và gán dạy thay không bị giới hạn giờ quy định, vì học viên không mất buổi.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Huấn luyện viên dạy thay chỉ xem ghi chú chấn thương của học viên trong ngày dạy (FR-4.8, NFR-21).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Huấn luyện viên được chấm khi đánh giá lớp là Huấn luyện viên phụ trách lúc lớp kết thúc (FR-4.12).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Thông báo đổi Huấn luyện viên, dạy thay gửi học viên và các Huấn luyện viên liên quan qua email và ứng dụng. Thao tác được ghi nhật ký.</td></tr>
</table>

<a id="table-2-68"></a>

*Bảng 2-68: Đặc tả use case UC31 Đổi Huấn luyện viên và gán dạy thay*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Huấn luyện viên mới | Huấn luyện viên phụ trách mới của lớp | Có nếu đổi Huấn luyện viên cả lớp | Tài khoản Huấn luyện viên Hoạt động, khác Huấn luyện viên hiện tại | Huấn luyện viên Hà |
| 2 | Buổi | Buổi cần dạy thay | Có nếu gán dạy thay | Buổi Đã lên lịch và chưa bắt đầu | Buổi 5, 12/12/2026 18:00 |
| 3 | Huấn luyện viên dạy thay |  | Có nếu gán dạy thay | Tài khoản Huấn luyện viên Hoạt động, khác Huấn luyện viên phụ trách | Huấn luyện viên Tuấn |
| 4 | Lý do | Lý do đổi Huấn luyện viên hoặc gán dạy thay | Có | 1–1.000 ký tự | Huấn luyện viên phụ trách bận công tác |

<a id="table-2-69"></a>

*Bảng 2-69: Dữ liệu đầu vào UC31 Đổi Huấn luyện viên và gán dạy thay*


<a id="sec-2-6-33"></a>

### 2.6.33 UC32 – Hủy cả lớp

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC32</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Hủy cả lớp</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý (chính); Bộ lập lịch (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý hủy một lớp chưa khai giảng, ví dụ khi không đủ sĩ số tối thiểu. Hệ thống hủy mọi buổi, đơn chưa trả và mời học viên đã trả chọn phương án.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Quản lý chọn &quot;Hủy lớp&quot; trên một lớp Mở đăng ký, hoặc từ cảnh báo thiếu sĩ số tối thiểu (FR-2.22).</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Quản lý đã đăng nhập.<br>2. Lớp ở trạng thái Mở đăng ký và buổi đầu chưa bắt đầu.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: lớp và mọi buổi chuyển Đã hủy. Đơn chưa trả bị hủy. Mỗi đăng ký đã trả chuyển Chờ chọn (UC33). Thao tác được ghi nhật ký.<br>2. Thất bại: lớp, buổi và đăng ký giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.15, FR-2.22, FR-2.16, FR-3.6, BR-6, BR-7, mục <a href="#gio-quy-dinh">2.7.2</a></td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở một lớp Mở đăng ký và chọn &quot;Hủy lớp&quot;.</td><td>Kiểm tra lớp chưa khai giảng và còn ít nhất thời hạn báo trước theo cấu hình (mặc định 48 giờ trước buổi đầu).</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Hiển thị số học viên đã thanh toán, số đơn đang chờ thanh toán. Kèm cảnh báo thao tác không hoàn tác được và ô Lý do.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập lý do và chọn &quot;Xác nhận hủy lớp&quot;.</td><td>Kiểm tra lý do hợp lệ.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Trong một giao dịch, chuyển lớp và mọi buổi sang Đã hủy. Hủy các đơn chưa trả cùng QR, đăng ký Chờ thanh toán chuyển Đã hủy.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Với lớp có thu phí, chuyển mỗi đăng ký Đã đăng ký sang Chờ chọn, hạn chọn theo cấu hình (<code>class.cancel_choice_deadline_days</code>, mặc định 7 ngày, UC33); với lớp miễn phí (0đ), chuyển thẳng sang Đã hủy và không tạo yêu cầu chọn phương án hay hoàn tiền.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Thông báo hủy lớp cho học viên và Huấn luyện viên liên quan (Huấn luyện viên phụ trách, Huấn luyện viên dạy thay nếu có) qua email và ứng dụng. Ghi nhật ký kèm lý do.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Quản lý mở cảnh báo &quot;Lớp chưa đủ sĩ số tối thiểu&quot; trong ứng dụng và chọn &quot;Hủy lớp&quot;.</td><td>Mở lớp đó. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Lớp còn dưới 48 giờ trước buổi đầu, Quản lý bật cờ &quot;Khẩn cấp&quot; và nhập lý do.</td><td>Cho phép hủy. Nhật ký ghi cờ khẩn cấp và lý do, thông báo được gửi ngay cho học viên. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi hủy lớp, lớp chưa có học viên nào đã thanh toán. Không tạo yêu cầu chọn phương án. Quay lại bước 6 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Quản lý mở cảnh báo thiếu sĩ số và chọn &quot;Vẫn mở lớp&quot;.</td><td>Đóng cảnh báo, lớp giữ nguyên. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi Quản lý chọn hủy lớp, lớp còn dưới 48 giờ trước buổi đầu và chưa bật cờ khẩn cấp. Báo &quot;Chỉ hủy lớp khi còn ít nhất 48 giờ trước buổi đầu&quot;, không cho hủy. Quản lý bật cờ khẩn cấp hoặc use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi Quản lý chọn hủy lớp, lớp đã khai giảng. Báo &quot;Lớp đã khai giảng, không thể hủy cả lớp&quot; và gợi ý hủy từng buổi (UC30). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Quản lý mở một lớp Nháp.</td><td>Không hiển thị &quot;Hủy lớp&quot;, gợi ý xóa lớp Nháp (UC24). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi xác nhận hủy lớp, Quản lý bỏ trống lý do hoặc nhập dưới 5 ký tự.</td><td>Báo &quot;Vui lòng nhập lý do từ 5 đến 500 ký tự&quot;. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Ở hộp xác nhận hủy lớp, Quản lý chọn &quot;Quay lại&quot;.</td><td>Không thay đổi gì. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Khi hủy lớp, webhook thanh toán hoặc thao tác thu tiền mặt của một đơn được ghi nhận trước khi giao dịch hủy khóa đơn đó. Đăng ký đó được tính là đã trả và chuyển Chờ chọn ở bước 5. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2"></td><td>Sau khi lớp bị hủy, tiền chuyển khoản của một đơn đã bị hủy theo lớp mới về (FR-3.6). Đơn chuyển từ Đã hủy sang Chờ đối soát. Đăng ký giữ Đã hủy, không chuyển Chờ chọn. Thông báo Quản lý và Lễ tân qua ứng dụng, xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Chỉ hủy cả lớp khi lớp chưa khai giảng và còn ít nhất thời hạn báo trước theo cấu hình (mặc định 48 giờ trước buổi đầu, mục <a href="#gio-quy-dinh">2.7.2</a>).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Quản lý vượt giới hạn thời hạn báo trước khi bật cờ khẩn cấp và nhập lý do (vẫn chỉ áp dụng khi lớp chưa khai giảng). Ghi nhật ký và thông báo ngay cho học viên.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Lớp đã khai giảng không hủy cả lớp, chỉ hủy hoặc đổi từng buổi (UC30).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Mỗi học viên đã trả chọn hoàn tiền hoặc chuyển lớp khác. Quá thời hạn chọn cấu hình (<code>class.cancel_choice_deadline_days</code>, mặc định 7 ngày) chưa chọn thì Quản lý quyết định (BR-6). Lớp miễn phí 0đ chuyển thẳng Đã hủy và không tạo yêu cầu hoàn tiền.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Cảnh báo thiếu sĩ số chỉ để Quản lý quyết định, hệ thống không tự hủy lớp (FR-2.22).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Hủy lớp là thao tác không hoàn tác được, phải có bước xác nhận (NFR-11). Lý do bắt buộc, 5–500 ký tự.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Thông báo hủy lớp gửi học viên và Huấn luyện viên qua email và ứng dụng.</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Hủy lớp được ghi nhật ký kèm cờ khẩn cấp và lý do.</td></tr>
<tr><td style="text-align:center">R9</td><td colspan="3">Tiền về cho đơn đã bị hủy theo lớp thì đơn chuyển Chờ đối soát, đăng ký giữ Đã hủy (FR-3.6, UC37).</td></tr>
</table>

<a id="table-2-70"></a>

*Bảng 2-70: Đặc tả use case UC32 Hủy cả lớp*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Lý do | Lý do hủy lớp | Có | 5–500 ký tự | Không đủ sĩ số tối thiểu |
| 2 | Cờ khẩn cấp | Vượt giới hạn 48 giờ | Không | Bật hoặc tắt | Tắt |

<a id="table-2-71"></a>

*Bảng 2-71: Dữ liệu đầu vào UC32 Hủy cả lớp*


<a id="sec-2-6-34"></a>

### 2.6.34 UC33 – Chọn phương án khi lớp bị hủy

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC33</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Chọn phương án khi lớp bị hủy</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên (chính); Lễ tân hoặc Quản lý (làm hộ); Bộ lập lịch (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Học viên đã trả tiền của lớp bị trung tâm hủy chọn hoàn tiền, hoặc chuyển sang một lớp khác đang Mở đăng ký. Lớp đích giá cao hơn thì trả thêm phần chênh lệch.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên nhận thông báo hủy lớp và chọn &quot;Chọn phương án&quot;, Lễ tân hoặc Quản lý mở đăng ký Chờ chọn trên hồ sơ thành viên, hoặc Quản lý mở đăng ký Chờ xử lý (quá thời hạn chọn cấu hình <code>class.cancel_choice_deadline_days</code>, mặc định 7 ngày).</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Người dùng đã đăng nhập.<br>2. Đăng ký ở trạng thái Chờ chọn (UC32), hoặc Chờ xử lý nếu người thực hiện là Quản lý.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: đăng ký chuyển Chờ hoàn tiền để ghi nhận ở UC37, hoặc chuyển Đã chuyển lớp kèm một đăng ký Đã đăng ký ở lớp đích.<br>2. Thất bại: đăng ký giữ trạng thái Chờ chọn (hoặc Chờ xử lý). Chỗ giữ ở lớp đích (nếu có) được nhả.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.15, FR-3.6, FR-3.10, BR-2, BR-6, BR-9, BR-11</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở thông báo hủy lớp hoặc &quot;Lịch học của tôi&quot;, chọn đăng ký Chờ chọn và chọn &quot;Chọn phương án&quot;.</td><td>Hiển thị lớp bị hủy, số tiền đã trả, hạn chọn còn lại và hai nút &quot;Hoàn tiền&quot;, &quot;Chuyển lớp&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Chuyển lớp&quot;.</td><td>Liệt kê các lớp Mở đăng ký còn chỗ, ưu tiên lớp cùng khóa. Mỗi lớp hiện giá và phần chênh lệch so với giá trị đã công nhận của đăng ký (bằng khoản thực nhận ở lần chuyển đầu; nếu đã chuyển lớp trước đó thì áp trần theo giá lớp hiện tại theo BR-6).</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn một lớp đích.</td><td>Kiểm tra lớp đích còn chỗ, không trùng giờ (BR-2), không trùng môn (BR-9) với các lớp khác của Học viên, không tính lớp bị hủy.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Hiển thị tóm tắt gồm lớp đích, lịch, giá, giá trị đã công nhận và lưu ý &quot;Không hoàn phần chênh nếu lớp mới rẻ hơn&quot;. Kèm nút &quot;Xác nhận chuyển&quot;.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Chọn &quot;Xác nhận chuyển&quot;.</td><td>Lớp đích giá bằng hoặc thấp hơn giá trị đã công nhận. Trong một giao dịch, giữ chỗ, tạo đăng ký Đã đăng ký ở lớp đích. Đăng ký cũ chuyển Đã chuyển lớp.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Báo &quot;Đã chuyển sang lớp …&quot;. Các buổi của lớp đích xuất hiện trong lịch học (UC29). Nếu Lễ tân làm hộ thì ghi nhật ký.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Lễ tân hoặc Quản lý mở đăng ký Chờ chọn trên hồ sơ thành viên và chọn &quot;Chọn phương án&quot; thay khách.</td><td>Thực hiện như luồng cơ bản hoặc nhánh &quot;Hoàn tiền&quot;. Thao tác của Lễ tân được ghi nhật ký. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi đăng ký Chờ chọn quá thời hạn cấu hình (<code>class.cancel_choice_deadline_days</code>, mặc định 7 ngày) mà Học viên chưa chọn, Bộ lập lịch chuyển đăng ký sang Chờ xử lý (BR-6). Học viên không còn tự chọn được (để Quản lý xử lý ở nhánh kế tiếp). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi đăng ký đã Chờ xử lý, Quản lý liên hệ khách ngoài hệ thống, mở đăng ký đó trên hồ sơ thành viên và chọn &quot;Chọn phương án&quot;.</td><td>Hiển thị như bước 1 kèm nhãn &quot;Chờ xử lý&quot;. Quản lý chọn &quot;Hoàn tiền&quot; thì đăng ký chuyển từ Chờ xử lý sang Chờ hoàn tiền, ghi nhận hoàn tiền ở UC37. Quản lý chọn &quot;Chuyển lớp&quot; thì làm như bước 2 đến bước 6 (lớp đắt hơn thì có đơn chênh lệch như nhánh trả chênh lệch), khi hoàn tất đăng ký chuyển từ Chờ xử lý sang Đã chuyển lớp. Ghi nhật ký. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Trên màn hình chọn phương án, người dùng chọn &quot;Hoàn tiền&quot; và xác nhận.</td><td>Chuyển đăng ký sang Chờ hoàn tiền. Báo &quot;Trung tâm sẽ liên hệ để hoàn tiền&quot;. Lễ tân hoặc Quản lý chuyển khoản ngoài hệ thống và ghi nhận ở UC37. Nếu Lễ tân làm hộ thì ghi nhật ký. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Người dùng xác nhận chuyển sang một lớp đích có giá cao hơn giá trị đã công nhận.</td><td>Trong một giao dịch, giữ chỗ ở lớp đích, tạo đăng ký Chờ thanh toán và đơn cho phần chênh lệch, hạn theo cấu hình (<code>payment.order_expiry_minutes</code>, mặc định 15 phút). Đăng ký cũ vẫn Chờ chọn (hoặc Chờ xử lý), không tạo song song hai đơn đang chờ. Chuyển sang UC35 để trả bằng QR; sau khi thanh toán thành công thì quay lại bước 6 của luồng cơ bản (nếu không thanh toán thì use case kết thúc khi đơn hết hạn).</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi chuyển sang lớp đắt hơn tại quầy, Lễ tân làm hộ và khách muốn trả phần chênh lệch bằng tiền mặt.</td><td>Chuyển sang UC36 thay cho UC35; khi thu tiền mặt thành công thì quay lại bước 6 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Khi chuyển sang lớp đắt hơn, đơn chênh lệch được thanh toán. Đăng ký mới chuyển Đã đăng ký, đăng ký cũ chuyển Đã chuyển lớp, phát hành biên nhận, thông báo thanh toán thành công qua email và ứng dụng. Quay lại bước 6 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Lễ tân mở một đăng ký Chờ xử lý để chọn phương án thay khách.</td><td>Không hiển thị nút chọn phương án, báo &quot;Đăng ký quá hạn chọn do Quản lý xử lý&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Học viên mở một đăng ký đã quá hạn chọn hoặc đã chọn phương án.</td><td>Báo &quot;Đăng ký này không còn chờ chọn&quot; kèm trạng thái hiện tại. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi người dùng chọn &quot;Chuyển lớp&quot;, không có lớp Mở đăng ký nào còn chỗ và phù hợp. Báo &quot;Hiện chưa có lớp phù hợp&quot;, gợi ý chọn &quot;Hoàn tiền&quot; hoặc quay lại sau trong hạn chọn. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi kiểm tra lớp đích, lớp đó trùng giờ (BR-2) hoặc trùng môn (BR-9) với lớp khác của Học viên. Báo lý do. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi kiểm tra lớp đích hoặc khi giữ chỗ lúc xác nhận chuyển, lớp đích vừa hết chỗ. Báo &quot;Lớp đã đầy, vui lòng chọn lớp khác&quot;, không giữ chỗ. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Khi chuyển sang lớp đắt hơn, đơn chênh lệch hết thời hạn cấu hình (<code>payment.order_expiry_minutes</code>, mặc định 15 phút) mà chưa trả. Đơn và đăng ký mới chuyển Hết hạn, nhả chỗ ở lớp đích. Đăng ký cũ vẫn Chờ chọn (hoặc Chờ xử lý). Quay lại bước 1 của luồng cơ bản nếu còn hạn chọn.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Sau khi đơn chênh lệch đã chuyển Hết hạn, tiền chuyển khoản mới về. Xử lý như tiền về trễ ở UC35 (FR-3.6). Chỉ tự hoàn tất chuyển lớp nếu số tiền khớp, lớp đích thỏa toàn bộ điều kiện FR-3.6(a) và đăng ký cũ còn Chờ chọn hoặc Chờ xử lý (nếu khách đã tạo đơn chênh lệch khác đang chờ thì tự hủy đơn chờ đó và nhả ghế tương ứng). Ngược lại đơn chuyển Chờ đối soát (UC37), đăng ký mới giữ Hết hạn, không giữ chỗ. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2">Ở màn hình tóm tắt chuyển lớp, người dùng chọn &quot;Quay lại&quot; thay vì &quot;Xác nhận chuyển&quot;.</td><td>Không giữ chỗ, không thay đổi gì. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Mỗi học viên đã trả của lớp bị hủy chọn hoàn tiền hoặc chuyển lớp khác (BR-6).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Lớp đích phải đang Mở đăng ký, còn chỗ và qua kiểm tra trùng giờ (BR-2), trùng môn (BR-9).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Lớp đích giá bằng hoặc thấp hơn giá trị đã công nhận thì chuyển miễn phí, không hoàn chênh. Giá cao hơn thì trả thêm chênh lệch qua đơn riêng. Với đăng ký đã chuyển lớp trước đó, giá trị công nhận cho lần chuyển tiếp theo cũng áp trần theo giá lớp hiện tại (BR-6, BR-11).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Đơn chênh lệch theo quy tắc đơn thường, hạn theo cấu hình (<code>payment.order_expiry_minutes</code>, mặc định 15 phút), không làm mới (BR-4).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Hoàn tiền là chuyển khoản ngoài hệ thống. Hệ thống chỉ ghi nhận Đã hoàn kèm mã tham chiếu ở UC37 (FR-3.10).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Quá thời hạn chọn cấu hình (<code>class.cancel_choice_deadline_days</code>, mặc định 7 ngày) chưa chọn thì đăng ký chuyển Chờ xử lý (BR-6). Chỉ Quản lý xử lý đăng ký Chờ xử lý, bằng một trong hai cách: hoàn tiền (Chờ xử lý → Chờ hoàn tiền, ghi nhận ở UC37) hoặc chuyển lớp (Chờ xử lý → Đã chuyển lớp).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Lễ tân làm hộ phương án chuyển lớp cần quyền <code>enrollment.create</code>, phương án hoàn tiền cần quyền <code>enrollment.cancel</code>. Thiếu quyền thì nút bị ẩn và API trả lỗi 403. Thao tác của Lễ tân được ghi nhật ký.</td></tr>
</table>

<a id="table-2-72"></a>

*Bảng 2-72: Đặc tả use case UC33 Chọn phương án khi lớp bị hủy*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Phương án |  | Có | Hoàn tiền hoặc Chuyển lớp | Chuyển lớp |
| 2 | Lớp đích | Lớp muốn chuyển sang | Có nếu chọn Chuyển lớp | Lớp Mở đăng ký, còn chỗ, qua BR-2 và BR-9 | Bơi cơ bản – T01/2027 |
| 3 | Phương thức thanh toán chênh lệch |  | Có nếu lớp đích đắt hơn và Lễ tân làm hộ | QR hoặc Tiền mặt | QR |

<a id="table-2-73"></a>

*Bảng 2-73: Dữ liệu đầu vào UC33 Chọn phương án khi lớp bị hủy*


<a id="sec-2-6-35"></a>

### 2.6.35 UC34 – Xem lịch dạy

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC34</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Xem lịch dạy</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Huấn luyện viên</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Huấn luyện viên xem các buổi mình dạy theo tuần hoặc tháng, gồm cả buổi dạy thay, và danh sách học viên có đăng ký ở trạng thái Đã đăng ký (kể cả lớp miễn phí 0đ) của từng lớp. Huấn luyện viên luôn chỉ xem lịch dạy của chính mình để bảo vệ thông tin lớp và học viên khác.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Huấn luyện viên mở &quot;Lịch dạy&quot;, hoặc chạm vào thông báo đổi buổi, đổi Huấn luyện viên, dạy thay.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Huấn luyện viên đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: Huấn luyện viên thấy lịch dạy và danh sách học viên được phép xem. Không có dữ liệu nào thay đổi.<br>2. Thất bại: không có dữ liệu nào thay đổi.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.23, FR-2.21, FR-4.8, NFR-1</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Lịch dạy&quot;.</td><td>Hiển thị lịch tuần hiện tại gồm các buổi Huấn luyện viên phụ trách và buổi được gán dạy thay. Mỗi buổi có ngày, giờ, lớp, phòng, số học viên, trạng thái.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn chế độ &quot;Tuần&quot; hoặc &quot;Tháng&quot;, hoặc chuyển sang tuần, tháng khác.</td><td>Hiển thị các buổi trong khoảng đã chọn. Buổi dạy thay có nhãn &quot;Dạy thay&quot;, buổi đã hủy có nhãn &quot;Đã hủy&quot;.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn một buổi.</td><td>Hiển thị chi tiết buổi gồm lớp, khóa học, phòng, thiết bị của phòng và các nút &quot;Điểm danh&quot; (UC42), &quot;Ghi kết quả&quot; (UC43) khi đang trong hạn.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Danh sách học viên&quot;.</td><td>Hiển thị học viên có đăng ký Đã đăng ký của lớp, gồm họ tên, mã thành viên, giới tính, tuổi và mục tiêu tập luyện. Ghi chú chấn thương hiển thị khi Huấn luyện viên có quyền <code>injury.view</code>.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Huấn luyện viên chạm vào thông báo đổi buổi, đổi Huấn luyện viên hoặc dạy thay.</td><td>Mở thẳng chi tiết buổi liên quan. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Huấn luyện viên mở danh sách học viên từ một buổi mình được gán dạy thay.</td><td>Hiển thị học viên Đã đăng ký của lớp có buổi đó. Ghi chú chấn thương chỉ hiển thị trong ngày dạy, nếu Huấn luyện viên có quyền <code>injury.view</code>. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi Huấn luyện viên xem lịch theo tuần hoặc tháng, khoảng đang xem không có buổi dạy nào. Hiển thị &quot;Bạn chưa có buổi dạy nào trong khoảng này&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Huấn luyện viên mở liên kết tới buổi hoặc lớp không do mình phụ trách hay dạy thay.</td><td>Báo &quot;Bạn không có quyền xem lớp này&quot; (lỗi 403). Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Huấn luyện viên luôn xem được lịch dạy của mình, gồm buổi dạy thay, và danh sách học viên lớp mình (FR-2.23).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Danh sách chỉ gồm học viên có đăng ký ở trạng thái Đã đăng ký (kể cả lớp miễn phí 0đ). Đăng ký Chờ thanh toán không hiển thị.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Huấn luyện viên dạy thay chỉ thao tác trên buổi được gán (FR-2.21).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Huấn luyện viên chỉ xem được các buổi mình phụ trách hoặc dạy thay (không xem lịch hay danh sách học viên của lớp do Huấn luyện viên khác dạy). Quyền <code>schedule.view_all</code> chỉ áp dụng cho Lễ tân/Quản lý.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Ghi chú chấn thương chỉ hiện với quyền <code>injury.view</code>, cho Huấn luyện viên phụ trách, và cho Huấn luyện viên dạy thay trong ngày dạy (FR-4.8, NFR-21).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Mọi kiểm tra phạm vi được thực hiện ở máy chủ (NFR-16).</td></tr>
</table>

<a id="table-2-74"></a>

*Bảng 2-74: Đặc tả use case UC34 Xem lịch dạy*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Chế độ xem |  | Có | Tuần hoặc Tháng | Tuần |
| 2 | Khoảng thời gian | Tuần hoặc tháng đang xem | Có | Mặc định là tuần hoặc tháng hiện tại | 30/11/2026–06/12/2026 |

<a id="table-2-75"></a>

*Bảng 2-75: Dữ liệu đầu vào UC34 Xem lịch dạy*


<a id="sec-2-6-36"></a>

### 2.6.36 UC35 – Thanh toán bằng QR

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC35</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Thanh toán bằng QR</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên, Lễ tân (quyền <code>payment.qr</code>) (chính); Dịch vụ thanh toán VietQR, Bộ lập lịch (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Khách trả đơn bằng cách quét mã VietQR. Hệ thống tự cập nhật đơn khi nhận webhook hoặc khi đối soát, không cần Lễ tân xác nhận.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Hệ thống vừa tạo đơn ở UC15, UC27, UC33 hoặc UC37 (chênh lệch khi chuyển lớp), và khách chọn trả bằng QR trên ứng dụng hoặc tại quầy.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Đơn ở trạng thái Chờ thanh toán và còn hạn.<br>2. Người thao tác đã đăng nhập. Lễ tân có quyền <code>payment.qr</code>.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: đơn Đã thanh toán, gói hoặc đăng ký lớp được kích hoạt, biên nhận được phát hành, Học viên nhận thông báo qua email và ứng dụng.<br>2. Thất bại: đơn chuyển Hết hạn, QR bị hủy ở phía dịch vụ thanh toán, chỗ trong lớp được nhả. Hoặc đơn chuyển Chờ đối soát (số tiền không khớp, tiền về trễ khi lớp hết chỗ, tiền về khi đơn đã bị hủy) để xử lý ở UC37, đăng ký kèm theo vẫn hết hạn và nhả chỗ như bình thường.<br>3. Trả trùng: đơn đã thanh toán giữ nguyên, giao dịch nhận thêm được đánh dấu Trả trùng để xử lý ở UC37.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-3.1, FR-3.2, FR-3.3, FR-3.4, FR-3.5, FR-3.6, FR-3.7, BR-3, BR-4, BR-11, NFR-2, NFR-12, NFR-15, NFR-20</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Chọn &quot;Thanh toán bằng QR&quot; trên đơn vừa tạo.</td><td>Kiểm tra đơn còn Chờ thanh toán và còn hạn. Nếu đơn đã có QR thì trả lại QR cũ; nếu chưa có thì gọi Dịch vụ thanh toán tạo QR với số tiền, ID đơn và hạn bằng hạn của đơn.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Hiển thị mã QR, số tiền, nội dung chuyển khoản (mã đơn), tên tài khoản nhận và đồng hồ đếm ngược tới hạn đơn. Không có nút làm mới.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khách quét QR bằng ứng dụng ngân hàng và chuyển khoản đúng số tiền.</td><td>Màn hình giữ trạng thái &quot;Đang chờ thanh toán&quot; và tự cập nhật khi có kết quả, không cần tải lại trang.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Dịch vụ thanh toán gọi webhook báo giao dịch thành công, kèm mã giao dịch, mã đơn, số tiền, thời điểm và chữ ký.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Kiểm tra chữ ký webhook hợp lệ. Kiểm tra mã giao dịch chưa được ghi nhận. Kiểm tra số tiền khớp đơn và đơn đang Chờ thanh toán.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Lưu giao dịch và chuyển đơn sang Đã thanh toán trong cùng một giao dịch dữ liệu. Kích hoạt gói hoặc chuyển đăng ký lớp sang Đã đăng ký. Phát hành biên nhận (UC38) và trả kết quả thành công cho Dịch vụ thanh toán.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Màn hình tự chuyển sang &quot;Thanh toán thành công&quot; kèm số biên nhận. Gửi thông báo thanh toán thành công và biên nhận cho Học viên qua email và ứng dụng.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Tại quầy, Lễ tân chọn &quot;Tạo QR&quot; trên đơn của khách.</td><td>Xử lý như bước 1 và hiển thị QR trên màn hình quầy để khách quét. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi QR còn hạn, khách đổi ý và trả tiền mặt tại quầy.</td><td>Chuyển sang UC36. Khi Lễ tân ghi nhận tiền mặt, hệ thống hủy QR của đơn ở phía dịch vụ thanh toán. Nếu khách đã chuyển khoản trước đó và tiền QR vẫn về, giao dịch được xử lý như trả trùng (FR-3.6). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi khách đã chuyển khoản nhưng webhook bị lỡ, Bộ lập lịch chạy đối soát mỗi 5 phút, hỏi lại Dịch vụ thanh toán cho đơn quá hạn chưa nhận webhook. Dịch vụ báo đã trả thì kiểm tra như bước 5 (trừ chữ ký). Đơn còn Chờ thanh toán và số tiền khớp thì quay lại bước 6 của luồng cơ bản. Đơn đã Hết hạn hoặc Đã hủy thì xử lý như tiền về trễ. Đơn đã Đã thanh toán bằng giao dịch khác thì xử lý như trả trùng. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi nhận webhook, mã giao dịch đã được ghi nhận trước đó. Trả kết quả thành công cho Dịch vụ thanh toán, không xử lý lại, không phát hành thêm biên nhận. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi nhận webhook hoặc kết quả đối soát, đơn mua gói đã Hết hạn và số tiền khớp đơn (FR-3.6). Đơn chuyển từ Hết hạn sang Đã thanh toán. Gói chuyển từ Đã hủy sang Đang hiệu lực hoặc Chờ hiệu lực, ngày bắt đầu và ngày hết hạn tính lại theo chuỗi gói của Học viên lúc nhận tiền, không kiểm tra lại trần cấu hình. Phát hành biên nhận (UC38). Quay lại bước 7 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Khi nhận webhook hoặc kết quả đối soát, đơn lớp đã Hết hạn, số tiền khớp đơn và thỏa toàn bộ điều kiện FR-3.6(a) (lớp vẫn đang Mở đăng ký, chưa khai giảng, còn buổi hoạt động, còn chỗ và không trùng giờ/môn; với đơn chênh lệch còn yêu cầu đăng ký nguồn đang Chờ chọn hoặc Chờ xử lý). Giữ một chỗ, đơn chuyển từ Hết hạn sang Đã thanh toán, đăng ký chuyển từ Hết hạn sang Đã đăng ký. Phát hành biên nhận (UC38). Quay lại bước 7 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi tạo QR, Dịch vụ thanh toán lỗi hoặc không phản hồi. Báo &quot;Không tạo được mã QR, vui lòng thử lại&quot;. Đơn vẫn Chờ thanh toán đến hết hạn. Người dùng thực hiện lại bước 1 của luồng cơ bản hoặc trả tiền mặt (UC36).</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Người dùng chọn thanh toán một đơn đã Hết hạn, Đã hủy, Chờ đối soát hoặc Đã thanh toán.</td><td>Báo &quot;Đơn không còn chờ thanh toán&quot; kèm trạng thái hiện tại. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi chờ thanh toán, đơn hết hạn mà chưa nhận webhook. Bộ lập lịch chuyển đơn sang Hết hạn, hủy QR ở phía dịch vụ thanh toán. Đăng ký lớp chuyển Hết hạn, nhả chỗ (BR-3, BR-7). Gói gắn với đơn chuyển Đã hủy. Màn hình báo &quot;Đơn đã hết hạn&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi nhận webhook, chữ ký không hợp lệ. Bỏ qua lời gọi, không thay đổi đơn, ghi log cảnh báo kỹ thuật. Đơn chờ webhook hợp lệ hoặc đối soát. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi nhận webhook hoặc kết quả đối soát, số tiền nhận được không khớp số tiền của đơn, dù đơn còn Chờ thanh toán hay đã Hết hạn. Lưu giao dịch, đơn chuyển Chờ đối soát, không kích hoạt gói hay đăng ký. Đăng ký lớp kèm theo vẫn chuyển Hết hạn khi tới hạn đơn, nhả chỗ như bình thường. Gói gắn với đơn chuyển Đã hủy. Thông báo cho Quản lý và Lễ tân qua ứng dụng. Xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Khi nhận webhook hoặc kết quả đối soát, đơn lớp đã Hết hạn mà lớp đã hết chỗ, hoặc đơn đã Đã hủy do Học viên hủy (UC28) hay lớp bị hủy (UC32). Lưu giao dịch, đơn chuyển Chờ đối soát. Đăng ký giữ Hết hạn hoặc Đã hủy, gói giữ Đã hủy, không giữ thêm chỗ. Thông báo cho Quản lý và Lễ tân qua ứng dụng. Xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2"></td><td>Khi nhận webhook hoặc kết quả đối soát, đơn đã Đã thanh toán bằng một giao dịch khác, ví dụ Lễ tân đã thu tiền mặt (UC36) rồi tiền QR khách chuyển trước đó vẫn về. Đơn, gói và đăng ký giữ nguyên, không phát hành thêm biên nhận. Lưu giao dịch, đánh dấu Trả trùng và đưa vào danh sách cần xử lý. Thông báo cho Quản lý và Lễ tân qua ứng dụng. Trả kết quả thành công cho Dịch vụ thanh toán. Xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2"></td><td>Khi webhook tới đúng lúc Học viên hủy đơn (UC28) hoặc Lễ tân xác nhận thu tiền mặt (UC36), hệ thống khóa đơn và giữ thao tác ghi trước. Webhook ghi trước thì đơn Đã thanh toán, thao tác hủy hoặc thu tiền mặt bị từ chối. Hủy ghi trước thì khoản tiền xử lý như tiền về khi đơn đã hủy (đơn chuyển Chờ đối soát). Thu tiền mặt ghi trước thì khoản tiền QR xử lý như trả trùng (giao dịch Trả trùng). Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Lễ tân có quyền tương ứng được xem và xử lý đơn tại quầy khi bàn giao ca.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Quản lý được xem lịch sử giao dịch toàn trung tâm. Học viên chỉ được xem lịch sử của mình. Lịch sử gồm các khoản đã nhận qua VietQR hoặc tiền mặt và mã QR đang chờ, đã hủy hoặc hết hạn. Mỗi dòng cho biết mã giao dịch nếu đã nhận tiền, số tiền, thời điểm cấp QR nếu có, thời điểm thanh toán nếu có và trạng thái.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Đơn hết hạn theo cấu hình (<code>payment.order_expiry_minutes</code>, mặc định 15 phút), không làm mới. Tạo lại QR trong hạn chỉ trả QR cũ, không gia hạn đơn hoặc QR. QR có hạn bằng hạn của đơn (FR-3.1, BR-4).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Mỗi tài khoản Học viên tự thanh toán được cấp tối đa 3 mã VietQR mới trong 15 phút gần nhất, kể cả khi đơn đã hủy. Lần xin mã mới thứ tư bị từ chối và bắt đầu thời gian chờ 5 phút. Chỉ cấp tiếp khi hết thời gian chờ và còn lượt trong cửa sổ 15 phút. Xin lại trong lúc chờ không kéo dài thời gian chặn. Xem lại mã cũ hoặc tạo mã thất bại không tính lượt (FR-3.1).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Mã đơn chính thức vẫn là &quot;DH&quot; + 8 chữ số. Với payOS, <code>orderCode</code> là mã số riêng được lưu cùng QR; nội dung chuyển khoản là &quot;DH&quot; + ID đơn mã hóa base36 (tối đa 8 ký tự) để đáp ứng giới hạn 9 ký tự của một số tài khoản ngân hàng. Hệ thống đối chiếu mã số và liên kết payOS đã lưu để xác định đơn.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Webhook phải có chữ ký hợp lệ. Mỗi mã giao dịch chỉ được ghi nhận một lần (FR-3.4, NFR-2).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Webhook được giới hạn tần suất để chống gọi dồn dập (NFR-15).</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Đơn được cập nhật Đã thanh toán trong vòng 10 giây kể từ khi nhận webhook hợp lệ của giao dịch mới đủ điều kiện hoàn tất (NFR-20).</td></tr>
<tr><td style="text-align:center">R9</td><td colspan="3">Đối soát chạy mỗi 5 phút. Nhà cung cấp không có API tra cứu thì đối soát chỉ đánh dấu đơn Hết hạn (FR-3.5).</td></tr>
<tr><td style="text-align:center">R10</td><td colspan="3">Tiền về sau khi đơn hết hạn, số tiền khớp: tự hoàn tất cho gói thành viên (tính lại ngày theo chuỗi gói lúc nhận tiền, không kiểm tra lại trần cấu hình); với đơn lớp, chỉ tự hoàn tất nếu lớp vẫn đang Mở đăng ký (chưa khai giảng, còn buổi hoạt động), còn chỗ và không trùng giờ/môn (BR-2, BR-9), riêng đơn chênh lệch còn yêu cầu đăng ký nguồn đang Chờ chọn hoặc Chờ xử lý (FR-3.6).</td></tr>
<tr><td style="text-align:center">R11</td><td colspan="3">Lớp hết chỗ, lớp đã khai giảng (Đang diễn ra), vi phạm BR-2/BR-9, đơn đã bị hủy (Học viên hủy hay lớp bị hủy), hoặc số tiền không khớp thì đơn chuyển Chờ đối soát. Đăng ký kèm theo giữ Hết hạn (nếu đơn hết hạn) hoặc giữ Đã hủy (nếu đơn đã bị hủy, không được khôi phục theo UC28) và không giữ chỗ chờ xử lý (FR-3.6).</td></tr>
<tr><td style="text-align:center">R12</td><td colspan="3">Đơn đã thanh toán mà nhận thêm giao dịch khác thì đơn giữ nguyên, giao dịch được đánh dấu Trả trùng và vào danh sách cần xử lý (FR-3.6).</td></tr>
<tr><td style="text-align:center">R13</td><td colspan="3">Webhook, thao tác hủy đơn và thu tiền mặt cùng khóa đơn khi cập nhật, nên chỉ thao tác ghi trước được giữ (NFR-2).</td></tr>
<tr><td style="text-align:center">R14</td><td colspan="3">Không có ví hay số dư. Mỗi khoản thanh toán gắn với đúng một đơn (BR-11).</td></tr>
<tr><td style="text-align:center">R15</td><td colspan="3">Màn hình thanh toán có đồng hồ đếm ngược và tự cập nhật khi thành công (NFR-12).</td></tr>
</table>

<a id="table-2-76"></a>

*Bảng 2-76: Đặc tả use case UC35 Thanh toán bằng QR*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Mã đơn | Do hệ thống sinh | Có | DH + 8 chữ số, là nội dung chuyển khoản | DH00001234 |
| 2 | Số tiền | Số tiền phải trả của đơn | Có | Theo quy tắc Tiền, lớn hơn 0 | 1.200.000 ₫ |
| 3 | Mã giao dịch | Webhook gửi về | Có | Do Dịch vụ thanh toán cấp, duy nhất | FT26334A1B2C |
| 4 | Số tiền nhận | Webhook gửi về | Có | Số nguyên VND | 1.200.000 ₫ |
| 5 | Thời điểm giao dịch | Webhook gửi về | Có | Thời điểm hợp lệ, lưu dạng UTC | 30/11/2026 18:05 |
| 6 | Chữ ký | Webhook gửi về | Có | Khớp với khóa bí mật của nhà cung cấp |  |

<a id="table-2-77"></a>

*Bảng 2-77: Dữ liệu đầu vào UC35 Thanh toán bằng QR*


<a id="sec-2-6-37"></a>

### 2.6.37 UC36 – Thu tiền mặt

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC36</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Thu tiền mặt</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Lễ tân (quyền <code>payment.cash</code>), Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Lễ tân nhận tiền mặt tại quầy và ghi nhận thanh toán cho một đơn đang chờ. Hệ thống kích hoạt gói hoặc đăng ký và phát hành biên nhận.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Khách muốn trả tiền mặt tại quầy cho đơn Chờ thanh toán tạo ở UC15, UC27, UC33 hoặc UC37.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Lễ tân đã đăng nhập và có quyền <code>payment.cash</code>, hoặc Quản lý đã đăng nhập.<br>2. Đơn ở trạng thái Chờ thanh toán và còn hạn.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: đơn Đã thanh toán, phương thức Tiền mặt, người thu là người thao tác. Gói hoặc đăng ký được kích hoạt, biên nhận được phát hành. Thao tác được ghi nhật ký.<br>2. Thất bại: đơn giữ nguyên trạng thái, không có khoản thu nào được ghi nhận.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-3.3, FR-3.6, FR-3.7, FR-3.11, BR-11, NFR-2</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở đơn của khách và chọn &quot;Thu tiền mặt&quot;.</td><td>Kiểm tra đơn còn Chờ thanh toán và còn hạn. Hiển thị mã đơn, họ tên và mã thành viên, nội dung, số tiền phải thu, thời gian còn lại.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Nhập số tiền khách đưa.</td><td>Kiểm tra số tiền hợp lệ, tính và hiển thị tiền thối lại.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập ghi chú (nếu có) và chọn &quot;Xác nhận đã thu&quot;.</td><td>Kiểm tra lại đơn vẫn Chờ thanh toán ngay tại thời điểm xác nhận, khóa đơn để tránh ghi nhận trùng với webhook.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Chuyển đơn sang Đã thanh toán với phương thức Tiền mặt và người thu. Hủy QR của đơn nếu có. Kích hoạt gói hoặc đăng ký, phát hành biên nhận.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Ghi nhật ký thao tác &quot;Thu tiền mặt&quot;. Gửi thông báo thanh toán thành công và biên nhận cho Học viên qua email và ứng dụng. Hiển thị &quot;Đã thu tiền&quot; kèm số biên nhận.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Chọn &quot;In biên nhận&quot; hoặc &quot;Xuất PDF&quot;.</td><td>Tạo bản in hoặc tệp PDF của biên nhận theo UC38.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Quản lý mở đơn của khách và chọn &quot;Thu tiền mặt&quot;.</td><td>Không kiểm tra quyền <code>payment.cash</code>. Các bước còn lại như luồng cơ bản, người thu là Quản lý. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi đơn đã được thu tiền mặt, tiền QR khách chuyển trước đó cho cùng đơn mới về. Đơn giữ nguyên Đã thanh toán bằng tiền mặt, không phát hành thêm biên nhận. Giao dịch QR được đánh dấu Trả trùng và vào danh sách cần xử lý (UC35, FR-3.6). Thông báo cho Quản lý và Lễ tân qua ứng dụng. Xử lý tiếp ở UC37. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Sau khi thu tiền, khách không cần biên nhận giấy và Lễ tân chọn &quot;Đóng&quot;.</td><td>Đóng màn hình. Biên nhận vẫn xem và in lại được ở UC38. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Lễ tân hoặc Quản lý mở một đơn đã Hết hạn, Đã hủy, Chờ đối soát hoặc Đã thanh toán để thu tiền mặt.</td><td>Báo &quot;Đơn không còn chờ thanh toán&quot; kèm trạng thái hiện tại. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Lễ tân không có quyền <code>payment.cash</code> mở đơn của khách.</td><td>Nút &quot;Thu tiền mặt&quot; bị ẩn, gọi trực tiếp API thì nhận lỗi 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi thu tiền mặt, Lễ tân nhập số tiền khách đưa nhỏ hơn số phải thu hoặc sai định dạng.</td><td>Báo &quot;Số tiền khách đưa chưa đủ&quot; hoặc lỗi định dạng tại trường. Nút &quot;Xác nhận đã thu&quot; bị khóa. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi Lễ tân xác nhận đã thu, webhook QR của đơn đã được ghi nhận trước (đơn bị khóa, thao tác ghi trước được giữ). Báo &quot;Đơn đã được thanh toán&quot;, không ghi nhận tiền mặt, Lễ tân trả lại tiền cho khách. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi Lễ tân xác nhận đã thu, đơn vừa hết hạn hoặc vừa bị hủy. Báo &quot;Đơn không còn chờ thanh toán, vui lòng tạo đơn mới&quot;, không ghi nhận tiền mặt. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Khoản tiền mặt đã ghi nhận xuất hiện trong lịch sử giao dịch của Quản lý và Học viên sở hữu đơn. Số tiền giao dịch là số tiền thu sau khi trả tiền thừa.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Lễ tân chỉ thu tiền mặt khi có quyền <code>payment.cash</code>. Không có quyền thì nút bị ẩn và API trả lỗi 403.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Không thu một phần. Không lưu tiền thừa thành số dư vì hệ thống không có ví (BR-11).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Người thu được lưu để lập báo cáo tiền mặt theo người thu theo ngày (FR-3.11).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Thu tiền mặt luôn được ghi nhật ký.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Thu tiền mặt và webhook cùng khóa đơn, chỉ thao tác ghi trước được giữ (NFR-2). Webhook ghi trước thì không thu tiền mặt. Thu tiền mặt ghi trước thì tiền QR về sau là giao dịch Trả trùng, xử lý ở UC37 (FR-3.6).</td></tr>
</table>

<a id="table-2-78"></a>

*Bảng 2-78: Đặc tả use case UC36 Thu tiền mặt*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Số tiền khách đưa |  | Có | Theo quy tắc Tiền, lớn hơn hoặc bằng số phải thu | 1.500.000 ₫ |
| 2 | Tiền thối lại | Hệ thống tính | Không | Bằng số tiền khách đưa trừ số phải thu | 300.000 ₫ |
| 3 | Ghi chú |  | Không | Tối đa 150 ký tự | Khách trả bằng tiền mệnh giá 500.000 |

<a id="table-2-79"></a>

*Bảng 2-79: Dữ liệu đầu vào UC36 Thu tiền mặt*


<a id="sec-2-6-38"></a>

### 2.6.38 UC37 – Xử lý thanh toán cần xử lý và hoàn tiền

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC37</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Xử lý thanh toán cần xử lý và hoàn tiền</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Lễ tân (quyền <code>payment.resolve</code>, <code>refund.record</code>), Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Lễ tân hoặc Quản lý xử lý các mục cần xử lý (đơn Chờ đối soát và giao dịch Trả trùng) theo đúng phương án áp dụng cho từng loại mục. Đồng thời ghi nhận hoàn tiền cho đăng ký Chờ hoàn tiền (trung tâm hủy lớp hoặc Học viên hủy lớp đã thanh toán trước mốc cấu hình <code>policy.member_cancel_refund_hours</code>, mặc định 24 giờ) và tra cứu lịch sử hoàn tiền (<code>GET /api/refunds</code>).</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Hệ thống thông báo có đơn Chờ đối soát hoặc giao dịch Trả trùng, có đăng ký Chờ hoàn tiền (từ UC28 hoặc UC33), hoặc nhân sự mở lịch sử hoàn tiền.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Người thao tác đã đăng nhập. Lễ tân có quyền <code>payment.resolve</code> để xử lý mục cần xử lý, có quyền <code>refund.record</code> để ghi nhận hoàn tiền hoặc xem lịch sử hoàn tiền.<br>2. Khi xử lý một mục cần xử lý hoặc ghi nhận hoàn tiền, phải có ít nhất một mục tồn tương ứng (riêng tra cứu lịch sử hoàn tiền không yêu cầu còn mục tồn và được phép trả danh sách rỗng).</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: đơn Chờ đối soát chuyển Đã xử lý, giao dịch Trả trùng được đánh dấu đã xử lý, hoặc đăng ký Chờ hoàn tiền chuyển Đã hoàn. Kèm cách xử lý, số tiền, mã tham chiếu (nếu hoàn tiền) và người xử lý. Thao tác được ghi nhật ký.<br>2. Thất bại: đơn, giao dịch hoặc đăng ký giữ nguyên trạng thái, không có bản ghi hoàn tiền hay đăng ký mới nào được tạo.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-3.6, FR-3.7, FR-3.10, BR-2, BR-5, BR-6, BR-9, BR-10, BR-11, BR-14</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Thanh toán &gt; Đối soát&quot;.</td><td>Hiển thị hai thẻ &quot;Chờ đối soát&quot; và &quot;Chờ hoàn tiền&quot;. Thẻ &quot;Chờ đối soát&quot; gồm đơn Chờ đối soát và giao dịch Trả trùng. Mỗi dòng gồm mã đơn, thành viên, Email/SĐT, loại đơn (gói hoặc lớp), số tiền đã nhận, lý do (lớp hết chỗ, đơn đã hủy, số tiền không khớp, trả trùng), thời điểm. Cũ nhất xếp trước.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn một mục ở thẻ &quot;Chờ đối soát&quot;.</td><td>Hiển thị thông tin khách, đơn, giao dịch (mã giao dịch, số tiền, thời điểm) và lý do. Hiển thị các cách xử lý áp dụng được cho mục đó. &quot;Chấp nhận và hoàn tất&quot; chỉ có cho đơn Chờ đối soát. &quot;Chuyển lớp&quot; chỉ có cho đơn lớp Chờ đối soát. &quot;Hoàn tiền&quot; có cho mọi mục.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Liên hệ khách ngoài hệ thống, thống nhất phương án hoàn tiền và chọn &quot;Hoàn tiền&quot;.</td><td>Kiểm tra người thao tác có quyền <code>refund.record</code>. Hiển thị biểu mẫu Số tiền hoàn (mặc định bằng số tiền đủ điều kiện hoàn của mục — bằng khoản thực nhận hợp lệ, áp trần giá lớp đích nếu đã chuyển lớp theo BR-6), Ngày chuyển khoản, Mã tham chiếu, Ghi chú.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chuyển khoản cho khách bằng tài khoản của trung tâm, nhập thông tin và chọn &quot;Lưu&quot;.</td><td>Kiểm tra số tiền hoàn bằng toàn bộ số tiền đủ điều kiện hoàn của mục, các dữ liệu khác theo bảng dữ liệu đầu vào và mục vẫn chưa được xử lý.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Tạo bản ghi hoàn tiền. Đơn Chờ đối soát chuyển Đã xử lý, hoặc giao dịch Trả trùng được đánh dấu đã xử lý, kèm cách xử lý Hoàn tiền, số tiền, mã tham chiếu, người xử lý.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Ghi nhật ký &quot;Xử lý đơn Chờ đối soát&quot; và &quot;Ghi nhận hoàn tiền&quot;. Cập nhật danh sách và báo &quot;Đã xử lý&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Người thao tác có quyền <code>refund.record</code> (hoặc Quản lý) mở danh sách &quot;Lịch sử hoàn tiền&quot; (<code>GET /api/refunds</code>) và lọc theo khoảng ngày hoặc loại nguồn (<code>ORDER</code>, <code>PAYMENT</code>, <code>ENROLLMENT</code>).</td><td>Hiển thị danh sách phân trang các khoản đã hoàn gồm loại nguồn, mã đơn/tên lớp, thành viên, số tiền hoàn, ngày chuyển khoản, mã tham chiếu, ghi chú và người ghi nhận. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Quản lý mở &quot;Tài chính &gt; Đối soát&quot;.</td><td>Không kiểm tra quyền <code>payment.resolve</code> và <code>refund.record</code>. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Trên màn hình &quot;Đối soát&quot;, người thao tác chọn một đăng ký ở thẻ &quot;Chờ hoàn tiền&quot; (lớp bị trung tâm hủy hoặc Học viên hủy trước mốc cấu hình <code>policy.member_cancel_refund_hours</code>, mặc định 24 giờ theo BR-5).</td><td>Kiểm tra quyền <code>refund.record</code>. Hiển thị lớp, số tiền đủ điều kiện hoàn và biểu mẫu như bước 3. Quay lại bước 4 của luồng cơ bản. Khi lưu, tạo bản ghi hoàn tiền, đăng ký chuyển Đã hoàn và ghi nhật ký &quot;Ghi nhận hoàn tiền&quot;.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi xử lý một đơn lớp Chờ đối soát, khách vẫn muốn học lớp của đơn. Người thao tác chọn &quot;Chấp nhận và hoàn tất&quot;.</td><td>Kiểm tra quyền <code>payment.resolve</code>. Kiểm tra lại lớp vẫn Mở đăng ký và còn chỗ (BR-14), không trùng giờ (BR-2), không trùng môn (BR-9) với các lớp khác của khách. Trong một giao dịch, giữ một chỗ và tạo đăng ký Đã đăng ký ở lớp đó. Đơn chuyển Đã xử lý kèm cách xử lý Chấp nhận, số tiền thực nhận và người xử lý. Phát hành biên nhận (UC38), gửi thông báo thanh toán thành công cho Học viên qua email và ứng dụng. Quay lại bước 6 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi xử lý một đơn mua gói Chờ đối soát, khách vẫn muốn dùng gói. Người thao tác chọn &quot;Chấp nhận và hoàn tất&quot;.</td><td>Kiểm tra quyền <code>payment.resolve</code>. Tính lại ngày bắt đầu và ngày hết hạn theo chuỗi gói của Học viên lúc xử lý, không kiểm tra lại trần cấu hình (FR-3.6). Gói chuyển từ Đã hủy sang Đang hiệu lực hoặc Chờ hiệu lực. Đơn chuyển Đã xử lý kèm cách xử lý Chấp nhận, số tiền thực nhận và người xử lý. Phát hành biên nhận (UC38), gửi thông báo thanh toán thành công cho Học viên qua email và ứng dụng. Quay lại bước 6 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi xử lý một đơn lớp Chờ đối soát, khách muốn học lớp khác. Người thao tác chọn &quot;Chuyển lớp&quot; và chọn một lớp còn chỗ.</td><td>Kiểm tra quyền <code>payment.resolve</code>. Kiểm tra lớp đang Mở đăng ký, còn chỗ (BR-14), không trùng giờ (BR-2), không trùng môn (BR-9). Lớp mới giá bằng hoặc thấp hơn số tiền đã nhận thì giữ chỗ, tạo đăng ký Đã đăng ký ở lớp mới, không hoàn chênh. Giá cao hơn thì giữ chỗ và tạo đơn chênh lệch có hạn theo cấu hình (<code>payment.order_expiry_minutes</code>, mặc định 15 phút), khách trả qua UC35 hoặc UC36. Đơn Chờ đối soát chuyển Đã xử lý kèm cách xử lý Chuyển lớp và người xử lý khi đăng ký ở lớp mới Đã đăng ký. Đăng ký cũ giữ Hết hạn hoặc Đã hủy. Quay lại bước 6 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Lễ tân không có quyền <code>payment.resolve</code> mở một mục ở thẻ &quot;Chờ đối soát&quot;.</td><td>Nút &quot;Chấp nhận và hoàn tất&quot; và &quot;Chuyển lớp&quot; bị ẩn, gọi trực tiếp API thì nhận lỗi 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Lễ tân không có quyền <code>refund.record</code> mở một mục cần xử lý hoặc một đăng ký Chờ hoàn tiền.</td><td>Nút &quot;Hoàn tiền&quot; bị ẩn, gọi trực tiếp API thì nhận lỗi 403. Lễ tân chọn cách khác (nếu có <code>payment.resolve</code>) hoặc chuyển cho Quản lý xử lý. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi chấp nhận và hoàn tất một đơn lớp, lớp không còn Mở đăng ký, đã hết chỗ, hoặc trùng giờ hay trùng môn với lớp khác của khách. Báo lý do cụ thể, không tạo đăng ký, đơn giữ Chờ đối soát. Người thao tác chọn &quot;Chuyển lớp&quot; hoặc &quot;Hoàn tiền&quot;. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi chọn &quot;Chuyển lớp&quot;, người thao tác chọn lớp hết chỗ, trùng giờ hoặc trùng môn với lớp khác của khách.</td><td>Báo lý do cụ thể và không chuyển. Người thao tác chọn lớp khác hoặc chọn &quot;Hoàn tiền&quot;. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi chuyển sang lớp đắt hơn, đơn chênh lệch hết hạn mà chưa trả. Đơn chênh lệch chuyển Hết hạn, nhả chỗ ở lớp mới. Đơn Chờ đối soát giữ nguyên. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi ghi nhận hoàn tiền, người thao tác bỏ trống mã tham chiếu.</td><td>Báo &quot;Vui lòng nhập mã tham chiếu chuyển khoản&quot; tại trường đó, không lưu. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2">Khi ghi nhận hoàn tiền, người thao tác nhập số tiền hoàn khác toàn bộ số tiền đã nhận, hoặc ngày chuyển khoản ở tương lai.</td><td>Báo lỗi tại trường đó nếu số tiền hoàn không bằng toàn bộ số tiền thực nhận hoặc ngày chuyển khoản ở tương lai; không lưu. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2"></td><td>Khi lưu, mục đã được người khác xử lý trong lúc đang nhập. Báo &quot;Mục này đã được xử lý&quot; kèm người xử lý, không tạo bản ghi hoàn tiền. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Mục cần xử lý gồm đơn Chờ đối soát (lớp hết chỗ khi tiền về trễ, đơn đã bị hủy, số tiền không khớp) và giao dịch Trả trùng (FR-3.6).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Phạm vi phương án theo loại mục (FR-3.6): đơn gói Chờ đối soát chọn Chấp nhận và hoàn tất (nếu đủ điều kiện) hoặc Hoàn tiền; đơn lớp Chờ đối soát có thêm phương án Chuyển lớp; giao dịch Trả trùng chỉ chọn Hoàn tiền khoản thừa (giữ nguyên đơn gốc); đăng ký Chờ hoàn tiền chỉ ghi nhận Hoàn tiền.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Chấp nhận đơn lớp phải kiểm tra lại lớp còn chỗ (BR-14), BR-2 và BR-9. Chấp nhận đơn gói thì tính lại ngày theo chuỗi gói lúc xử lý, không kiểm tra lại trần cấu hình (FR-3.6).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Chuyển lớp từ đơn Chờ đối soát áp quy tắc chênh lệch giá như BR-6. Mỗi khoản thanh toán gắn với đúng một đơn, không có số dư (BR-11).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Hoàn tiền áp dụng cho: trung tâm hủy lớp (BR-6), Học viên/nhân sự hủy đăng ký lớp đã thanh toán trước mốc <code>policy.member_cancel_refund_hours</code> (BR-5), hoặc đơn ở trạng thái Chờ đối soát / giao dịch Trả trùng (FR-3.6).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Hoàn tiền thực hiện ngoài hệ thống bằng chuyển khoản. Hệ thống chỉ ghi nhận, không tự chuyển tiền (FR-3.10). Mã tham chiếu chuyển khoản bắt buộc khi ghi nhận hoàn tiền.</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Mỗi mục chỉ được kết thúc bằng một phương án. Khi chọn hoàn tiền, ghi nhận toàn bộ số tiền đủ điều kiện hoàn của mục (bằng khoản thực nhận hợp lệ; riêng đăng ký đã chuyển lớp áp trần theo giá lớp đích BR-6, không hoàn cho lớp miễn phí 0đ); không ghi nhận hoàn một phần.</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Xử lý mục cần xử lý và ghi nhận hoàn tiền luôn được ghi nhật ký kèm kết quả và mã tham chiếu (FR-3.6).</td></tr>
<tr><td style="text-align:center">R9</td><td colspan="3">Lễ tân cần <code>payment.resolve</code> để xử lý mục cần xử lý và <code>refund.record</code> để ghi nhận hoàn tiền. Thiếu quyền thì nút bị ẩn và API trả lỗi 403. Quản lý không cần hai quyền này.</td></tr>
<tr><td style="text-align:center">R10</td><td colspan="3">Đăng ký Chờ xử lý (quá thời hạn chọn cấu hình <code>class.cancel_choice_deadline_days</code>, mặc định 7 ngày, chưa chọn phương án khi lớp bị hủy) do Quản lý xử lý ở UC33. Khi Quản lý chọn hoàn tiền, đăng ký chuyển Chờ hoàn tiền và được ghi nhận ở UC37.</td></tr>
</table>

<a id="table-2-80"></a>

*Bảng 2-80: Đặc tả use case UC37 Xử lý thanh toán cần xử lý và hoàn tiền*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Cách xử lý |  | Có | Chấp nhận và hoàn tất (chỉ đơn Chờ đối soát), Chuyển lớp (chỉ đơn lớp Chờ đối soát), hoặc Hoàn tiền | Hoàn tiền |
| 2 | Lớp chuyển đến |  | Có nếu chọn Chuyển lớp | Lớp Mở đăng ký, còn chỗ, không trùng giờ, không trùng môn | Bơi cơ bản 12 buổi – lớp tối 3-5-7 |
| 3 | Số tiền hoàn |  | Có nếu chọn Hoàn tiền | Theo quy tắc Tiền, bằng toàn bộ số tiền đủ điều kiện hoàn của mục (áp trần giá lớp đích nếu là đăng ký chuyển lớp theo BR-6) | 1.200.000 ₫ |
| 4 | Ngày chuyển khoản |  | Có nếu chọn Hoàn tiền | dd/mm/yyyy, không ở tương lai | 30/11/2026 |
| 5 | Mã tham chiếu | Mã giao dịch chuyển khoản hoàn tiền | Có nếu chọn Hoàn tiền | 1–50 ký tự, chữ và số | FT26334XYZ789 |
| 6 | Ghi chú |  | Không | Tối đa 2.000 ký tự | Đã gọi điện xác nhận với khách |

<a id="table-2-81"></a>

*Bảng 2-81: Dữ liệu đầu vào UC37 Xử lý thanh toán cần xử lý và hoàn tiền*


<a id="sec-2-6-39"></a>

### 2.6.39 UC38 – Xem và xuất biên nhận

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC38</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Xem và xuất biên nhận</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên (biên nhận của mình), Lễ tân (quyền <code>receipt.print</code>; hủy hoặc điều chỉnh cần <code>receipt.void</code>), Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Người dùng xem, in hoặc xuất PDF biên nhận thanh toán. Lễ tân có quyền hoặc Quản lý hủy hoặc điều chỉnh biên nhận kèm lý do mà không sửa biên nhận gốc.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên muốn xem lại biên nhận, hoặc Lễ tân cần in biên nhận cho khách sau khi thu tiền, hoặc phát hiện biên nhận cần hủy hay điều chỉnh.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Người dùng đã đăng nhập. Lễ tân có quyền <code>receipt.print</code>, và có thêm <code>receipt.void</code> khi hủy hoặc điều chỉnh.<br>2. Biên nhận đã được phát hành ở UC35 hoặc UC36.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: người dùng xem hoặc nhận được bản in, tệp PDF của biên nhận. Hủy hoặc điều chỉnh tạo bản ghi mới liên kết với biên nhận gốc và được ghi nhật ký.<br>2. Thất bại: biên nhận giữ nguyên, không có bản ghi mới nào được tạo.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-3.7, FR-3.8, BR-8, NFR-11</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Biên nhận&quot; (Học viên mở &quot;Tài khoản &gt; Biên nhận của tôi&quot;).</td><td>Hiển thị danh sách biên nhận mới nhất trước gồm số biên nhận, ngày, thành viên, nội dung, số tiền, phương thức. Học viên chỉ thấy biên nhận của mình.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Lọc theo khoảng ngày, Email/SĐT, mã thành viên hoặc số biên nhận, rồi chọn một biên nhận.</td><td>Hiển thị đầy đủ nội dung biên nhận và các bản hủy hoặc điều chỉnh liên kết (nếu có).</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn &quot;In&quot; hoặc &quot;Xuất PDF&quot;.</td><td>Tạo bản in hoặc tệp PDF khổ A5 có đúng nội dung biên nhận và dòng &quot;Biên nhận nội bộ, không phải hóa đơn điện tử&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trên một biên nhận đang xem, Lễ tân có quyền <code>receipt.void</code> hoặc Quản lý chọn &quot;Hủy biên nhận&quot; và nhập lý do.</td><td>Hỏi xác nhận &quot;Hủy biên nhận không hoàn tác được&quot;. Sau khi xác nhận, tạo bản ghi hủy có số riêng, liên kết biên nhận gốc, ghi nhật ký. Biên nhận gốc giữ nguyên nội dung và mang nhãn &quot;Đã có bản hủy&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Trên một biên nhận đang xem, Lễ tân có quyền <code>receipt.void</code> hoặc Quản lý chọn &quot;Điều chỉnh&quot;, nhập thông tin điều chỉnh và lý do.</td><td>Tạo bản điều chỉnh có số mới, liên kết biên nhận gốc, ghi nhật ký giá trị cũ và mới. Biên nhận gốc giữ nguyên nội dung. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Trên ứng dụng, Học viên chọn &quot;Tải PDF&quot; trên biên nhận của mình.</td><td>Tạo tệp PDF như bước 3 để Học viên lưu về máy. Học viên không có nút &quot;In&quot; tại quầy. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Học viên mở biên nhận không phải của mình (ví dụ qua đường dẫn).</td><td>API trả lỗi 403, báo &quot;Bạn không có quyền xem biên nhận này&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi hủy hoặc điều chỉnh biên nhận, người thao tác bỏ trống lý do hoặc nhập lý do dưới 5 ký tự.</td><td>Báo lỗi tại trường lý do, không tạo bản ghi. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Người thao tác chọn hủy một biên nhận đã có bản hủy.</td><td>Báo &quot;Biên nhận đã được hủy trước đó&quot;, không tạo bản ghi mới. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Lễ tân không có quyền <code>receipt.void</code> xem một biên nhận.</td><td>Nút &quot;Hủy biên nhận&quot; và &quot;Điều chỉnh&quot; bị ẩn, gọi trực tiếp API thì nhận lỗi 403. Lễ tân vẫn in hoặc xuất PDF được. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi in hoặc xuất PDF, tạo tệp bị lỗi. Báo &quot;Không tạo được tệp PDF, vui lòng thử lại&quot;. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Biên nhận đã phát hành không sửa, không xóa (BR-8, FR-3.8).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Biên nhận gồm số biên nhận, ngày, họ tên và mã thành viên, nội dung (gói hoặc lớp). Kèm số tiền, phương thức và người thu (nếu tiền mặt).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Biên nhận ghi rõ &quot;Biên nhận nội bộ, không phải hóa đơn điện tử&quot;.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Hủy hoặc điều chỉnh bắt buộc có lý do, tạo bản ghi mới liên kết biên nhận gốc và được ghi nhật ký (FR-3.8).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Điều chỉnh chỉ đổi thông tin hiển thị (họ tên người nộp, diễn giải nội dung). Số tiền và phương thức gắn với giao dịch nên không điều chỉnh.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Hủy biên nhận là thao tác không hoàn tác được nên phải có bước xác nhận (NFR-11).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Quyền <code>receipt.void</code> cần có <code>receipt.print</code>. Lễ tân thiếu quyền thì nút bị ẩn và API trả lỗi 403.</td></tr>
</table>

<a id="table-2-82"></a>

*Bảng 2-82: Đặc tả use case UC38 Xem và xuất biên nhận*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Từ ngày | Bộ lọc | Không | dd/mm/yyyy | 01/11/2026 |
| 2 | Đến ngày | Bộ lọc | Không | dd/mm/yyyy, không trước Từ ngày | 30/11/2026 |
| 3 | Từ khóa | Email, SĐT, mã thành viên hoặc số biên nhận | Không | Tối đa 50 ký tự | BN2026-000123 |
| 4 | Lý do | Khi hủy hoặc điều chỉnh | Có nếu hủy hoặc điều chỉnh | 5–500 ký tự | Ghi sai tên người nộp |
| 5 | Họ tên người nộp | Khi điều chỉnh | Không | Theo quy tắc Họ tên | Nguyễn Thị Lan |
| 6 | Diễn giải nội dung | Khi điều chỉnh | Không | Tối đa 150 ký tự | Gói 3 tháng |

<a id="table-2-83"></a>

*Bảng 2-83: Dữ liệu đầu vào UC38 Xem và xuất biên nhận*


<a id="sec-2-6-40"></a>

### 2.6.40 UC39 – Xem báo cáo

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC39</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Xem báo cáo</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý (chính); Lễ tân (quyền <code>report.cash_own</code>, <code>report.revenue</code>, <code>report.class</code>); Huấn luyện viên (quyền <code>report.class</code>)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý xem màn hình tổng quan và bốn nhóm báo cáo Thành viên, Lớp, Doanh thu, Điểm danh, lọc theo khoảng ngày và xuất Excel hoặc PDF. Lễ tân và Huấn luyện viên xem phần được cấp quyền.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Người dùng cần nắm tình hình hoạt động, doanh thu hoặc chuyên cần của trung tâm trong một khoảng thời gian.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Người dùng đã đăng nhập. Lễ tân hoặc Huấn luyện viên có ít nhất một quyền báo cáo tương ứng.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: người dùng xem được số liệu đúng phạm vi quyền, và nhận tệp Excel hoặc PDF nếu chọn xuất. Dữ liệu không thay đổi.<br>2. Thất bại: không có số liệu hoặc tệp nào được tạo. Dữ liệu không thay đổi.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-3.11, FR-1.11, FR-1.17, FR-2.10, FR-2.22, FR-4.1, FR-4.12, BR-5, NFR-1, NFR-8</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Báo cáo&quot;.</td><td>1. Hiển thị màn hình tổng quan dạng thẻ số liệu, chỉ gồm các thẻ thuộc nhóm người dùng có quyền.<br>2. Thẻ Gói đang hoạt động: số gói đang hiệu lực và số gói đã mua từ đầu tháng đến hôm nay, gồm cả gói chờ hiệu lực. Chọn số màu cam để xem danh sách gói đã mua trong tháng theo ngày thanh toán, mới nhất trước. Chọn phần còn lại của thẻ để xem gói đang hiệu lực. Mỗi danh sách hiển thị 5 dòng mỗi trang.<br>3. Thẻ Lớp: số lớp Mở đăng ký và Đang diễn ra, tỷ lệ lấp đầy trung bình. Chọn thẻ để xem sĩ số, sức chứa, tỷ lệ lấp đầy và trạng thái từng lớp. Chọn tên lớp để mở chi tiết.<br>4. Thẻ Doanh thu, biểu đồ theo ngày và nguồn doanh thu cùng hiển thị doanh thu thuần theo 7, 14 hoặc 30 ngày gần nhất, tính cả hôm nay. Khoản hoàn được trừ theo nguồn và phương thức thu gốc. Thẻ hiển thị thêm doanh thu thuần hôm nay và mở báo cáo doanh thu đúng kỳ đang chọn.<br>5. Thẻ Điểm danh: tỷ lệ có mặt trung bình 30 ngày gần nhất. Chọn thẻ để xem báo cáo điểm danh cùng kỳ.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn một nhóm báo cáo.</td><td>1. Hiển thị bộ lọc chung Từ ngày, Đến ngày. Mặc định từ ngày 1 của tháng hiện tại đến hôm nay.<br>2. Thành viên: lọc thêm theo trạng thái gói.<br>3. Lớp: lọc thêm theo môn, khóa học, Huấn luyện viên, trạng thái lớp.<br>4. Doanh thu: lọc thêm theo kỳ (ngày hoặc tháng), loại (gói hoặc lớp), phương thức (QR hoặc tiền mặt), người thu.<br>5. Điểm danh: lọc thêm theo môn, khóa học, lớp, Huấn luyện viên.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Đặt bộ lọc và chọn &quot;Xem&quot;.</td><td>Kiểm tra khoảng ngày hợp lệ. Tính số liệu từ dữ liệu hiện có và hiển thị bảng kèm biểu đồ của nhóm đã chọn, như bước 4.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>1. Thành viên: số Học viên mới theo ngày, số gói Đang hiệu lực, danh sách gói sắp hết hạn trong 7 ngày, số lượt vào theo ngày.<br>2. Lớp: tỷ lệ lấp đầy từng lớp (kèm môn học, Huấn luyện viên), danh sách lớp ít người, số buổi chuẩn của khóa học, số buổi thực tế của cả lớp (gồm buổi bổ sung và học bù, loại buổi hủy), số buổi đã học (COMPLETED) của cả lớp, số buổi chưa ghi kết quả trong kỳ, điểm đánh giá trung bình của lớp và Huấn luyện viên.<br>3. Doanh thu: doanh thu theo ngày hoặc tháng, theo loại, theo phương thức, theo từng gói thành viên (kèm số lượt gia hạn), theo từng môn học, tiền mặt theo người thu theo ngày, tổng đã hoàn và doanh thu thuần.<br>4. Điểm danh: tỷ lệ có mặt theo lớp (kèm môn học, Huấn luyện viên), số lượt Có mặt, Đi trễ, Vắng của từng lớp.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Chọn &quot;Xuất Excel&quot; hoặc &quot;Xuất PDF&quot;.</td><td>1. Tạo tệp theo đúng bộ lọc và số liệu đang xem, ghi tên báo cáo, bộ lọc, thời điểm xuất và người xuất.<br>2. Excel (.xlsx): mỗi bảng một trang tính, số tiền ở dạng số.<br>3. PDF: khổ A4 ngang, gồm bảng và biểu đồ.<br>4. Tải tệp về máy người dùng.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Lễ tân chỉ có quyền <code>report.cash_own</code> mở &quot;Báo cáo&quot;.</td><td>Chỉ hiển thị &quot;Tiền mặt tôi thu hôm nay&quot; gồm tổng tiền và danh sách khoản thu tiền mặt do chính Lễ tân thu trong ngày (kèm học viên, nội dung thu, mã biên nhận, ghi chú thu và nút in PDF). Không có bộ lọc ngày và không có nhóm báo cáo khác. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Lễ tân có quyền <code>report.revenue</code> chọn nhóm Doanh thu.</td><td>Hiển thị nhóm Doanh thu đầy đủ như Quản lý. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Huấn luyện viên có quyền <code>report.class</code> chọn nhóm Lớp hoặc Điểm danh.</td><td>Chỉ hiển thị số liệu của các lớp Huấn luyện viên phụ trách. Bộ lọc Huấn luyện viên bị ẩn. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Lễ tân có quyền <code>report.class</code> chọn nhóm Lớp hoặc Điểm danh.</td><td>Hiển thị số liệu của mọi lớp. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Người dùng không có quyền báo cáo nào tìm cách mở trang báo cáo.</td><td>Mục &quot;Báo cáo&quot; không hiển thị trên menu, API trả lỗi 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi đặt bộ lọc báo cáo, người dùng nhập Từ ngày sau Đến ngày, hoặc khoảng ngày dài quá 366 ngày.</td><td>Báo lỗi tại trường ngày, không tính số liệu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi tính báo cáo, không có dữ liệu trong khoảng đã chọn. Báo &quot;Không có dữ liệu trong khoảng đã chọn&quot; và khóa nút xuất. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi xuất Excel hoặc PDF, tạo tệp bị lỗi. Báo &quot;Không xuất được báo cáo, vui lòng thử lại&quot;. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Doanh thu tính các khoản thực nhận của đơn Đã thanh toán và đơn Đã xử lý theo phương án Chấp nhận hoặc Chuyển lớp đã hoàn tất. Không tính giao dịch Trả trùng hoặc khoản chưa được công nhận rồi hoàn (BR-5, FR-3.10).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Doanh thu tính theo ngày thanh toán. Chỉ khoản hoàn của doanh thu đã công nhận mới trừ vào ngày ghi nhận hoàn; khoản hoàn giao dịch Trả trùng hoặc đơn chưa công nhận không trừ doanh thu thuần.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Lễ tân có <code>report.cash_own</code> chỉ xem tiền mặt do chính mình thu trong ngày.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Huấn luyện viên chỉ xem số liệu lớp mình phụ trách (NFR-1).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Tỷ lệ lấp đầy bằng số người ghi danh còn hiệu lực (<code>ENROLLED</code>), kể cả lớp miễn phí, chia sĩ số lớp.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Lớp ít người là lớp Mở đăng ký hoặc Đang diễn ra có số người ghi danh còn hiệu lực dưới sĩ số tối thiểu của khóa (FR-2.22).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Tỷ lệ có mặt bằng số lượt Có mặt và Đi trễ chia tổng số lượt điểm danh đã chốt.</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Báo cáo chỉ đọc, không thay đổi dữ liệu. Ngày, giờ, tiền hiển thị theo NFR-8.</td></tr>
</table>

<a id="table-2-84"></a>

*Bảng 2-84: Đặc tả use case UC39 Xem báo cáo*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Từ ngày |  | Có | dd/mm/yyyy | 01/11/2026 |
| 2 | Đến ngày |  | Có | dd/mm/yyyy, không trước Từ ngày, khoảng tối đa 366 ngày | 30/11/2026 |
| 3 | Trạng thái gói | Nhóm Thành viên | Không | Đang hiệu lực, Chờ hiệu lực, Hết hạn | Đang hiệu lực |
| 4 | Môn | Nhóm Lớp, Điểm danh | Không | Môn có trong danh mục | Bơi |
| 5 | Khóa học | Nhóm Lớp, Điểm danh | Không | Khóa thuộc môn đã chọn | Bơi cơ bản 12 buổi |
| 6 | Lớp | Nhóm Điểm danh | Không | Lớp thuộc khóa đã chọn | Bơi cơ bản – tối 2-4-6 |
| 7 | Huấn luyện viên | Nhóm Lớp, Điểm danh | Không | Tài khoản Huấn luyện viên | Trần Văn Nam |
| 8 | Kỳ | Nhóm Doanh thu | Không | Ngày hoặc Tháng | Ngày |
| 9 | Loại doanh thu | Nhóm Doanh thu | Không | Gói hoặc Lớp | Gói |
| 10 | Phương thức | Nhóm Doanh thu | Không | QR hoặc Tiền mặt | Tiền mặt |
| 11 | Người thu | Nhóm Doanh thu | Không | Tài khoản Lễ tân hoặc Quản lý | Lê Thị Hoa |
| 12 | Định dạng xuất |  | Có nếu xuất | Excel hoặc PDF | Excel |

<a id="table-2-85"></a>

*Bảng 2-85: Dữ liệu đầu vào UC39 Xem báo cáo*


<a id="sec-2-6-41"></a>

### 2.6.41 UC40 – Xem nhật ký thao tác

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC40</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Xem nhật ký thao tác</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý tra cứu nhật ký các thao tác quan trọng, lọc theo thời gian, người thao tác, loại thao tác và đối tượng, xem chi tiết giá trị cũ và mới.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Quản lý cần kiểm tra ai đã làm gì, khi nào, ví dụ khi có khiếu nại về thanh toán hoặc thay đổi lịch.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Quản lý đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: Quản lý xem được các bản ghi nhật ký phù hợp bộ lọc. Dữ liệu không thay đổi.<br>2. Thất bại: không có bản ghi nào được hiển thị. Nhật ký giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-3.12, NFR-3, NFR-16</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Hệ thống &gt; Nhật ký thao tác&quot;.</td><td>Hiển thị nhật ký 7 ngày gần nhất, mới nhất trước, 5 dòng mỗi trang. Mỗi dòng gồm thời điểm, người thao tác và vai trò, loại thao tác, đối tượng, tóm tắt.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Đặt bộ lọc khoảng thời gian, người thao tác, nhóm và loại thao tác, loại và mã đối tượng, rồi chọn &quot;Lọc&quot;.</td><td>Kiểm tra bộ lọc hợp lệ. Hiển thị các bản ghi phù hợp và tổng số bản ghi.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn một dòng nhật ký.</td><td>Hiển thị chi tiết gồm người thao tác, thời điểm, loại thao tác, đối tượng. Giá trị cũ và mới hiển thị theo từng trường, kèm lý do và cờ khẩn cấp (nếu có).</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trên màn hình nhật ký đang lọc, Quản lý chọn &quot;Xóa bộ lọc&quot;.</td><td>Trở về danh sách mặc định 7 ngày gần nhất. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Trên danh sách nhật ký, Quản lý chuyển trang hoặc đổi chiều sắp xếp theo thời điểm.</td><td>Hiển thị trang tương ứng, giữ nguyên bộ lọc. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Người dùng không phải Quản lý tìm cách mở nhật ký thao tác.</td><td>Mục nhật ký không hiển thị, API trả lỗi 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi lọc nhật ký, Quản lý nhập thời điểm bắt đầu sau thời điểm kết thúc.</td><td>Báo lỗi tại trường thời gian, không lọc. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi lọc nhật ký, không có bản ghi nào phù hợp. Báo &quot;Không có thao tác nào phù hợp bộ lọc&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Chỉ Quản lý xem nhật ký (FR-3.12). Quyền này không cấp được cho Huấn luyện viên hay Lễ tân.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Nhật ký chỉ được thêm, không sửa, không xóa. Màn hình không có nút sửa hay xóa (NFR-3).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Mỗi bản ghi gồm người thao tác, thời điểm, loại thao tác, đối tượng, giá trị cũ, giá trị mới, lý do (nếu có).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Thao tác được ghi theo bảng phạm vi nhật ký thao tác. Bảng có năm nhóm thao tác là tài khoản, phân quyền và cấu hình, danh mục và lịch lớp, thanh toán, đào tạo (mục <a href="#nhat-ky">2.11</a>).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Thời điểm hiển thị theo giờ Việt Nam, lưu ở dạng UTC.</td></tr>
</table>

<a id="table-2-86"></a>

*Bảng 2-86: Đặc tả use case UC40 Xem nhật ký thao tác*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Từ thời điểm |  | Không | dd/mm/yyyy HH:mm | 01/11/2026 00:00 |
| 2 | Đến thời điểm |  | Không | dd/mm/yyyy HH:mm, không trước Từ thời điểm | 30/11/2026 23:59 |
| 3 | Người thao tác | Chọn theo tên, Email hoặc SĐT | Không | Tài khoản có trong hệ thống | Lê Thị Hoa |
| 4 | Loại thao tác |  | Không | Thuộc danh sách loại thao tác được ghi | Thu tiền mặt |
| 5 | Loại đối tượng |  | Không | Tài khoản, Gói, Lớp, Buổi, Đơn, Biên nhận, Cấu hình… | Đơn |
| 6 | Mã đối tượng |  | Không | Tối đa 50 ký tự | DH00001234 |

<a id="table-2-87"></a>

*Bảng 2-87: Dữ liệu đầu vào UC40 Xem nhật ký thao tác*


<a id="sec-2-6-42"></a>

### 2.6.42 UC41 – Cấu hình hệ thống

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC41</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Cấu hình hệ thống</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Must Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Quản lý</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Quản lý xem và sửa các giá trị cấu hình ở Phụ lục B, gồm giờ mở cửa theo thứ trong tuần, mà không cần sửa mã nguồn.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Trung tâm muốn đổi một thông số vận hành, ví dụ thời hạn đơn, giờ quy định hoặc giờ mở cửa.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Quản lý đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: giá trị mới được lưu và áp dụng cho các thao tác sau thời điểm lưu. Nhật ký ghi giá trị cũ và mới.<br>2. Thất bại: cấu hình giữ nguyên giá trị cũ.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-2.9, NFR-6, FR-1.3, FR-1.13, FR-2.10, FR-2.17, FR-2.22, FR-3.5, FR-4.12, FR-1.19, FR-5.6, BR-4, BR-6, BR-10, BR-12</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Hệ thống &gt; Cấu hình&quot;.</td><td>1. Hiển thị cấu hình theo nhóm. Mỗi dòng gồm tên, giá trị hiện tại, giá trị mặc định, đơn vị, người sửa và thời điểm sửa cuối.<br>2. Tài khoản: thời hạn OTP, số lần nhập sai OTP, thời gian chờ gửi lại OTP, số lần sai mật khẩu và thời gian tạm khóa.<br>3. Gói: trần tổng thời hạn gói còn lại khi mua, số ngày nhắc gói sắp hết hạn.<br>4. Thanh toán: thời hạn đơn, chu kỳ đối soát.<br>5. Lớp: ngưỡng nhãn Sắp đầy, thời gian nhắc buổi học, thời gian cảnh báo thiếu sĩ số, hạn chọn phương án khi lớp bị hủy.<br>6. Giờ quy định: hủy cả lớp trước buổi đầu, hủy hoặc đổi giờ, đổi phòng một buổi trước khi bắt đầu, số giờ tối thiểu trước buổi đầu để hủy lớp được hoàn 100% (<code>policy.member_cancel_refund_hours</code>).<br>7. Đào tạo: giờ chốt điểm danh và kết quả, thời gian mở đánh giá lớp, số lượt đánh giá tối thiểu để hiện điểm Huấn luyện viên.<br>8. AI: bật/tắt AI toàn trung tâm (<code>ai.enabled</code>), số lần gợi ý tối đa mỗi Huấn luyện viên/ngày (<code>ai.daily_limit_per_coach</code>), tổng số lần gợi ý tối đa toàn trung tâm/ngày (<code>ai.daily_limit_global</code>).<br>9. Trung tâm: giờ mở cửa theo thứ trong tuần.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Sửa&quot; trên một nhóm.</td><td>Chuyển các giá trị của nhóm sang ô nhập, mỗi ô ghi rõ đơn vị và khoảng giá trị hợp lệ.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập giá trị mới và chọn &quot;Lưu&quot;.</td><td>Kiểm tra từng giá trị theo bảng dữ liệu đầu vào. Hiển thị hộp xác nhận liệt kê giá trị cũ và mới, kèm lưu ý về phạm vi áp dụng theo nhóm cấu hình.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Xác nhận&quot;.</td><td>Lưu giá trị mới, áp dụng ngay cho thao tác sau thời điểm lưu. Ghi nhật ký &quot;Đổi giá trị cấu hình&quot; với giá trị cũ và mới của từng mục. Báo &quot;Đã lưu cấu hình&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Quản lý chọn &quot;Sửa&quot; ở nhóm Trung tâm để đổi giờ mở cửa.</td><td>Hiển thị 7 dòng từ Thứ Hai đến Chủ nhật, mỗi dòng có Giờ mở, Giờ đóng và ô &quot;Nghỉ&quot;. Quay lại bước 3 của luồng cơ bản. Sau khi lưu, giờ mới hiển thị ngay trên trang thông tin công khai (UC19).</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi đang sửa cấu hình, Quản lý chọn &quot;Hủy&quot; thay vì &quot;Lưu&quot;, hoặc chọn &quot;Quay lại&quot; ở hộp xác nhận.</td><td>Bỏ các giá trị vừa nhập, giữ nguyên cấu hình. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi sửa cấu hình, Quản lý nhập giá trị ngoài khoảng hợp lệ, không phải số, hoặc bỏ trống.</td><td>Báo lỗi tại ô đó kèm khoảng hợp lệ, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi sửa giờ mở cửa, Quản lý nhập giờ đóng không sau giờ mở ở một ngày không nghỉ.</td><td>Báo &quot;Giờ đóng phải sau giờ mở&quot; tại dòng đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi Quản lý xác nhận lưu, một Quản lý khác vừa lưu cùng nhóm cấu hình. Báo &quot;Cấu hình đã được người khác thay đổi, vui lòng tải lại&quot;, không lưu. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Các giá trị ở Phụ lục B đổi được trong hệ thống mà không cần sửa mã nguồn (NFR-6).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Phạm vi áp dụng giá trị mới: hạn đã lưu sẵn trên OTP, đơn thanh toán, gói thành viên, hạn chọn phương án khi lớp bị hủy giữ nguyên giá trị lúc tạo; các cấu hình kiểm tra theo thời điểm thao tác (giờ chốt điểm danh/kết quả cho buổi chưa khóa, ngưỡng hoàn tiền khi hủy lớp, giờ mở cửa, hạn mức AI, ngưỡng hiển thị điểm đánh giá) đọc giá trị đang cấu hình tại thời điểm kiểm tra (buổi đã khóa điểm danh trước khi đổi giờ chốt vẫn giữ nguyên trạng thái đã khóa).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Mọi lần đổi giá trị cấu hình đều được ghi nhật ký giá trị cũ và mới.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Giờ mở cửa hiển thị công khai và được hệ thống bắt buộc kiểm tra khi xem trước lịch, tạo/cập nhật/mở lớp hoặc dời buổi học (FR-2.9).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Chỉ Quản lý cấu hình hệ thống. Quyền này không cấp được cho Huấn luyện viên hay Lễ tân.</td></tr>
</table>

<a id="table-2-88"></a>

*Bảng 2-88: Đặc tả use case UC41 Cấu hình hệ thống*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Thời hạn OTP | Mặc định 5 phút (FR-1.3) | Có | Số nguyên 1–30 phút | 5 |
| 2 | Số lần nhập sai OTP tối đa | Mặc định 5 (FR-1.3) | Có | Số nguyên 1–10 | 5 |
| 3 | Thời gian chờ gửi lại OTP | Mặc định 60 giây (FR-1.3) | Có | Số nguyên 30–600 giây | 60 |
| 4 | Số lần sai mật khẩu trước khi tạm khóa | Mặc định 5 (FR-1.3) | Có | Số nguyên 3–10 | 5 |
| 5 | Thời gian tạm khóa đăng nhập | Mặc định 15 phút (FR-1.3) | Có | Số nguyên 1–1.440 phút | 15 |
| 6 | Trần tổng thời hạn gói còn lại khi mua | Mặc định 180 ngày (BR-10) | Có | Số nguyên 30–730 ngày | 180 |
| 7 | Nhắc gói sắp hết hạn trước | Mặc định 7 ngày (FR-1.13) | Có | Số nguyên 1–30 ngày | 7 |
| 8 | Thời hạn đơn | Mặc định 15 phút (BR-4) | Có | Số nguyên 5–60 phút | 15 |
| 9 | Chu kỳ đối soát | Mặc định 5 phút (FR-3.5) | Có | Số nguyên 1–60 phút | 5 |
| 10 | Ngưỡng nhãn Sắp đầy | Mặc định còn ≤ 20% chỗ (FR-2.10) | Có | Số nguyên 1–50 % | 20 |
| 11 | Nhắc buổi học trước | Mặc định 2 giờ (FR-2.17) | Có | Số nguyên 1–24 giờ | 2 |
| 12 | Cảnh báo thiếu sĩ số trước buổi đầu | Mặc định 48 giờ (FR-2.22) | Có | Số nguyên 1–168 giờ | 48 |
| 13 | Hạn chọn phương án khi lớp bị hủy | Mặc định 7 ngày (BR-6) | Có | Số nguyên 1–30 ngày | 7 |
| 14 | Hủy cả lớp trước buổi đầu | Mặc định 48 giờ | Có | Số nguyên 0–168 giờ | 48 |
| 15 | Hủy hoặc đổi một buổi trước khi bắt đầu | Mặc định 12 giờ | Có | Số nguyên 0–72 giờ | 12 |
| 16 | Hạn hoàn tiền khi hủy lớp trước khai giảng | Mặc định 24 giờ (BR-5) | Có | Số nguyên 0–168 giờ | 24 |
| 17 | Giờ chốt điểm danh và kết quả | Mặc định 23:59 ngày diễn ra buổi (BR-12) | Có | Giờ trong ngày diễn ra buổi, dạng HH:mm | 23:59 |
| 18 | Thời gian mở đánh giá lớp | Mặc định 14 ngày (FR-4.12) | Có | Số nguyên 1–60 ngày | 14 |
| 19 | Số lượt đánh giá tối thiểu để hiện điểm Huấn luyện viên | Mặc định 3 (FR-1.19) | Có | Số nguyên 1–20 | 3 |
| 20 | Bật/tắt AI toàn trung tâm | Mặc định true (FR-5.6) | Có | true hoặc false | true |
| 21 | Số lần gợi ý AI tối đa mỗi Huấn luyện viên mỗi ngày | Mặc định 20 (FR-5.6) | Có | Số nguyên 1–100 | 20 |
| 22 | Tổng số lần gợi ý AI tối đa toàn trung tâm mỗi ngày | Mặc định 100 (FR-5.6) | Có | Số nguyên 1–500 | 100 |
| 23 | Giờ mở và giờ đóng theo thứ | Do Quản lý nhập (FR-2.9) | Có nếu ngày đó không nghỉ | HH:mm, giờ đóng sau giờ mở | 06:00 – 21:00 |
| 24 | Nghỉ | Đánh dấu ngày trong tuần không mở cửa | Không | Có hoặc Không | Không |

<a id="table-2-89"></a>

*Bảng 2-89: Dữ liệu đầu vào UC41 Cấu hình hệ thống*


<a id="sec-2-6-43"></a>

### 2.6.43 UC42 – Điểm danh buổi học

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC42</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Điểm danh buổi học</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Huấn luyện viên phụ trách hoặc dạy thay buổi đó (quyền lõi <code>attendance.own</code>), Lễ tân (quyền <code>attendance.on_behalf</code>), Quản lý (sửa sau hạn chốt)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Huấn luyện viên hoặc Lễ tân ghi trạng thái Có mặt, Đi trễ hoặc Vắng cho từng học viên có đăng ký hợp lệ của một buổi học, trong thời gian từ lúc buổi bắt đầu đến hạn chốt.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Buổi học bắt đầu, người dùng mở buổi học và chọn &quot;Điểm danh&quot;.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Người dùng đã đăng nhập. Huấn luyện viên phụ trách lớp hoặc được gán dạy thay buổi đó. Lễ tân có quyền <code>attendance.on_behalf</code>.<br>2. Buổi ở trạng thái Đã lên lịch hoặc Hoàn thành và đã bắt đầu. Huấn luyện viên và Lễ tân chỉ ghi khi chưa qua hạn chốt, Quản lý sửa được sau hạn chốt.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: mỗi học viên có đăng ký hợp lệ của lớp có trạng thái điểm danh cho buổi đó, kèm người ghi và thời điểm ghi. Sửa sau hạn chốt được ghi nhật ký.<br>2. Thất bại: điểm danh của buổi giữ nguyên như trước.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-4.1, FR-4.2, FR-4.11, FR-2.21, BR-12, NFR-16</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Lịch dạy&quot; (Huấn luyện viên) hoặc lịch toàn trung tâm (Lễ tân), chọn buổi học và chọn &quot;Điểm danh&quot;.</td><td>Kiểm tra quyền và phạm vi. Huấn luyện viên phải phụ trách lớp hoặc dạy thay buổi đó. Lễ tân phải có quyền <code>attendance.on_behalf</code>.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Kiểm tra buổi chưa bị hủy, đã đến giờ bắt đầu và chưa qua 23:59 ngày diễn ra buổi.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Hiển thị danh sách học viên có đăng ký hợp lệ gồm mã thành viên, họ tên, ảnh, trạng thái hiện có hoặc &quot;Chưa đánh dấu&quot;. Có nút &quot;Tất cả có mặt&quot;.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn Có mặt, Đi trễ hoặc Vắng cho từng học viên, hoặc chọn &quot;Tất cả có mặt&quot; rồi sửa từng người.</td><td>Cập nhật số đếm Có mặt, Đi trễ, Vắng và Chưa đánh dấu ở đầu danh sách.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Chọn &quot;Lưu&quot;.</td><td>Kiểm tra mọi học viên đã được đánh dấu.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Lưu trạng thái của từng học viên kèm người ghi và thời điểm ghi. Báo &quot;Đã lưu điểm danh&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trước hạn chốt, người dùng mở lại một buổi đã điểm danh.</td><td>Hiển thị trạng thái đã lưu để sửa. Quay lại bước 4 của luồng cơ bản. Khi lưu, ghi người sửa cuối và thời điểm.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Quản lý mở một buổi đã qua hạn chốt, sửa trạng thái điểm danh và nhập lý do.</td><td>Cho phép sửa, bắt buộc lý do. Lưu và ghi nhật ký &quot;Sửa điểm danh sau hạn chốt&quot; với giá trị cũ, giá trị mới và lý do. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi lưu điểm danh, người dùng còn để một số học viên chưa đánh dấu.</td><td>Hỏi &quot;Còn N học viên chưa điểm danh. Vẫn lưu?&quot;. Người dùng xác nhận thì quay lại bước 6 của luồng cơ bản. Học viên chưa đánh dấu được tính Vắng khi chốt.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Sau khi lưu điểm danh, Huấn luyện viên chọn &quot;Ghi kết quả&quot;.</td><td>Chuyển sang UC43 với buổi đang mở. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Huấn luyện viên mở buổi của lớp mình không phụ trách và không dạy thay, hoặc Lễ tân không có quyền <code>attendance.on_behalf</code>.</td><td>Nút &quot;Điểm danh&quot; bị ẩn, API trả lỗi 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi mở điểm danh, buổi chưa đến giờ bắt đầu. Báo &quot;Chưa đến giờ học&quot;, không cho điểm danh. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi mở điểm danh, buổi đã bị hủy. Báo &quot;Buổi học đã hủy&quot;, không cho điểm danh. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi Huấn luyện viên hoặc Lễ tân mở điểm danh, buổi đã qua hạn chốt. Hiển thị điểm danh ở chế độ chỉ xem kèm &quot;Đã quá hạn chốt, liên hệ Quản lý để sửa&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi sửa điểm danh sau hạn chốt, Quản lý bỏ trống lý do hoặc nhập dưới 5 ký tự.</td><td>Báo lỗi tại trường lý do, không lưu. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Chỉ học viên có đăng ký hợp lệ (đăng ký Đã đăng ký) có trong danh sách điểm danh (FR-4.1).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Ghi hoặc sửa từ lúc buổi bắt đầu đến 23:59 ngày diễn ra buổi. Sau đó chỉ Quản lý sửa và phải ghi nhật ký (BR-12).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Bộ lập lịch chốt lúc 00:00 hằng ngày. Học viên chưa đánh dấu của các buổi ngày trước được tính Vắng.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Vắng mặt chỉ để thống kê, không có hậu quả khác, không được bù buổi (FR-4.2, BR-5).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Huấn luyện viên dạy thay điểm danh được buổi mình dạy thay (FR-2.21).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Kiểm tra quyền và phạm vi thực hiện ở máy chủ (NFR-16).</td></tr>
</table>

<a id="table-2-90"></a>

*Bảng 2-90: Đặc tả use case UC42 Điểm danh buổi học*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Trạng thái điểm danh | Cho từng học viên | Có | Có mặt, Đi trễ hoặc Vắng | Có mặt |
| 2 | Lý do | Khi Quản lý sửa sau hạn chốt | Có nếu sửa sau hạn chốt | 5–500 ký tự | Huấn luyện viên báo nhầm học viên vắng |

<a id="table-2-91"></a>

*Bảng 2-91: Dữ liệu đầu vào UC42 Điểm danh buổi học*


<a id="sec-2-6-44"></a>

### 2.6.44 UC43 – Ghi kết quả buổi học

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC43</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Ghi kết quả buổi học</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Huấn luyện viên phụ trách hoặc dạy thay buổi đó (quyền lõi <code>attendance.own</code>), Quản lý (sửa sau hạn chốt)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Huấn luyện viên ghi kết quả tập luyện của từng học viên có mặt trong buổi gồm mức hoàn thành, ghi chú và các chỉ số, để học viên xem lại trong lịch sử tập luyện.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Sau khi điểm danh, Huấn luyện viên chọn &quot;Ghi kết quả&quot; trên buổi học.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Huấn luyện viên đã đăng nhập, phụ trách lớp hoặc được gán dạy thay buổi đó, hoặc Quản lý đã đăng nhập (chỉ sửa sau hạn chốt).<br>2. Buổi đã được điểm danh. Huấn luyện viên chỉ ghi khi chưa qua hạn chốt.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: kết quả được lưu kèm người ghi và thời điểm. Học viên xem được trong lịch sử tập luyện (UC47). Sửa sau hạn chốt được ghi nhật ký.<br>2. Thất bại: kết quả của buổi giữ nguyên như trước.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-4.6, FR-4.11, FR-2.21, BR-12</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở buổi học và chọn &quot;Ghi kết quả&quot;.</td><td>Kiểm tra phạm vi của Huấn luyện viên, buổi đã điểm danh và chưa qua hạn chốt.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Hiển thị học viên Có mặt hoặc Đi trễ. Mỗi học viên có ô Mức hoàn thành, Ghi chú và nút &quot;Thêm chỉ số&quot;. Kết quả đã lưu trước được điền sẵn.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Với từng học viên, nhập mức hoàn thành, ghi chú và các chỉ số.</td><td>Kiểm tra định dạng ngay tại từng trường. Khóa nút &quot;Thêm chỉ số&quot; khi học viên đã có 10 chỉ số.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Lưu kết quả của các học viên đã nhập, kèm người ghi và thời điểm. Báo &quot;Đã lưu kết quả buổi học&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trước hạn chốt, Huấn luyện viên mở lại một buổi đã ghi kết quả.</td><td>Hiển thị kết quả đã lưu để sửa. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Quản lý mở một buổi đã qua hạn chốt, sửa kết quả và nhập lý do.</td><td>Cho phép sửa, bắt buộc lý do. Lưu và ghi nhật ký &quot;Sửa kết quả sau hạn chốt&quot; với giá trị cũ, giá trị mới và lý do. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi ghi kết quả, Huấn luyện viên chỉ nhập cho một phần học viên rồi lưu.</td><td>Lưu kết quả đã nhập. Học viên chưa có kết quả vẫn ghi tiếp được đến hạn chốt và được tính vào &quot;buổi chưa ghi kết quả&quot; trong báo cáo (UC39). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi nhập kết quả, Huấn luyện viên xóa một chỉ số đã thêm.</td><td>Bỏ chỉ số đó khỏi kết quả của học viên khi lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi Huấn luyện viên mở ghi kết quả, buổi chưa được điểm danh. Báo &quot;Vui lòng điểm danh trước&quot; và hiển thị nút chuyển sang UC42. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi Huấn luyện viên mở ghi kết quả, buổi đã qua hạn chốt. Hiển thị kết quả ở chế độ chỉ xem kèm &quot;Đã quá hạn chốt, liên hệ Quản lý để sửa&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Huấn luyện viên mở buổi của lớp mình không phụ trách và không dạy thay.</td><td>Nút &quot;Ghi kết quả&quot; bị ẩn, API trả lỗi 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi sửa kết quả sau hạn chốt, Quản lý bỏ trống lý do hoặc nhập dưới 5 ký tự.</td><td>Báo lỗi tại trường lý do, không lưu. Quay lại bước 1 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi lưu kết quả, Huấn luyện viên bỏ trống mức hoàn thành của học viên đã nhập kết quả, hoặc nhập chỉ số thiếu giá trị, đơn vị.</td><td>Báo lỗi tại từng trường, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Chỉ ghi kết quả cho học viên Có mặt hoặc Đi trễ (FR-4.6).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Kết quả cùng hạn chốt với điểm danh. Sau hạn chốt chỉ Quản lý sửa và phải ghi nhật ký (BR-12).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Mỗi học viên có tối đa 10 chỉ số trong một buổi. Mỗi chỉ số gồm tên, giá trị và đơn vị.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Huấn luyện viên dạy thay ghi kết quả được cho buổi mình dạy thay (FR-2.21).</td></tr>
</table>

<a id="table-2-92"></a>

*Bảng 2-92: Đặc tả use case UC43 Ghi kết quả buổi học*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Mức hoàn thành | Cho từng học viên | Có | Số nguyên 1–5 | 4 |
| 2 | Ghi chú |  | Không | Tối đa 2.000 ký tự | Giữ nhịp thở tốt |
| 3 | Tên chỉ số | Lặp lại được, tối đa 10 chỉ số | Không | 1–150 ký tự | Plank |
| 4 | Giá trị |  | Có nếu có tên chỉ số | Số không âm, tối đa 2 chữ số thập phân | 90 |
| 5 | Đơn vị |  | Có nếu có tên chỉ số | Tối đa 20 ký tự | giây |
| 6 | Lý do | Khi Quản lý sửa sau hạn chốt | Có nếu sửa sau hạn chốt | 5–500 ký tự | Huấn luyện viên ghi nhầm mức hoàn thành |

<a id="table-2-93"></a>

*Bảng 2-93: Dữ liệu đầu vào UC43 Ghi kết quả buổi học*


<a id="sec-2-6-45"></a>

### 2.6.45 UC44 – Lập kế hoạch tập

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC44</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Lập kế hoạch tập</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Huấn luyện viên (quyền lõi <code>plan.manage</code>)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Huấn luyện viên lập và sửa kế hoạch tập cho cả lớp hoặc một học viên của lớp mình phụ trách. Mỗi lần lưu tạo một phiên bản mới, không cần Quản lý duyệt.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Huấn luyện viên chọn &quot;Kế hoạch tập&quot; trên lớp hoặc trên một học viên.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Huấn luyện viên đã đăng nhập và phụ trách lớp.<br>2. Lớp ở trạng thái Mở đăng ký hoặc Đang diễn ra.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: kế hoạch được lưu thành một phiên bản mới, phiên bản cũ được giữ lại. Học viên được phép xem nhận thông báo trong ứng dụng.<br>2. Thất bại: không có phiên bản mới nào được tạo. Kế hoạch giữ nguyên.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-4.3, FR-4.4, FR-4.5, FR-4.8, FR-4.11, FR-5.4, NFR-21</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở lớp và chọn &quot;Kế hoạch tập&quot;.</td><td>Hiển thị các kế hoạch của lớp gồm tiêu đề, phạm vi, phiên bản hiện hành, ngày hiệu lực, thời điểm cập nhật. Có nút &quot;Tạo kế hoạch&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Tạo kế hoạch&quot; và chọn phạm vi cả lớp hoặc một học viên.</td><td>Cả lớp: điền sẵn đề cương của khóa vào nội dung. Một học viên: hiển thị mục tiêu tập luyện và ghi chú chấn thương của học viên để tham khảo.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập tiêu đề, nội dung, ngày hiệu lực. Có thể chèn gợi ý AI đã duyệt (UC49).</td><td>Hiển thị số ký tự còn lại của nội dung.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Lưu kế hoạch ở phiên bản 1 kèm người lập và thời điểm. Gửi thông báo &quot;Kế hoạch tập mới&quot; qua ứng dụng cho học viên được phép xem. Báo &quot;Đã lưu kế hoạch&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Trên danh sách kế hoạch của lớp, Huấn luyện viên chọn một kế hoạch đã có và chọn &quot;Sửa&quot;.</td><td>Điền sẵn nội dung phiên bản hiện hành. Quay lại bước 3 của luồng cơ bản. Khi lưu, tạo phiên bản kế tiếp, giữ nguyên phiên bản cũ và gửi thông báo &quot;Kế hoạch tập được cập nhật&quot; qua ứng dụng cho học viên được phép xem.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Trên danh sách kế hoạch của lớp, Huấn luyện viên chọn &quot;Lịch sử phiên bản&quot; của một kế hoạch.</td><td>Hiển thị danh sách phiên bản gồm số phiên bản, người lưu, thời điểm. Mở từng phiên bản ở chế độ chỉ xem. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi trên danh sách kế hoạch của lớp, Huấn luyện viên chọn &quot;Xóa&quot; trên một kế hoạch và xác nhận xóa.</td><td>Đánh dấu xóa mềm kế hoạch tập (<code>deleted_at</code>), ẩn khỏi danh sách của Huấn luyện viên và Học viên nhưng vẫn giữ lịch sử phiên bản trong cơ sở dữ liệu. Báo &quot;Đã xóa kế hoạch&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Huấn luyện viên không có quyền <code>injury.view</code> tạo kế hoạch cho một học viên.</td><td>Chỉ hiển thị mục tiêu tập luyện, ẩn ghi chú chấn thương. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi đang soạn kế hoạch, Huấn luyện viên chọn &quot;Gợi ý bài tập&quot;.</td><td>Chuyển sang UC49. Bài tập Huấn luyện viên đã duyệt được áp dụng để tạo kế hoạch mới hoặc cập nhật kế hoạch đích thành phiên bản mới (D06). Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Huấn luyện viên mở kế hoạch của lớp không phụ trách, hoặc của lớp đã Kết thúc hay Đã hủy.</td><td>Lớp không phụ trách thì API trả lỗi 403. Lớp Kết thúc hoặc Đã hủy thì kế hoạch chỉ xem, không có nút &quot;Tạo kế hoạch&quot; và &quot;Sửa&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi chọn phạm vi một học viên, Huấn luyện viên chọn (hoặc gửi thẳng qua API) một học viên chưa thanh toán lớp.</td><td>Học viên đó không có trong danh sách chọn. API trả lỗi nếu bị gửi thẳng. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi lưu kế hoạch, Huấn luyện viên bỏ trống tiêu đề hoặc nội dung, hoặc nhập nội dung quá 10.000 ký tự.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi lưu kế hoạch, Huấn luyện viên nhập ngày hiệu lực ngoài khoảng ngày của lớp, hoặc ngày đến trước ngày từ.</td><td>Báo &quot;Ngày hiệu lực phải nằm trong thời gian của lớp&quot; tại trường ngày, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Huấn luyện viên chỉ lập kế hoạch cho lớp mình phụ trách và học viên có đăng ký hợp lệ của lớp đó. Không cần Quản lý duyệt (FR-4.3).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Kế hoạch gồm tiêu đề, nội dung chia theo buổi hoặc tuần, ngày hiệu lực. Mỗi lần lưu tạo phiên bản mới (FR-4.4).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Kế hoạch cả lớp thì mọi học viên có đăng ký hợp lệ của lớp xem được. Kế hoạch cá nhân chỉ học viên đó xem (FR-4.5).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Ghi chú chấn thương chỉ hiển thị khi Huấn luyện viên có quyền <code>injury.view</code> (FR-4.8, NFR-21).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Gợi ý AI chỉ vào kế hoạch khi Huấn luyện viên đã duyệt. AI không tự lưu (FR-5.4).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Huấn luyện viên chỉ xóa mềm được kế hoạch của lớp mình phụ trách khi lớp ở trạng thái Mở đăng ký hoặc Đang diễn ra; Quản lý chỉ xem (FR-4.11).</td></tr>
</table>

<a id="table-2-94"></a>

*Bảng 2-94: Đặc tả use case UC44 Lập kế hoạch tập*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Phạm vi | Cả lớp hoặc một học viên của lớp | Có | Cả lớp, hoặc học viên có đăng ký hợp lệ | Cả lớp |
| 2 | Học viên |  | Có nếu phạm vi là một học viên | Học viên có đăng ký hợp lệ của lớp | Nguyễn Thị Lan (M000123) |
| 3 | Tiêu đề |  | Có | 1–150 ký tự | Kế hoạch tuần 1–4 |
| 4 | Nội dung | Chia theo buổi hoặc tuần | Có | Tối đa 10.000 ký tự | Tuần 1: thở, nổi |
| 5 | Hiệu lực từ ngày |  | Có | dd/mm/yyyy, trong khoảng ngày của lớp | 01/12/2026 |
| 6 | Hiệu lực đến ngày |  | Có | dd/mm/yyyy, trong khoảng ngày của lớp, không trước ngày từ | 28/12/2026 |

<a id="table-2-95"></a>

*Bảng 2-95: Dữ liệu đầu vào UC44 Lập kế hoạch tập*


<a id="sec-2-6-46"></a>

### 2.6.46 UC45 – Viết nhận xét tiến độ

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC45</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Viết nhận xét tiến độ</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Huấn luyện viên (quyền <code>progress.note</code>; xem ghi chú chấn thương cần <code>injury.view</code>; xem khai báo sức khỏe và chỉ số cơ thể cần <code>health.view</code>)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Huấn luyện viên viết nhận xét tự do về tiến độ của một học viên lớp mình. Khi viết, Huấn luyện viên xem được thông tin cơ bản, mục tiêu, ghi chú chấn thương, khai báo sức khỏe và chỉ số cơ thể của học viên.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Huấn luyện viên muốn ghi nhận tiến bộ hoặc góp ý cho một học viên, vào bất cứ lúc nào.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Huấn luyện viên đã đăng nhập, có quyền <code>progress.note</code> và phụ trách lớp.<br>2. Học viên có đăng ký hợp lệ lớp đó.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: nhận xét được lưu kèm ngày và tên Huấn luyện viên. Học viên xem được và nhận thông báo trong ứng dụng.<br>2. Thất bại: không có nhận xét nào được lưu.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-4.7, FR-4.8, FR-1.23, FR-1.24, NFR-21</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở lớp, vào danh sách học viên và chọn một học viên.</td><td>Hiển thị họ tên, mã thành viên, giới tính, năm sinh, mục tiêu tập luyện, ghi chú chấn thương, cảnh báo khai báo sức khỏe (nếu có), chỉ số cơ thể gần nhất và biểu đồ cân nặng. Kèm các nhận xét trước đó trong lớp này.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Viết nhận xét&quot;.</td><td>Hiển thị ô nhập nội dung và số ký tự còn lại.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập nội dung và chọn &quot;Lưu&quot;.</td><td>Kiểm tra nội dung không trống và không quá 2.000 ký tự.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Lưu nhận xét kèm lớp, ngày, tên Huấn luyện viên. Gửi thông báo &quot;Nhận xét mới&quot; qua ứng dụng cho học viên. Báo &quot;Đã lưu nhận xét&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Huấn luyện viên không có quyền <code>injury.view</code> mở hồ sơ học viên.</td><td>Ẩn ghi chú chấn thương, các thông tin khác hiển thị như bước 1. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Trên hồ sơ học viên, Huấn luyện viên chọn &quot;Sửa&quot; trên nhận xét của mình viết chưa quá 24 giờ, đổi nội dung và chọn &quot;Lưu&quot;.</td><td>Kiểm tra như bước 3, lưu nội dung mới và thời điểm sửa. Không gửi thêm thông báo. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Trên hồ sơ học viên, Huấn luyện viên chọn &quot;Xóa&quot; trên nhận xét của mình viết chưa quá 24 giờ.</td><td>Hỏi xác nhận. Sau khi xác nhận, xóa nhận xét và cập nhật danh sách. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Huấn luyện viên mở học viên của lớp mình không phụ trách, hoặc Huấn luyện viên thiếu quyền <code>progress.note</code>.</td><td>API trả lỗi 403, nút &quot;Viết nhận xét&quot; bị ẩn. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Huấn luyện viên tìm cách sửa hoặc xóa nhận xét đã quá 24 giờ, hoặc nhận xét của Huấn luyện viên khác.</td><td>Nút &quot;Sửa&quot; và &quot;Xóa&quot; bị ẩn. API báo &quot;Nhận xét đã cố định, không thể sửa hoặc xóa&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi lưu nhận xét, Huấn luyện viên để trống nội dung hoặc nhập quá 2.000 ký tự.</td><td>Báo lỗi tại trường nội dung, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Huấn luyện viên viết nhận xét tự do cho học viên lớp mình, bất cứ lúc nào (FR-4.7).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Huấn luyện viên sửa hoặc xóa nhận xét của mình trong 24 giờ sau khi viết. Sau đó nhận xét cố định.</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Ghi chú chấn thương chỉ Huấn luyện viên phụ trách (và Huấn luyện viên dạy thay trong ngày dạy) và Quản lý xem được. Lễ tân không xem (FR-4.8, NFR-21).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Học viên nhận thông báo nhận xét mới qua ứng dụng.</td></tr>
</table>

<a id="table-2-96"></a>

*Bảng 2-96: Đặc tả use case UC45 Viết nhận xét tiến độ*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Nội dung nhận xét |  | Có | 1–2.000 ký tự, không chỉ gồm khoảng trắng | Bơi sải đã đều tay hơn. Cần tập thêm thở hai bên |

<a id="table-2-97"></a>

*Bảng 2-97: Dữ liệu đầu vào UC45 Viết nhận xét tiến độ*


<a id="sec-2-6-47"></a>

### 2.6.47 UC46 – Gửi thông báo, bài tập về nhà

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC46</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Gửi thông báo, bài tập về nhà</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Huấn luyện viên (quyền <code>message.send</code>) (chính)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Huấn luyện viên gửi tin cho cả lớp hoặc một học viên lớp mình, có thể đánh dấu là bài tập về nhà kèm hạn. Huấn luyện viên theo dõi số học viên đã xem.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Huấn luyện viên cần nhắc việc, dặn dò hoặc giao bài tập về nhà cho học viên.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Huấn luyện viên đã đăng nhập, có quyền <code>message.send</code> và phụ trách lớp.<br>2. Lớp có ít nhất một học viên có đăng ký hợp lệ.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: tin được lưu, học viên nhận thông báo trong ứng dụng. Huấn luyện viên thấy số người đã xem.<br>2. Thất bại: không có tin nào được gửi.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-4.9</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở lớp và chọn &quot;Gửi thông báo&quot;.</td><td>Hiển thị biểu mẫu Người nhận (cả lớp hoặc một học viên), Tiêu đề, Nội dung, kèm ô &quot;Bài tập về nhà&quot; và Hạn tùy chọn.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn người nhận, nhập tiêu đề và nội dung, đánh dấu &quot;Bài tập về nhà&quot; và chọn hạn nếu cần, rồi chọn &quot;Gửi&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào. Hỏi xác nhận &quot;Tin đã gửi không sửa được. Gửi tới N học viên?&quot;.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Chọn &quot;Xác nhận&quot;.</td><td>Lưu tin và danh sách người nhận là học viên có đăng ký hợp lệ của lớp, hoặc học viên được chọn.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Gửi thông báo trong ứng dụng cho từng người nhận. Báo &quot;Đã gửi tới N học viên&quot;.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Mở &quot;Tin đã gửi&quot; của lớp.</td><td>Hiển thị các tin đã gửi gồm tiêu đề, người nhận, nhãn &quot;Bài tập về nhà&quot;, hạn, thời điểm gửi. Mỗi tin có số người đã xem trên tổng số người nhận.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Sau khi tin được gửi, Học viên mở tin và chọn &quot;Đã xem&quot; (UC47).</td><td>Lưu trạng thái đã xem của Học viên đó. Số người đã xem của tin tăng lên. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi Huấn luyện viên mở &quot;Gửi thông báo&quot;, lớp chưa có học viên nào có đăng ký hợp lệ. Báo &quot;Lớp chưa có học viên để gửi&quot;, khóa nút &quot;Gửi&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Huấn luyện viên mở lớp mình không phụ trách, hoặc Huấn luyện viên thiếu quyền <code>message.send</code>.</td><td>Nút &quot;Gửi thông báo&quot; bị ẩn, API trả lỗi 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi soạn tin, Huấn luyện viên bỏ trống tiêu đề hoặc nội dung, hoặc nhập quá độ dài cho phép.</td><td>Báo lỗi tại trường đó, không gửi. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi đánh dấu bài tập về nhà, Huấn luyện viên chọn hạn trước ngày hôm nay.</td><td>Báo &quot;Hạn bài tập không được ở quá khứ&quot; tại trường hạn, không gửi. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Ở hộp xác nhận gửi tin, Huấn luyện viên chọn &quot;Quay lại&quot;.</td><td>Không gửi, giữ nội dung đang soạn. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Huấn luyện viên chỉ gửi tin cho học viên có đăng ký hợp lệ của lớp mình phụ trách.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Tin có thể đánh dấu &quot;Bài tập về nhà&quot; kèm hạn tùy chọn. Không nộp bài, không chấm điểm (FR-4.9).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Tin đã gửi không sửa được.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Tin nhắn và bài tập về nhà chỉ gửi qua thông báo trong ứng dụng (không gửi kèm email).</td></tr>
</table>

<a id="table-2-98"></a>

*Bảng 2-98: Đặc tả use case UC46 Gửi thông báo, bài tập về nhà*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Người nhận |  | Có | Cả lớp hoặc Một học viên | Cả lớp |
| 2 | Học viên |  | Có nếu người nhận là một học viên | Học viên có đăng ký hợp lệ của lớp | Nguyễn Thị Lan (M000123) |
| 3 | Tiêu đề |  | Có | 1–150 ký tự | Bài tập tuần 2 |
| 4 | Nội dung |  | Có | 1–2.000 ký tự | Tập thở 10 phút mỗi ngày trước khi ngủ |
| 5 | Bài tập về nhà |  | Không | Có hoặc Không | Có |
| 6 | Hạn | Chỉ khi là bài tập về nhà | Không | dd/mm/yyyy, không trước hôm nay | 07/12/2026 |

<a id="table-2-99"></a>

*Bảng 2-99: Dữ liệu đầu vào UC46 Gửi thông báo, bài tập về nhà*


<a id="sec-2-6-48"></a>

### 2.6.48 UC47 – Xem lịch sử tập luyện

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC47</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Xem lịch sử tập luyện</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Học viên xem theo từng lớp lịch sử điểm danh, kế hoạch tập hiện hành, kết quả từng buổi, nhận xét tiến độ và tin của Huấn luyện viên gửi cho mình.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên muốn theo dõi quá trình học, hoặc chọn một thông báo về kế hoạch, nhận xét hay tin của Huấn luyện viên.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Học viên đã đăng nhập.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: Học viên xem được dữ liệu tập luyện của mình. Dữ liệu không thay đổi, trừ trạng thái đã xem của tin.<br>2. Thất bại: không có dữ liệu nào được hiển thị hoặc thay đổi.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-4.5, FR-4.10, NFR-1</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Lớp của tôi&quot;.</td><td>Hiển thị các lớp Học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ), chia thành Đang học, Sắp học và Đã kết thúc. Mỗi lớp gồm tên, Huấn luyện viên, thời gian, số tin chưa xem.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn một lớp.</td><td>Hiển thị năm mục Điểm danh, Kế hoạch, Kết quả, Nhận xét, Tin của Huấn luyện viên. Mặc định mở mục Điểm danh.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Xem mục Điểm danh.</td><td>Hiển thị từng buổi gồm ngày, giờ, trạng thái Có mặt, Đi trễ, Vắng hoặc Chưa điểm danh. Buổi đã hủy có nhãn &quot;Đã hủy&quot;. Có tỷ lệ có mặt của lớp.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn mục Kế hoạch.</td><td>Hiển thị phiên bản hiện hành của kế hoạch cả lớp và kế hoạch cá nhân của Học viên, kèm ngày hiệu lực và ngày cập nhật.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Chọn mục Kết quả.</td><td>Hiển thị kết quả từng buổi gồm mức hoàn thành, ghi chú và các chỉ số.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Chọn mục Nhận xét.</td><td>Hiển thị nhận xét tiến độ mới nhất trước, kèm ngày và tên Huấn luyện viên.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2">Chọn mục Tin của Huấn luyện viên và mở một tin.</td><td>Hiển thị tiêu đề, nội dung, nhãn &quot;Bài tập về nhà&quot;, hạn (nếu có) và nút &quot;Đã xem&quot;.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2">Chọn &quot;Đã xem&quot;.</td><td>Lưu trạng thái đã xem của tin. Giảm số tin chưa xem của lớp. Huấn luyện viên thấy số người đã xem tăng (UC46).</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Học viên chọn một thông báo về kế hoạch, nhận xét hoặc tin của Huấn luyện viên.</td><td>Mở thẳng lớp và mục tương ứng. Quay lại bước 4, 6 hoặc 7 của luồng cơ bản tùy loại thông báo.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi Học viên mở một mục Điểm danh, Kế hoạch, Kết quả, Nhận xét hoặc Tin của Huấn luyện viên, mục đó chưa có dữ liệu. Hiển thị &quot;Chưa có dữ liệu&quot; cho mục đó. Học viên chọn mục khác như các bước 4 đến 7 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi mở &quot;Lớp của tôi&quot;, Học viên chưa có lớp nào có đăng ký hợp lệ. Hiển thị &quot;Bạn chưa có lớp nào&quot; và liên kết tới danh sách lớp đang mở (UC19). Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Học viên mở lớp mà mình không có đăng ký hợp lệ (ví dụ qua đường dẫn).</td><td>API trả lỗi 403, báo &quot;Bạn không có quyền xem lớp này&quot;. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Học viên chỉ thấy dữ liệu của mình (NFR-1).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Kế hoạch cả lớp hiển thị cho mọi học viên có đăng ký hợp lệ. Kế hoạch cá nhân chỉ học viên đó xem (FR-4.5).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Chỉ hiển thị phiên bản hiện hành của kế hoạch.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Use case không thay đổi dữ liệu, trừ trạng thái đã xem của tin.</td></tr>
</table>

<a id="table-2-100"></a>

*Bảng 2-100: Đặc tả use case UC47 Xem lịch sử tập luyện*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Lớp | Lớp cần xem | Có | Lớp Học viên có đăng ký hợp lệ | Bơi cơ bản – tối 2-4-6 |

<a id="table-2-101"></a>

*Bảng 2-101: Dữ liệu đầu vào UC47 Xem lịch sử tập luyện*


<a id="sec-2-6-49"></a>

### 2.6.49 UC48 – Đánh giá lớp

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC48</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Đánh giá lớp</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên (chính); Bộ lập lịch (phụ)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Học viên chấm sao cho lớp và cho Huấn luyện viên phụ trách lúc lớp kết thúc, kèm nhận xét tùy chọn. Mỗi Học viên đánh giá một lần cho mỗi lớp.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Lớp chuyển Kết thúc và Học viên nhận lời mời đánh giá, hoặc Học viên mở lớp đã kết thúc và chọn &quot;Đánh giá lớp&quot;.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Học viên đã đăng nhập.<br>2. Lớp ở trạng thái Kết thúc.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: đánh giá được lưu và không sửa được. Điểm trung bình của lớp và của Huấn luyện viên được cập nhật.<br>2. Thất bại: không có đánh giá nào được lưu.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-4.12, FR-1.19</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Bộ lập lịch phát hiện lớp vừa Kết thúc, gửi lời mời đánh giá qua ứng dụng cho mọi học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ).</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn lời mời, hoặc mở lớp đã kết thúc và chọn &quot;Đánh giá lớp&quot;.</td><td>Kiểm tra lớp Kết thúc chưa quá 14 ngày, Học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ) và chưa đánh giá.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Hiển thị tên lớp, tên Huấn luyện viên được chấm, ô chấm sao cho lớp và cho Huấn luyện viên, ô nhận xét. Kèm lưu ý &quot;Đánh giá đã gửi không sửa được&quot;.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Chọn số sao cho lớp và cho Huấn luyện viên, nhập nhận xét nếu muốn, rồi chọn &quot;Gửi đánh giá&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Lưu đánh giá, cập nhật điểm trung bình của lớp và của Huấn luyện viên. Hiển thị &quot;Cảm ơn bạn đã đánh giá&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi mở biểu mẫu đánh giá, lớp từng đổi Huấn luyện viên. Màn hình ghi rõ &quot;Bạn đang chấm cho Huấn luyện viên X, người phụ trách lúc lớp kết thúc&quot;. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Trên biểu mẫu đánh giá, Học viên chọn &quot;Để sau&quot;.</td><td>Đóng biểu mẫu, không lưu gì. Học viên quay lại đánh giá được trong thời hạn 14 ngày. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2"></td><td>Khi Học viên mở đánh giá, lớp đã kết thúc quá 14 ngày. Báo &quot;Đã hết thời gian đánh giá lớp này&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi Học viên mở đánh giá, Học viên đã đánh giá lớp này. Hiển thị đánh giá đã gửi ở chế độ chỉ xem. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Học viên mở đánh giá của lớp mình không có đăng ký hợp lệ.</td><td>API trả lỗi 403, báo &quot;Bạn không có quyền đánh giá lớp này&quot;. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi gửi đánh giá, Học viên chưa chọn sao cho lớp hoặc cho Huấn luyện viên, hoặc nhập nhận xét quá 2.000 ký tự.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Mỗi học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ) đánh giá một lần cho mỗi lớp. Đánh giá không sửa được (FR-4.12).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Huấn luyện viên được chấm là Huấn luyện viên phụ trách lúc lớp kết thúc (FR-4.12).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Đánh giá mở trong 14 ngày sau khi lớp kết thúc. Bộ lập lịch đóng đánh giá khi hết hạn.</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Huấn luyện viên chỉ xem điểm trung bình lớp mình và nhận xét ẩn danh (quyền <code>review.view_own</code>) khi đạt tối thiểu <code>training.coach_rating_min_reviews</code> lượt đánh giá (mặc định 3); dưới ngưỡng này hệ thống ẩn cả điểm trung bình lẫn nhận xét để bảo vệ ẩn danh học viên. Quản lý xem chi tiết.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Điểm Huấn luyện viên hiện trên hồ sơ công khai khi có ít nhất ngưỡng đánh giá tối thiểu theo cấu hình (<code>training.coach_rating_min_reviews</code>, mặc định 3 lượt) (FR-1.19).</td></tr>
</table>

<a id="table-2-102"></a>

*Bảng 2-102: Đặc tả use case UC48 Đánh giá lớp*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Sao cho lớp |  | Có | Số nguyên 1–5 | 5 |
| 2 | Sao cho Huấn luyện viên |  | Có | Số nguyên 1–5 | 4 |
| 3 | Nhận xét |  | Không | Tối đa 2.000 ký tự | Lớp vui và Huấn luyện viên hướng dẫn kỹ |

<a id="table-2-103"></a>

*Bảng 2-103: Dữ liệu đầu vào UC48 Đánh giá lớp*


<a id="sec-2-6-50"></a>

### 2.6.50 UC49 – Gợi ý bài tập bằng AI

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC49</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Gợi ý bài tập bằng AI</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Could Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Huấn luyện viên (quyền <code>ai.recommend</code>) (chính); Dịch vụ AI (phụ: Gemini API + File Search trên bộ giáo trình chính thống, có bản giả lập dự phòng)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Huấn luyện viên nhận danh sách bài tập gợi ý cho một học viên hoặc cả lớp từ Dịch vụ AI, dựa trên dữ liệu đã ẩn danh, rồi duyệt và đưa phần đã chọn vào kế hoạch tập.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Huấn luyện viên chọn &quot;Gợi ý bài tập&quot; trên học viên, trên lớp, hoặc khi đang soạn kế hoạch tập (UC44).</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">Huấn luyện viên đã đăng nhập, có quyền <code>ai.recommend</code> và phụ trách lớp.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: lần gợi ý được lưu với trạng thái Xong, ngữ cảnh đã ẩn danh và kết quả. Chỉ các bài Huấn luyện viên duyệt mới được áp dụng vào kế hoạch (tạo mới hoặc phiên bản mới).<br>2. Thất bại: lần gợi ý ở trạng thái Lỗi hoặc không được tạo. Kế hoạch tập không thay đổi.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-5.1, FR-5.2, FR-5.3, FR-5.4, FR-5.5, FR-5.6, FR-5.7, FR-5.8, FR-1.6, NFR-4, NFR-5</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Chọn học viên hoặc cả lớp và chọn &quot;Gợi ý bài tập&quot;.</td><td>Hiển thị phạm vi đã chọn, bộ lọc đối tượng 3 chiều (cấp độ lớp, nhóm độ tuổi, khung giờ tập), trọng tâm buổi tập, số bài tập (3–10), ô &quot;Yêu cầu thêm&quot; và số lần gợi ý còn lại trong ngày.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn bộ lọc, nhập yêu cầu thêm nếu cần và chọn &quot;Gửi yêu cầu&quot;.</td><td>Kiểm tra AI đang bật (<code>ai.enabled</code>), lớp ở trạng thái Mở đăng ký hoặc Đang diễn ra và có ≥ 1 học viên có đăng ký hợp lệ, Huấn luyện viên phụ trách lớp, còn lượt cá nhân (<code>ai.daily_limit_per_coach</code>) và lượt toàn trung tâm (<code>ai.daily_limit_global</code>).</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Lọc học viên đã đồng ý cho AI. Gom mục tiêu, cấp độ, nhóm độ tuổi (suy ẩn danh từ ngày sinh), khung giờ tập (suy từ giờ bắt đầu lớp), mục tiêu đầu ra và đề cương khóa, điểm danh, kết quả, nhận xét gần nhất, chỉ số cơ thể gần nhất, và danh sách bài từ 2 lần gợi ý gần nhất để chống lặp. Bỏ tên, SĐT, email, ngày sinh gốc, khai báo sức khỏe, sinh hiệu.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Tạo lần gợi ý ở trạng thái Đang xử lý, lưu ngữ cảnh đã ẩn danh và gọi Gemini API kèm File Search trên 13 giáo trình chính thống.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Dịch vụ AI trả danh sách bài tập, mỗi bài gồm tên, số hiệp hoặc thời lượng, mức độ, lý do gợi ý, nhãn đối tượng phù hợp (<code>targetAudience</code>), giải thích mức độ phù hợp (<code>suitabilityReason</code>) và nguồn giáo trình (<code>sourceReference</code>).</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2"></td><td>Kiểm tra kết quả đúng cấu trúc, lưu kết quả, chuyển trạng thái Xong, ghi nhật ký <code>AI_RECOMMENDATION_CREATED</code> (không PII) và gửi thông báo &quot;Gợi ý bài tập đã xong&quot; cho Huấn luyện viên qua ứng dụng.</td></tr>
<tr><td style="text-align:center"><b>7</b></td><td colspan="2">Mở kết quả, xem từng bài (kèm nút giải thích đối tượng phù hợp), sửa hoặc bỏ bài không phù hợp, chọn kế hoạch đích (tạo mới hoặc cập nhật kế hoạch sẵn có), nhập/xác nhận tiêu đề và ngày hiệu lực (từ ngày, đến ngày theo UC44) rồi chọn &quot;Đưa vào kế hoạch&quot;.</td><td>Kiểm tra còn ít nhất một bài được giữ lại và thông tin kế hoạch (gồm ngày kết thúc bắt buộc) hợp lệ.</td></tr>
<tr><td style="text-align:center"><b>8</b></td><td colspan="2">Chọn &quot;Xác nhận áp dụng&quot;.</td><td>Định dạng các bài đã chọn thành nội dung kế hoạch, tạo kế hoạch mới hoặc phiên bản mới cho kế hoạch đích (lưu lịch sử theo UC44), cập nhật mã kế hoạch và thời điểm áp dụng lên bản ghi lần gợi ý, rồi ghi nhật ký <code>AI_RECOMMENDATION_APPLIED</code>. Báo &quot;Đã áp dụng gợi ý vào kế hoạch&quot;.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Huấn luyện viên chọn &quot;Lịch sử gợi ý&quot;.</td><td>Hiển thị các lần gợi ý trước gồm thời điểm, phạm vi, trạng thái. Huấn luyện viên mở một lần ở trạng thái Xong thì quay lại bước 7 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi gom ngữ cảnh cho phạm vi cả lớp, một số học viên chưa đồng ý dùng dữ liệu cho AI. Chỉ dùng dữ liệu của học viên đã đồng ý và báo &quot;Đã bỏ qua N học viên chưa đồng ý&quot;. Quay lại bước 4 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi xem kết quả gợi ý, Huấn luyện viên chọn &quot;Bỏ toàn bộ gợi ý&quot;.</td><td>Không chèn gì vào kế hoạch. Lần gợi ý vẫn được lưu để đối chiếu. Use case kết thúc.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Huấn luyện viên mở lớp mình không phụ trách, hoặc Huấn luyện viên thiếu quyền <code>ai.recommend</code>.</td><td>Nút &quot;Gợi ý bài tập&quot; bị ẩn, API trả lỗi 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2"></td><td>Khi Huấn luyện viên gửi yêu cầu, chức năng AI đang bị Quản lý tắt (<code>ai.enabled = false</code>), hoặc đã hết lượt cá nhân hay lượt toàn trung tâm trong ngày (<code>ai.daily_limit_global</code>). Báo lỗi rõ nguyên nhân và không gọi AI. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2"></td><td>Khi Huấn luyện viên gửi yêu cầu cho lớp không ở trạng thái Mở đăng ký/Đang diễn ra hoặc lớp có 0 học viên có đăng ký hợp lệ. Báo lỗi và không trừ lượt. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Khi gom ngữ cảnh, học viên được chọn chưa đồng ý, hoặc cả lớp không ai đồng ý. Báo &quot;Không thể gợi ý vì học viên chưa đồng ý dùng dữ liệu cho AI&quot;. Không tạo lần gợi ý, không trừ lượt. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Khi chờ kết quả, Dịch vụ AI lỗi, quá 60 giây chưa trả lời hoặc trả kết quả sai cấu trúc. Lần gợi ý chuyển Lỗi, thông báo Huấn luyện viên qua ứng dụng. Lần lỗi không tính lượt. Huấn luyện viên thử lại từ bước 1 của luồng cơ bản. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi duyệt kết quả, Huấn luyện viên bỏ hết các bài rồi chọn &quot;Đưa vào kế hoạch&quot;.</td><td>Báo &quot;Chưa có bài nào được chọn&quot;, không áp dụng vào kế hoạch. Quay lại bước 7 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Ngữ cảnh gồm mục tiêu của học viên, cấp độ, mục tiêu đầu ra và đề cương của khóa, lịch sử tập luyện gần nhất và chỉ số cơ thể gần nhất (FR-5.2, FR-1.23).</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Không gửi tên, SĐT, email, khai báo sức khỏe, sinh hiệu ra ngoài. Chỉ dùng dữ liệu của học viên đã đồng ý (FR-5.7, FR-1.6, NFR-4).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">AI không tự lưu vào kế hoạch. Huấn luyện viên xem, sửa hoặc bỏ từng bài rồi mới lưu (FR-5.4).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">Mỗi lần gọi AI tạo bản ghi ở trạng thái Đang xử lý, gọi Gemini API đồng bộ rồi cập nhật Xong hoặc Lỗi; lưu ngữ cảnh đã ẩn danh và kết quả để đối chiếu, đồng thời ghi nhật ký không PII (FR-5.5).</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Quản lý kiểm soát AI bằng <code>ai.enabled</code>, hạn mức mỗi Huấn luyện viên (<code>ai.daily_limit_per_coach</code>, mặc định 20/ngày) và trần toàn trung tâm (<code>ai.daily_limit_global</code>, mặc định 100/ngày). Lần lỗi không tính lượt (FR-5.6).</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Dịch vụ AI tích hợp Gemini API (<code>gemini-3.5-flash-lite</code>) kèm File Search trên 13 giáo trình chính thống (4 nền tảng chung + 9 theo môn), có bản giả lập dự phòng khi chưa cấu hình khóa API (FR-5.8, NFR-5).</td></tr>
</table>

<a id="table-2-104"></a>

*Bảng 2-104: Đặc tả use case UC49 Gợi ý bài tập bằng AI*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Phạm vi |  | Có | Cả lớp hoặc một học viên có đăng ký hợp lệ của lớp | Một học viên |
| 2 | Cấp độ / Nhóm tuổi / Ca tập | Bộ lọc 3 chiều ẩn danh | Không | Cấp độ (BASIC/INTERMEDIATE/ADVANCED), Nhóm tuổi, Ca (MORNING/AFTERNOON/EVENING) | Cơ bản · Trung niên · Ca tối |
| 3 | Trọng tâm & Số bài tập |  | Không | Trọng tâm (BALANCED/TECHNIQUE/CONDITIONING/RECOVERY), 3–10 bài | Cân bằng, 5 bài |
| 4 | Yêu cầu thêm | Gợi ý hướng cho AI | Không | Tối đa 500 ký tự | Tập trung sức bền |
| 5 | Tên bài | Trong kết quả AI trả về | Có | 1–150 ký tự | Bơi sải 25 m |
| 6 | Số hiệp hoặc thời lượng | Trong kết quả AI trả về | Có | Tối đa 50 ký tự | 4 hiệp |
| 7 | Mức độ | Trong kết quả AI trả về | Có | Dễ, Trung bình hoặc Khó | Trung bình |
| 8 | Đối tượng & Giải thích phù hợp | Trong kết quả AI trả về | Không | `targetAudience`, `suitabilityReason`, `sourceReference` | Cơ bản · Ca tối — Giảm tải khớp gối |
| 9 | Ngày hiệu lực (từ – đến) | Áp dụng khi đưa vào kế hoạch (UC44) | Có (khi tạo mới; cập nhật lấy ngày hiện có hoặc nhập lại) | dd/mm/yyyy, Đến ngày bắt buộc và không trước Từ ngày | 01/12/2026 – 31/12/2026 |

<a id="table-2-105"></a>

*Bảng 2-105: Dữ liệu đầu vào UC49 Gợi ý bài tập bằng AI*


<a id="sec-2-6-51"></a>

### 2.6.51 UC50 – Ghi nhận chỉ số cơ thể

<table style="width:100%;border-collapse:collapse">
<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>
<tr><th colspan="4" style="text-align:center">ĐẶC TẢ USE CASE</th></tr>
<tr><th style="text-align:left">Mã use case</th><td colspan="3">UC50</td></tr>
<tr><th style="text-align:left">Tên use case</th><td colspan="3">Ghi nhận chỉ số cơ thể</td></tr>
<tr><th style="text-align:left">Người viết</th><td colspan="3">……………</td></tr>
<tr><th style="text-align:left">Ngày viết</th><td>30/11/2026</td><th style="text-align:right">Độ ưu tiên</th><td>Should Have</td></tr>
<tr><th style="text-align:left">Tác nhân</th><td colspan="3">Học viên (chính); Huấn luyện viên phụ trách lớp (quyền <code>health.view</code>, <code>health.record</code>)</td></tr>
<tr><th style="text-align:left">Tóm tắt</th><td colspan="3">Học viên tự ghi một lần đo chỉ số cơ thể, hoặc Huấn luyện viên ghi cho học viên lớp mình. Mọi chỉ số đều không bắt buộc. Hệ thống lưu theo ngày, tự tính BMI và tỷ lệ eo/hông, hiển thị lịch sử cùng biểu đồ.</td></tr>
<tr><th style="text-align:left">Sự kiện kích hoạt</th><td colspan="3">Học viên vừa tự cân đo, hoặc Huấn luyện viên đo cho học viên ở buổi đầu khóa hay giữa khóa.</td></tr>
<tr><th style="text-align:left">Tiền điều kiện</th><td colspan="3">1. Người thao tác đã đăng nhập.<br>2. Huấn luyện viên: phụ trách lớp mà học viên có đăng ký hợp lệ, có quyền <code>health.view</code> và <code>health.record</code>. Huấn luyện viên dạy thay chỉ ghi được trong ngày dạy.</td></tr>
<tr><th style="text-align:left">Hậu điều kiện</th><td colspan="3">1. Thành công: lần đo được lưu kèm ngày đo, người nhập và BMI. Lịch sử và biểu đồ cân nặng được cập nhật.<br>2. Thất bại: không có lần đo nào được lưu.</td></tr>
<tr><th style="text-align:left">Yêu cầu liên quan</th><td colspan="3">FR-1.23, FR-4.8, FR-5.2, NFR-21, NFR-22</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng cơ bản (Basic Flow)</th></tr>
<tr><th style="text-align:center">Bước</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Mở &quot;Chỉ số cơ thể&quot; (Học viên mở trong hồ sơ của mình; Huấn luyện viên mở trên hồ sơ học viên trong lớp).</td><td>Hiển thị lần đo gần nhất, BMI, biểu đồ theo thời gian (chọn chỉ số để xem, mặc định cân nặng), danh sách các lần đo (mới nhất trước) và nút &quot;Thêm lần đo&quot;.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Chọn &quot;Thêm lần đo&quot;.</td><td>Hiển thị biểu mẫu chia 4 nhóm (cơ bản, thành phần cơ thể, vòng đo, sinh hiệu), tất cả để trống trừ ngày đo mặc định là hôm nay và chiều cao điền sẵn theo lần đo trước.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Nhập các chỉ số và chọn &quot;Lưu&quot;.</td><td>Kiểm tra dữ liệu theo bảng dữ liệu đầu vào.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2"></td><td>Có cân nặng và chiều cao thì tính BMI = cân nặng / (chiều cao tính bằng mét)². Có vòng eo và vòng hông thì tính tỷ lệ eo/hông. Làm tròn 1 và 2 chữ số thập phân. Lưu lần đo kèm người nhập và thời điểm nhập.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2"></td><td>Cập nhật danh sách và biểu đồ, báo &quot;Đã lưu chỉ số&quot;. Nếu Huấn luyện viên nhập thì Học viên thấy lần đo mới trong hồ sơ của mình.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng thay thế (Alternative Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi xem lịch sử, người dùng chọn một lần đo do chính mình nhập trong 24 giờ qua và chọn &quot;Sửa&quot;.</td><td>Mở biểu mẫu với giá trị cũ. Sau khi lưu, tính lại BMI, cập nhật lần đo. Quay lại bước 5 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi xem lịch sử, người dùng chọn một lần đo do chính mình nhập trong 24 giờ qua và chọn &quot;Xóa&quot;, rồi xác nhận.</td><td>Xóa lần đo, cập nhật danh sách và biểu đồ. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi mở &quot;Chỉ số cơ thể&quot;, Học viên chưa có lần đo nào.</td><td>Hiển thị &quot;Chưa có dữ liệu&quot; và nút &quot;Thêm lần đo&quot;. Quay lại bước 2 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Luồng ngoại lệ (Exception Flow)</th></tr>
<tr><th style="text-align:center">STT</th><th colspan="2">Hành động của tác nhân</th><th>Phản hồi của hệ thống</th></tr>
<tr><td style="text-align:center"><b>1</b></td><td colspan="2">Khi mở hồ sơ học viên, Huấn luyện viên không phụ trách lớp của học viên đó, hoặc là Huấn luyện viên dạy thay ngoài ngày dạy.</td><td>Không hiển thị &quot;Chỉ số cơ thể&quot;, API trả 403. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>2</b></td><td colspan="2">Khi xem lịch sử, người dùng muốn sửa hoặc xóa lần đo do người khác nhập, hoặc đã quá 24 giờ.</td><td>Không hiển thị nút &quot;Sửa&quot; và &quot;Xóa&quot; cho lần đo đó. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>3</b></td><td colspan="2">Khi chọn &quot;Thêm lần đo&quot;, Huấn luyện viên không có quyền <code>health.record</code>.</td><td>Nút &quot;Thêm lần đo&quot; bị ẩn, API trả 403. Huấn luyện viên vẫn xem được nếu có <code>health.view</code>. Use case kết thúc.</td></tr>
<tr><td style="text-align:center"><b>4</b></td><td colspan="2">Khi nhập chỉ số, người dùng nhập giá trị ngoài khoảng hợp lệ, hoặc nhập huyết áp tâm trương lớn hơn hoặc bằng tâm thu.</td><td>Báo lỗi tại trường đó, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>5</b></td><td colspan="2">Khi nhập chỉ số, người dùng chọn &quot;Lưu&quot; mà không điền chỉ số nào.</td><td>Báo &quot;Nhập ít nhất một chỉ số&quot;, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><td style="text-align:center"><b>6</b></td><td colspan="2">Khi nhập chỉ số, người dùng chọn ngày đo ở tương lai.</td><td>Báo &quot;Ngày đo không được ở tương lai&quot;, không lưu. Quay lại bước 3 của luồng cơ bản.</td></tr>
<tr><th colspan="4" style="background:#d9d9d9;text-align:left">Quy tắc nghiệp vụ (Business Rules)</th></tr>
<tr><td style="text-align:center">R1</td><td colspan="3">Quản lý được đọc lịch sử chỉ số của học viên bị khóa hoặc chưa kích hoạt theo NFR-21. Quyền ghi không thay đổi.</td></tr>
<tr><td style="text-align:center">R2</td><td colspan="3">Chỉ số được lưu thành lịch sử theo ngày, không ghi đè lần đo cũ (FR-1.23).</td></tr>
<tr><td style="text-align:center">R3</td><td colspan="3">Mọi chỉ số đều không bắt buộc, mỗi lần đo cần ít nhất một chỉ số (FR-1.23).</td></tr>
<tr><td style="text-align:center">R4</td><td colspan="3">BMI và tỷ lệ eo/hông do hệ thống tính, không nhập tay. Thiếu dữ liệu đầu vào thì để trống.</td></tr>
<tr><td style="text-align:center">R5</td><td colspan="3">Nhóm thành phần cơ thể thường lấy từ phiếu kết quả của máy đo (ví dụ InBody). Phương pháp đo được lưu để so sánh các lần đo cho đúng.</td></tr>
<tr><td style="text-align:center">R6</td><td colspan="3">Chỉ Học viên đó, Huấn luyện viên phụ trách (Huấn luyện viên dạy thay chỉ trong ngày dạy) và Quản lý xem được. **Quản lý chỉ có quyền xem (không tạo, sửa hoặc xóa chỉ số cơ thể)**; Lễ tân không xem và không nhập (FR-1.23, NFR-21).</td></tr>
<tr><td style="text-align:center">R7</td><td colspan="3">Chỉ chính người đã nhập bản ghi được sửa hoặc xóa lần đo của mình trong 24 giờ sau khi nhập.</td></tr>
<tr><td style="text-align:center">R8</td><td colspan="3">Nếu Học viên đã đồng ý cho AI, chỉ số gần nhất (cân nặng, chiều cao, BMI, % mỡ, khối lượng cơ, vòng eo) được dùng làm ngữ cảnh gợi ý bài tập. Sinh hiệu không gửi cho AI (FR-5.2, FR-5.7).</td></tr>
</table>

<a id="table-2-106"></a>

*Bảng 2-106: Đặc tả use case UC50 Ghi nhận chỉ số cơ thể*

| STT | Trường dữ liệu | Mô tả | Bắt buộc | Điều kiện hợp lệ | Ví dụ |
|:-:|---|---|:-:|---|---|
| 1 | Ngày đo |  | Có | dd/mm/yyyy, không ở tương lai | 01/12/2026 |
| 2 | Phương pháp đo |  | Không | Cân thông thường, Máy đo thành phần cơ thể (InBody…), Thước dây, Khác | InBody |
| 3 | Cân nặng | kg | Không | 20–300, 1 chữ số thập phân | 62.5 |
| 4 | Chiều cao | cm | Không | 100–250, 1 chữ số thập phân | 165 |
| 5 | % mỡ cơ thể |  | Không | 3–70, 1 chữ số thập phân | 24.5 |
| 6 | Khối lượng cơ xương | kg | Không | 5–100, 1 chữ số thập phân | 26.8 |
| 7 | Mức mỡ nội tạng | Theo thang của máy đo | Không | Số nguyên 1–30 | 6 |
| 8 | Chuyển hóa cơ bản (BMR) | kcal/ngày | Không | Số nguyên 500–5000 | 1350 |
| 9 | Vòng eo | cm | Không | 40–200, 1 chữ số thập phân | 72 |
| 10 | Vòng hông | cm | Không | 50–200, 1 chữ số thập phân | 94 |
| 11 | Vòng ngực | cm | Không | 50–200, 1 chữ số thập phân | 86 |
| 12 | Vòng bắp tay | cm | Không | 10–80, 1 chữ số thập phân | 27 |
| 13 | Vòng đùi | cm | Không | 20–120, 1 chữ số thập phân | 52 |
| 14 | Nhịp tim lúc nghỉ | lần/phút | Không | Số nguyên 30–220 | 68 |
| 15 | Huyết áp tâm thu | mmHg | Không | Số nguyên 60–260, nhập cùng tâm trương | 118 |
| 16 | Huyết áp tâm trương | mmHg | Không | Số nguyên 30–160, nhỏ hơn tâm thu | 76 |
| 17 | Ghi chú |  | Không | Tối đa 500 ký tự | Đo buổi sáng trước khi ăn |

<a id="table-2-107"></a>

*Bảng 2-107: Dữ liệu đầu vào UC50 Ghi nhận chỉ số cơ thể*


<a id="quy-tac"></a>

## 2.7 Quy tắc nghiệp vụ

<a id="sec-2-7-1"></a>

### 2.7.1 Danh sách quy tắc

| Mã | Quy tắc |
|---|---|
| BR-1 | Gói thành viên và lớp là hai sản phẩm **độc lập**. Đăng ký lớp không cần có gói |
| BR-2 | Không trùng giờ học của cùng học viên khi đăng ký, dời, thêm hoặc xếp bù. Tính cả đăng ký lớp miễn phí và chỗ đang giữ còn hạn thanh toán. Loại buổi đã hủy và đơn giữ chỗ đã hết hạn |
| BR-3 | Chỗ trong lớp được giữ từ lúc tạo đơn đến hết hạn đơn. Hết hạn mà chưa trả thì chỗ được nhả |
| BR-4 | Đơn hết hạn sau **15 phút** (mặc định, cấu hình qua `payment.order_expiry_minutes`), không làm mới. Hết hạn thì khách phải đăng ký hoặc mua lại |
| BR-5 | Hủy đăng ký lớp đã thanh toán trước khai giảng: nếu hủy trước mốc cấu hình (`policy.member_cancel_refund_hours`, mặc định **24 giờ**, cho phép cấu hình 0–168 giờ trước buổi đầu tiên) thì chuyển `AWAITING_REFUND` để hoàn 100% thủ công; nếu hủy sát giờ hơn mốc cấu hình thì vẫn nhả ghế nhưng **không hoàn tiền**. Vắng mặt không được bù. Ngoài ra chỉ hoàn tiền khi trung tâm hủy lớp (BR-6), khi đơn ở trạng thái "Chờ đối soát" hoặc khi có giao dịch "Trả trùng" (FR-3.6) |
| BR-6 | Trung tâm hủy lớp thì mỗi Học viên đã thanh toán chọn hoàn tiền hoặc chuyển lớp khác. Lớp mới giá bằng hoặc thấp hơn giá trị đã công nhận: chuyển miễn phí, không hoàn chênh. Giá cao hơn: trả thêm chênh lệch. Quá hạn chọn cấu hình (`class.cancel_choice_deadline_days`, mặc định **7 ngày**, cho phép cấu hình 1–30 ngày) chưa chọn thì Quản lý quyết định. Nếu đăng ký đã chuyển lớp sau đó tiếp tục bị hủy hoặc Học viên hủy trước hạn hoàn tiền (BR-5), giá trị được công nhận để tính chênh lệch chuyển tiếp hoặc hoàn tiền là giá trị nhỏ hơn giữa tổng tiền đã thực nhận trên cả chuỗi chuyển lớp và giá lớp hiện tại (lớp miễn phí 0đ có giá trị công nhận bằng 0, không hoàn) |
| BR-7 | Chỗ trong lớp được nhả khi: đơn chưa trả hết hạn, Học viên tự hủy hoặc nhân viên hủy hộ, giải phóng chỗ giữ của đơn chênh lệch khác, hoặc trung tâm hủy lớp. Ngoài ra Quản lý có thể tăng sức chứa bằng cách tăng sĩ số lớp. Chỗ trống chỉ mở lại cho bất kỳ ai đăng ký trước khi lớp vẫn ở trạng thái `Mở đăng ký` và thỏa điều kiện (hủy cả lớp không mở lại đăng ký) |
| BR-8 | Biên nhận đã phát hành không sửa, không xóa |
| BR-9 | Mỗi Học viên chỉ có **một lớp của cùng một môn** ở trạng thái đang học hoặc sắp học. Khác môn thì học song song được |
| BR-10 | Khi **mua** gói, tổng thời hạn gói còn lại (kể cả gói nối tiếp) không vượt trần do Quản lý cấu hình từ 30 đến 730 ngày, mặc định **180 ngày** (UC41). Cộng bù ngày (FR-1.16) không bị giới hạn này |
| BR-11 | Không có ví hay số dư. Mỗi khoản thanh toán gắn với đúng một đơn |
| BR-12 | Điểm danh và kết quả buổi học bị **chốt** sau 23:59 ngày diễn ra buổi. Học viên chưa được đánh dấu tính là Vắng. Sau hạn chốt chỉ Quản lý sửa |
| BR-13 | Lượt vào chỉ để ghi nhận và thống kê, không chặn ai, không ảnh hưởng gói |
| BR-14 | Sĩ số tối đa của lớp không vượt sức chứa phòng của từng buổi, kể cả khi thay đổi sát giờ |
| BR-15 | Phòng phải phù hợp với môn của khóa, kể cả khi thay đổi sát giờ |

<a id="table-2-108"></a>

*Bảng 2-108: Danh sách quy tắc nghiệp vụ*

<a id="gio-quy-dinh"></a>

### 2.7.2 Giờ quy định cho thao tác của Quản lý

| Thao tác | Quy định mặc định |
|---|---|
| Hủy cả lớp | Lớp chưa khai giảng và còn ít nhất **48 giờ** trước buổi đầu |
| Hủy một buổi | Còn ít nhất **12 giờ** trước khi buổi bắt đầu |
| Đổi giờ hoặc đổi phòng một buổi | Còn ít nhất **12 giờ** trước khi buổi bắt đầu |
| Đổi Huấn luyện viên, gán dạy thay | Không giới hạn, vì học viên không mất buổi |
| Đặt chặn phòng | Không giới hạn. Nếu trùng buổi đã có thì áp quy định hủy hoặc đổi buổi ở trên |
| Lớp đã khai giảng | Không hủy cả lớp, chỉ hủy hoặc đổi từng buổi |
| Ngoại lệ khẩn cấp | Manager nhập lý do 5–500 ký tự để vượt mốc báo trước khi hủy lớp chưa khai giảng (UC32, mặc định 48 giờ) hoặc thay đổi từng buổi (UC25, UC26, UC30, mặc định 12 giờ). Mọi ràng buộc khác giữ nguyên. Ghi nhật ký và thông báo ngay |

<a id="table-2-109"></a>

*Bảng 2-109: Giờ quy định cho thao tác của Quản lý*

<a id="phan-quyen"></a>

## 2.8 Phân quyền

<a id="sec-2-8-1"></a>

### 2.8.1 Cơ chế

Hệ thống phân quyền theo **quyền chi tiết gắn với vai trò** (RBAC dựa trên quyền). Bốn vai trò là cố định, mỗi tài khoản có đúng một vai trò.

1. **Quản lý** có mọi quyền và bị khóa, không chỉnh được. Như vậy không ai tự khóa mình.
2. **Quyền của Học viên** cố định, không cấu hình. Đó đều là quyền tự phục vụ.
3. Quản lý chỉ cấu hình quyền cho **Huấn luyện viên và Lễ tân**. Mỗi quyền khai báo sẵn những vai trò được phép nhận nó. Quyền không hợp với một vai trò thì không hiện ở cột của vai trò đó, nên không thể cấp sai.
4. **Quyền lõi** luôn bật, không tắt được, để vai trò đó vẫn làm được việc chính.
5. **Quyền phụ thuộc:** bật quyền con thì tự bật quyền cha, tắt quyền cha thì tự tắt quyền con.
6. **Phạm vi** (lớp mình, của mình, trong hạn chốt) là quy tắc nghiệp vụ, được kiểm tra trong mã nguồn, không nằm trong cấu hình quyền.
7. Đổi quyền có hiệu lực ngay, được ghi nhật ký, có nút "Khôi phục mặc định".
8. Không tạo vai trò mới, không cấp quyền riêng cho từng người.

<a id="sec-2-8-2"></a>

### 2.8.2 Quyền cố định

| Vai trò | Quyền |
|---|---|
| Khách | Xem khóa học, lớp đang mở, gói thành viên, hồ sơ Huấn luyện viên, giờ mở cửa. Đăng ký tài khoản |
| Học viên | Tự đăng ký, sửa hồ sơ, đổi Email, đổi mật khẩu, mua gói, đăng ký và hủy lớp, thanh toán QR. Xem lịch, kế hoạch, kết quả, nhận xét, tin của Huấn luyện viên, biên nhận của mình. Đánh giá lớp đã học. Tạo phiếu hỗ trợ |
| Mọi vai trò đã đăng nhập | Xem thông tin công khai, phòng và thiết bị của phòng |
| Huấn luyện viên (phạm vi) | Chỉ làm việc trên lớp mình phụ trách và buổi mình dạy thay. Luôn xem được lịch dạy và danh sách học viên lớp mình |

<a id="table-2-110"></a>

*Bảng 2-110: Quyền cố định theo vai trò*

<a id="sec-2-8-3"></a>

### 2.8.3 Việc chỉ Quản lý làm

- Tạo, khóa tài khoản nhân sự. Phân quyền. Cấu hình hệ thống.
- Quản lý môn, khóa học, lớp, giá, lịch, phòng, thiết bị, chặn phòng, ngày nghỉ, giờ mở cửa, danh mục gói.
- Đổi Huấn luyện viên và gán dạy thay. Sửa điểm danh và kết quả sau hạn chốt. Sửa hồ sơ Huấn luyện viên và tải ảnh hồ sơ Huấn luyện viên.
- Xem nhật ký, đánh giá chi tiết, hoạt động đào tạo của mọi lớp, báo cáo đầy đủ.

<a id="danh-muc-quyen"></a>

### 2.8.4 Danh mục quyền cấu hình được

C = Huấn luyện viên, L = Lễ tân. Cột "Áp cho" là những vai trò được phép nhận quyền. "Lõi" là quyền luôn bật. Khi một quyền bị tắt, nút tương ứng bị ẩn trên giao diện và API trả mã lỗi 403.

| Nhóm | Mã quyền | Quyền | Áp cho | Mặc định |
|---|---|---|:-:|:-:|
| Thành viên | `member.view` | Tra cứu, xem thông tin thành viên | L | Lõi |
| | `member.register` | Đăng ký tài khoản hộ | L | Bật |
| | `member.edit` | Sửa hồ sơ Học viên | L | Tắt |
| | `member.lock` | Khóa hoặc mở khóa Học viên | L | Tắt |
| | `member.change_email` | Đổi Email hộ | L | Bật |
| | `checkin.create` | Ghi nhận lượt vào | L | Bật |
| Gói | `membership.sell` | Bán gói hộ | L | Bật |
| | `membership.adjust` | Cộng bù ngày gói | L | Tắt |
| Lớp | `enrollment.create` | Đăng ký lớp hộ | L | Bật |
| | `enrollment.cancel` | Hủy đăng ký hộ | L | Bật |
| | `schedule.view_all` | Xem lịch toàn trung tâm (HLV luôn chỉ xem lịch của chính mình) | L | Bật |
| | `class.roster_all` | Xem danh sách học viên mọi lớp | L | Bật |
| Thanh toán | `payment.cash` | Thu tiền mặt | L | Bật |
| | `payment.qr` | Tạo QR tại quầy | L | Bật |
| | `receipt.print` | In hoặc xuất biên nhận | L | Bật |
| | `receipt.void` | Hủy hoặc điều chỉnh biên nhận (cần `receipt.print`) | L | Tắt |
| | `payment.resolve` | Xử lý đơn "Chờ đối soát" | L | Bật |
| | `refund.record` | Ghi nhận hoàn tiền | L | Tắt |
| Đào tạo | `attendance.own` | Điểm danh, ghi kết quả lớp mình | C | Lõi |
| | `attendance.on_behalf` | Điểm danh hộ | L | Bật |
| | `plan.manage` | Lập kế hoạch tập | C | Lõi |
| | `progress.note` | Viết nhận xét tiến độ | C | Bật |
| | `injury.view` | Xem ghi chú chấn thương | C | Bật |
| | `health.view` | Xem khai báo sức khỏe và chỉ số cơ thể | C | Bật |
| | `health.record` | Nhập chỉ số cơ thể cho học viên (cần `health.view`) | C | Bật |
| | `message.send` | Gửi thông báo, bài tập về nhà | C | Bật |
| | `message.email` | Gửi kèm email (đã gỡ khỏi phạm vi C07; tin nhắn lớp chỉ gửi qua ứng dụng) | C | Tắt |
| | `ai.recommend` | Dùng AI gợi ý bài tập | C | Bật |
| | `review.view_own` | Xem điểm đánh giá trung bình của mình | C | Bật |
| Hỗ trợ | `ticket.facility` | Báo hỏng thiết bị | C, L | Bật |
| | `ticket.handle` | Xử lý phiếu hỗ trợ | L | Bật |
| Báo cáo | `report.cash_own` | Xem tiền mặt mình thu trong ngày | L | Bật |
| | `report.revenue` | Xem báo cáo doanh thu | L | Tắt |
| | `report.class` | Xem báo cáo lớp và điểm danh | C, L | Tắt |

<a id="table-2-111"></a>

*Bảng 2-111: Danh mục quyền cấu hình được*

<a id="vong-doi"></a>

## 2.9 Vòng đời trạng thái

| Đối tượng | Trạng thái và chuyển tiếp |
|---|---|
| Tài khoản | `Chưa kích hoạt → Hoạt động ⇄ Đã khóa` |
| Gói của Học viên | `Chờ thanh toán → Đang hiệu lực → Hết hạn`. Gói nối tiếp: `Chờ thanh toán → Chờ hiệu lực → Đang hiệu lực → Hết hạn`. Đơn hết hạn hoặc bị hủy: `Chờ thanh toán → Đã hủy`. Tiền về trễ (FR-3.6): `Đã hủy → Đang hiệu lực` hoặc `Đã hủy → Chờ hiệu lực` |
| Khóa học | `Hoạt động ⇄ Ngừng mở` |
| Lớp | `Nháp → Mở đăng ký → Đang diễn ra → Kết thúc`, hoặc `Mở đăng ký → Đã hủy`. Lớp `Nháp` xóa được |
| Buổi học | Đã lên lịch → Hoàn thành hoặc Đã hủy. Loại buổi độc lập với trạng thái. Dời giữ nguyên buổi. Hủy và xếp bù giữ lịch sử buổi đã hủy, tạo buổi mới liên kết và tính lại ngày lớp trong cùng giao dịch |
| Đăng ký lớp | Lớp có phí: `Chờ thanh toán → Đã đăng ký`, hoặc `Chờ thanh toán → Hết hạn`, hoặc `→ Đã hủy` (Học viên hủy đơn chưa trả). Lớp miễn phí (0đ): tạo thẳng `Đã đăng ký` không qua đơn thanh toán. Hủy trước khai giảng: sát giờ hơn mốc cấu hình `policy.member_cancel_refund_hours` (mặc định 24 giờ) hoặc lớp miễn phí 0đ chuyển `Đã đăng ký → Đã hủy` (không hoàn tiền); trước mốc cấu hình với lớp có phí chuyển `Đã đăng ký → Chờ hoàn tiền → Đã hoàn`. Tiền về trễ cho đơn hết hạn chỉ khôi phục `Hết hạn → Đã đăng ký` khi số tiền khớp và thỏa toàn bộ điều kiện FR-3.6(a) (đăng ký `Đã hủy` không được khôi phục). Khi trung tâm hủy lớp: lớp miễn phí chuyển `Đã đăng ký → Đã hủy` (không hoàn); lớp có phí chuyển `Đã đăng ký → Chờ chọn → Đã chuyển lớp` hoặc `Chờ chọn → Chờ hoàn tiền → Đã hoàn`. Quá thời hạn chọn cấu hình (`class.cancel_choice_deadline_days`, mặc định 7 ngày): `Chờ chọn → Chờ xử lý`, sau đó Quản lý quyết định: `Chờ xử lý → Chờ hoàn tiền` hoặc `Chờ xử lý → Đã chuyển lớp` |
| Đơn thanh toán | `Chờ thanh toán → Đã thanh toán`, hoặc `→ Hết hạn`, hoặc `→ Đã hủy`. Tiền về trễ: `Hết hạn → Đã thanh toán` (đơn gói thành viên, hoặc đơn lớp thỏa toàn bộ điều kiện FR-3.6(a), với đơn chênh lệch còn yêu cầu đăng ký nguồn đang `Chờ chọn`/`Chờ xử lý`) hoặc `Hết hạn → Chờ đối soát → Đã xử lý` (khi không đủ điều kiện). Số tiền nhận không khớp đơn: `Chờ thanh toán → Chờ đối soát`. Tiền về cho đơn đã hủy: `Đã hủy → Chờ đối soát` (đăng ký đã hủy giữ nguyên `Đã hủy`). Mục cần xử lý được giải quyết: `Chờ đối soát → Đã xử lý` (chấp nhận, chuyển lớp hoặc hoàn tiền). Giao dịch trả trùng không đổi trạng thái đơn, chỉ đánh dấu giao dịch "Trả trùng" |
| Phòng | `Hoạt động ⇄ Ngừng sử dụng` |
| Chặn phòng | `Có hiệu lực → Đã hủy` |
| Phiếu hỗ trợ | `Mới → Đang xử lý → Đã xong` (cho phép `Mới → Đã xong` trực tiếp khi đã có ít nhất một phản hồi) |
| Gợi ý AI | `Đang xử lý → Xong`, hoặc `Đang xử lý → Lỗi` |

<a id="table-2-112"></a>

*Bảng 2-112: Vòng đời trạng thái*

> **[Chỗ chèn hình]** Biểu đồ trạng thái cho Lớp, Đăng ký lớp, Đơn thanh toán (nếu cần).

<a id="figure-2-14"></a>

*Hình 2-14: Biểu đồ trạng thái lớp, đăng ký và đơn thanh toán*

<a id="thong-bao"></a>

## 2.10 Thông báo

| Sự kiện | Người nhận | Kênh |
|---|---|---|
| Mã OTP (đăng ký, kích hoạt, quên mật khẩu, đổi Email) | Người dùng | Email |
| Hướng dẫn kích hoạt tài khoản do Lễ tân tạo | Học viên | Email |
| Thanh toán thành công, biên nhận | Học viên | Email, ứng dụng |
| Đăng ký lớp miễn phí thành công | Học viên | Ứng dụng |
| Gói sắp hết hạn (trước 7 ngày) | Học viên | Email, ứng dụng |
| Được cộng bù ngày gói | Học viên | Ứng dụng |
| Nhắc buổi học sắp tới (trước 2 giờ) | Học viên | Ứng dụng |
| Thêm, đổi hoặc hủy buổi, hủy lớp, đổi Huấn luyện viên, dạy thay. Khi dời buổi, thông báo lịch cũ, lịch mới, địa điểm và lý do nếu có. Không gửi ghi chú nội bộ của phòng | Học viên, Huấn luyện viên liên quan | Email, ứng dụng |
| Kế hoạch tập mới hoặc được cập nhật, nhận xét mới | Học viên | Ứng dụng |
| Thông báo, bài tập về nhà của Huấn luyện viên | Học viên | Ứng dụng |
| Mời đánh giá lớp khi kết thúc | Học viên | Ứng dụng |
| Phiếu hỗ trợ mới được tạo | Quản lý, Lễ tân (và Học viên nếu được tạo hộ) | Ứng dụng |
| Phiếu hỗ trợ được phản hồi hoặc đổi trạng thái | Người tạo phiếu | Ứng dụng |
| Lớp chưa đủ sĩ số tối thiểu | Quản lý | Ứng dụng |
| Có đơn "Chờ đối soát" | Quản lý, Lễ tân | Ứng dụng |
| Gợi ý AI đã xong hoặc lỗi | Huấn luyện viên | Ứng dụng |

<a id="table-2-113"></a>

*Bảng 2-113: Danh sách thông báo*

Mọi tài khoản đều có Email bắt buộc nên OTP, hướng dẫn kích hoạt và thông báo ngoài ứng dụng đều gửi qua Email (không dùng SMS).

<a id="nhat-ky"></a>

## 2.11 Nhật ký thao tác

Nhật ký lưu: người thao tác, thời điểm, loại thao tác, đối tượng, giá trị cũ và giá trị mới, lý do (nếu có). Nhật ký chỉ được thêm, không sửa, không xóa. Chỉ Quản lý xem.

| Nhóm | Thao tác được ghi |
|---|---|
| Tài khoản | Tạo, khóa, mở khóa tài khoản nhân sự. Lễ tân đăng ký hộ, khóa, mở khóa tài khoản Học viên (Học viên tự đăng ký không ghi). Sửa hồ sơ Học viên. Đổi Email. Đặt lại mật khẩu nhân sự. Tạm khóa đăng nhập do sai mật khẩu |
| Phân quyền, cấu hình | Đổi quyền của vai trò, khôi phục mặc định. Đổi giá trị cấu hình |
| Danh mục, lớp, lịch | Thêm, sửa, ngừng, mở lại hoặc xóa: môn học, khóa học, phòng, thiết bị, gói thành viên, ngày nghỉ, chặn phòng, lớp (kể cả xóa lớp Nháp, mở đăng ký, tăng sĩ số). Hủy lớp hoặc buổi (kèm cờ khẩn cấp và lý do). Đổi giờ, đổi phòng, dời buổi. Đổi Huấn luyện viên, gán dạy thay |
| Thanh toán | Thu tiền mặt. Xử lý đơn "Chờ đối soát". Ghi nhận hoàn tiền. Hủy hoặc điều chỉnh biên nhận. Cộng bù ngày gói. Đăng ký hoặc hủy hộ do Lễ tân hoặc Quản lý thực hiện (ghi rõ người thao tác và học viên được hỗ trợ) |
| Đào tạo | Sửa điểm danh hoặc kết quả sau hạn chốt |
| AI | Tạo gợi ý AI (`AI_RECOMMENDATION_CREATED`) và áp dụng gợi ý AI vào kế hoạch (`AI_RECOMMENDATION_APPLIED`), không lưu PII |

<a id="table-2-114"></a>

*Bảng 2-114: Phạm vi nhật ký thao tác*

<a id="tac-vu-tu-dong"></a>

## 2.12 Tác vụ tự động

Bộ lập lịch chạy các tác vụ sau. Tần suất là giá trị đề xuất cho thiết kế.

| Tác vụ | Tần suất | Kết quả |
|---|---|---|
| Hết hạn đơn & hủy QR | Mỗi phút | Đơn quá hạn chuyển `Hết hạn`, hủy QR phía payOS (tác vụ riêng `cancel-expired-order-qr`), nhả chỗ |
| Đối soát thanh toán | 5 phút (cấu hình được) | Hỏi lại dịch vụ thanh toán cho các đơn quá hạn chưa nhận webhook |
| Chuyển trạng thái lớp và buổi | Mỗi phút | Đóng đăng ký khi buổi đầu bắt đầu. Lớp sang `Đang diễn ra`, `Kết thúc`. Buổi sang `Hoàn thành` khi kết thúc |
| Chốt điểm danh | Mỗi phút (theo giờ chốt) | Khi quá `training.attendance_cutoff_time` (mặc định 23:59 ngày diễn ra buổi), học viên chưa đánh dấu được tính là Vắng, khóa sửa với Huấn luyện viên và Lễ tân |
| Kích hoạt và hết hạn gói | Hằng ngày, 00:05 | Gói `Chờ hiệu lực` đến ngày bắt đầu chuyển `Đang hiệu lực`. Gói quá ngày hết hạn chuyển `Hết hạn` |
| Nhắc gói sắp hết hạn | Hằng ngày, 08:00 | Gửi nhắc cho gói còn trong ngưỡng cấu hình (`membership.expiry_reminder_days`, mặc định 7 ngày) và chưa có gói nối tiếp |
| Nhắc buổi học | 5 phút | Gửi nhắc cho các buổi bắt đầu sau khoảng cấu hình (`class.session_reminder_hours`, mặc định 2 giờ) |
| Cảnh báo thiếu sĩ số | Mỗi giờ | Cảnh báo Quản lý cho lớp còn trong ngưỡng cấu hình (`class.min_capacity_warning_hours`, mặc định 48 giờ) trước buổi đầu mà chưa đủ sĩ số tối thiểu |
| Mời và đóng đánh giá | Hằng ngày | Mời đánh giá lớp vừa kết thúc. Đóng đánh giá sau thời hạn cấu hình (`training.review_window_days`, mặc định 14 ngày) |
| Hạn chọn phương án khi lớp bị hủy | Hằng ngày | Đăng ký `Chờ chọn` quá thời hạn cấu hình (`class.cancel_choice_deadline_days`, mặc định 7 ngày) chuyển `Chờ xử lý` |
| Gửi thông báo | Liên tục | Gửi email theo hàng đợi, thử lại khi lỗi |

<a id="table-2-115"></a>

*Bảng 2-115: Danh sách tác vụ tự động*

<a id="phi-chuc-nang"></a>

# 3 Các yêu cầu phi chức năng

<a id="sec-3-1"></a>

## 3.1 Giao diện người dùng

| Mã | Yêu cầu |
|---|---|
| NFR-8 | Giao diện dùng tiếng Việt. Ngày theo định dạng dd/mm/yyyy, tiền theo VND có dấu chấm phân cách hàng nghìn, giờ theo giờ Việt Nam |
| NFR-9 | Giao diện của Khách và Học viên dùng tốt trên điện thoại (màn hình rộng từ 360 px) và máy tính. Giao diện của Lễ tân, Huấn luyện viên, Quản lý tối ưu cho máy tính, vẫn dùng được trên máy tính bảng |
| NFR-10 | Giao diện quản trị (Lễ tân, Huấn luyện viên, Quản lý) dùng bố cục thanh menu bên trái, mỗi mục ứng với một nhóm chức năng mà vai trò và quyền cho phép. Chức năng không có quyền thì không hiển thị |
| NFR-11 | Lỗi nhập liệu hiển thị ngay tại trường bị lỗi. Thao tác không hoàn tác được (hủy lớp, hủy đăng ký đã trả, khóa tài khoản, hủy biên nhận) phải có bước xác nhận |
| NFR-12 | Màn hình thanh toán QR hiển thị đồng hồ đếm ngược, tự cập nhật khi thanh toán thành công mà người dùng không phải tải lại trang |

<a id="table-3-1"></a>

*Bảng 3-1: Yêu cầu về giao diện người dùng*

<a id="sec-3-2"></a>

## 3.2 Bảo mật

| Mã | Yêu cầu |
|---|---|
| NFR-1 | Mật khẩu được băm bằng thuật toán chuyên dụng cho mật khẩu, không lưu dạng đọc được. Phân quyền theo quyền chi tiết gắn với vai trò (mục <a href="#phan-quyen">2.8</a>). Mỗi người chỉ thấy dữ liệu được phép: Huấn luyện viên chỉ thấy lớp mình, Học viên chỉ thấy dữ liệu của mình |
| NFR-13 | Mọi giao tiếp giữa trình duyệt, ứng dụng và máy chủ dùng HTTPS |
| NFR-14 | Phiên đăng nhập có thời hạn và thu hồi được (đăng xuất, đổi mật khẩu, khóa tài khoản, đổi Email) |
| NFR-15 | Giới hạn tần suất cho đăng nhập, gửi OTP và webhook để chống dò mật khẩu và gửi OTP hàng loạt |
| NFR-16 | Mọi kiểm tra quyền và phạm vi được thực hiện ở máy chủ. Ẩn nút trên giao diện chỉ để thuận tiện, không thay cho kiểm tra quyền |

<a id="table-3-2"></a>

*Bảng 3-2: Yêu cầu về bảo mật*

<a id="sec-3-3"></a>

## 3.3 Toàn vẹn dữ liệu và độ tin cậy

| Mã | Yêu cầu |
|---|---|
| NFR-2 | Đăng ký đồng thời không vượt sĩ số. Chống trùng phòng và trùng Huấn luyện viên ở mức cơ sở dữ liệu. Webhook thanh toán xử lý idempotent |
| NFR-3 | Nhật ký thao tác không sửa, không xóa được |
| NFR-17 | Số tiền lưu dạng số nguyên VND. Thời điểm lưu ở dạng UTC |
| NFR-18 | Lỗi khi gửi email không làm hỏng nghiệp vụ chính: thông báo được xếp hàng và gửi lại |

<a id="table-3-3"></a>

*Bảng 3-3: Yêu cầu về toàn vẹn dữ liệu và độ tin cậy*

<a id="sec-3-4"></a>

## 3.4 Hiệu năng

| Mã | Yêu cầu |
|---|---|
| NFR-19 | Với 50 người dùng đồng thời trong môi trường demo, 95% yêu cầu thông thường phản hồi dưới 2 giây |
| NFR-20 | Trong vòng 10 giây kể từ khi nhận webhook hợp lệ của giao dịch mới đủ điều kiện hoàn tất, đơn được cập nhật sang "Đã thanh toán" (webhook gửi lại cùng giao dịch không tạo thêm khoản thu; giao dịch mới trả trùng xử lý theo FR-3.6(c)) |

<a id="table-3-4"></a>

*Bảng 3-4: Yêu cầu về hiệu năng*

<a id="sec-3-5"></a>

## 3.5 Quyền riêng tư

| Mã | Yêu cầu |
|---|---|
| NFR-4 | Dữ liệu gửi cho AI được ẩn danh (không tên, SĐT, email) và chỉ dùng khi Học viên đã đồng ý |
| NFR-21 | Ghi chú chấn thương, khai báo sức khỏe và chỉ số cơ thể chỉ Học viên đó, Huấn luyện viên phụ trách (Huấn luyện viên dạy thay chỉ trong ngày dạy) và Quản lý xem được |
| NFR-22 | Hệ thống chỉ thu thập thông tin sức khỏe gồm mục tiêu tập luyện, ghi chú chấn thương, khai báo bệnh lý nền và chỉ số cơ thể, do Học viên hoặc Huấn luyện viên phụ trách nhập |

<a id="table-3-5"></a>

*Bảng 3-5: Yêu cầu về quyền riêng tư*

<a id="sec-3-6"></a>

## 3.6 Tích hợp và cấu hình

| Mã | Yêu cầu |
|---|---|
| NFR-5 | Thanh toán, email và AI được tích hợp qua giao diện lập trình riêng, mỗi loại có bản giả lập để phát triển và kiểm thử. Thay nhà cung cấp không phải sửa nghiệp vụ |
| NFR-6 | Các giá trị ở Phụ lục B đổi được trong hệ thống mà không cần sửa mã nguồn |

<a id="table-3-6"></a>

*Bảng 3-6: Yêu cầu về tích hợp và cấu hình*

<a id="sec-3-7"></a>

## 3.7 Ràng buộc

| Mã | Ràng buộc |
|---|---|
| NFR-7 | Phát triển cục bộ dùng Docker Compose cho PostgreSQL 17 (`compose.yaml`), còn Backend (.NET 10) và Frontend (Vite) chạy trực tiếp; triển khai production dạng single-container trên Railway (kèm volume bền vững cho ảnh tải lên & khóa DataProtection). Webhook payOS thật dùng địa chỉ HTTPS công khai |
| NFR-23 | Backend: ASP.NET Core 10 (.NET 10) Web API, EF Core, PostgreSQL 17, Hangfire, ClosedXML/QuestPDF. Frontend: React 19 + TypeScript + Vite + Tailwind CSS v4 giao tiếp qua REST API |
| NFR-24 | Người dùng cần thiết bị có kết nối Internet và trình duyệt hiện đại (Chrome, Edge, Firefox, Safari, hai phiên bản mới nhất). Thanh toán QR cần ứng dụng ngân hàng hỗ trợ VietQR |
| NFR-25 | Hệ thống phục vụ một trung tâm, một múi giờ (UTC+7), một đơn vị tiền tệ (VND) |

<a id="table-3-7"></a>

*Bảng 3-7: Ràng buộc*

<a id="phu-luc-a"></a>

# Phụ lục A – Ma trận truy vết đề bài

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
| Học viên | Nhận thông báo về lịch học, thay đổi lịch, thời hạn gói | FR-1.13 (nhắc hạn gói), FR-2.17 (nhắc buổi học), mục <a href="#thong-bao">2.10</a> (thay đổi lịch) | — |
| Lễ tân | Tìm kiếm và xem thông tin thành viên | FR-1.11 | UC10 |
| Lễ tân | Đăng ký thành viên mới tại quầy | FR-1.2 | UC09 |
| Lễ tân | Quản lý đăng ký, gia hạn gói thành viên | FR-1.10, FR-1.12, FR-1.16 | UC15, UC16 |
| Lễ tân | Kiểm tra trạng thái và thời hạn gói | FR-1.11 | UC10 |
| Lễ tân | Điểm danh thành viên khi đến trung tâm | FR-1.17 (ghi nhận lượt vào trung tâm), FR-4.1 (điểm danh hộ buổi học) | UC10, UC42 |
| Lễ tân | Đăng ký lớp hoặc hỗ trợ hủy lớp cho thành viên | FR-2.11, FR-2.12 | UC27, UC28 |
| Lễ tân | Ghi nhận thanh toán và in, xuất hóa đơn | FR-3.3, FR-3.7, FR-3.8 | UC36, UC38 |
| Lễ tân | Tiếp nhận và ghi nhận yêu cầu hỗ trợ | FR-1.14 | UC17 |

<a id="table-A-1"></a>

*Bảng A-1: Ma trận truy vết đề bài*

Ghi chú: đề bài dùng chữ "hóa đơn". Trong tài liệu này là "biên nhận thanh toán", vì hệ thống không phát hành hóa đơn điện tử theo Nghị định 123/2020/NĐ-CP. Đề bài dùng chữ "trình độ". Trong tài liệu này là cấp độ của khóa học, vì hệ thống không theo dõi trình độ từng học viên.

<a id="phu-luc-b"></a>

# Phụ lục B – Danh mục cấu hình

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
| Giờ quy định | Hủy cả lớp trước buổi đầu | 48 giờ | mục <a href="#gio-quy-dinh">2.7.2</a> |
| Giờ quy định | Hủy, đổi giờ, đổi phòng một buổi trước khi bắt đầu | 12 giờ | mục <a href="#gio-quy-dinh">2.7.2</a> |
| Giờ quy định | Số giờ tối thiểu trước buổi đầu để hủy lớp đã thanh toán được hoàn 100% (`policy.member_cancel_refund_hours`) | 24 giờ | BR-5, FR-2.12 |
| Đào tạo | Giờ chốt điểm danh và kết quả | 23:59 ngày diễn ra buổi | BR-12 |
| Đào tạo | Thời gian mở đánh giá lớp | 14 ngày | FR-4.12 |
| Đào tạo | Số lượt đánh giá tối thiểu để hiện điểm Huấn luyện viên | 3 | FR-1.19 |
| AI | Bật hoặc tắt chức năng gợi ý AI toàn trung tâm (`ai.enabled`) | `true` (Bật) | FR-5.6 |
| AI | Số lần gợi ý tối đa mỗi Huấn luyện viên mỗi ngày (`ai.daily_limit_per_coach`) | 20 lượt/ngày | FR-5.6 |
| AI | Tổng số lần gợi ý tối đa toàn trung tâm mỗi ngày (`ai.daily_limit_global`) | 100 lượt/ngày | FR-5.6 |
| Trung tâm | Giờ mở cửa theo thứ trong tuần (`center.opening_hours`) | 06:00–21:00 (T2–CN, ISO 8601) | FR-2.9 |

<a id="table-B-1"></a>

*Bảng B-1: Danh mục cấu hình*

<a id="phu-luc-c"></a>

# Phụ lục C – Dữ liệu chính

Danh sách thực thể ở mức nghiệp vụ. ERD chi tiết (43 bảng, 7 phân hệ, cột, khóa, ràng buộc) ở thư mục phiên bản mới nhất trong `docs/db/` (hiện là `docs/db/v1.6-2026-12-15/scms.dbml`), mở bằng dbdiagram.io.

| Nhóm | Thực thể | Mô tả |
|---|---|---|
| Tài khoản và phân quyền | `User`, `MemberProfile`, `CoachProfile` | Tài khoản, hồ sơ Học viên (kèm khai báo sức khỏe), hồ sơ Huấn luyện viên |
| | `Role`, `Permission`, `RolePermission` | Vai trò, danh mục quyền (vai trò được phép, quyền lõi, quyền cha), quyền đang bật |
| | `OtpCode`, `RefreshToken` | Mã OTP, phiên đăng nhập |
| Danh mục | `Sport`, `Course`, `CoachSport` | Môn học, khóa học và danh sách môn dạy thay được gán cho từng Huấn luyện viên |
| | `Room`, `RoomSport`, `Equipment`, `RoomEquipment` | Phòng (kèm danh sách ảnh), môn phù hợp của phòng, danh mục thiết bị, thiết bị theo phòng |
| Lịch | `Class`, `Session` | Lớp, buổi thường, bổ sung hoặc học bù. Buổi học bù tham chiếu buổi gốc đã hủy |
| | `RoomClosure`, `HolidayClosure` | Chặn phòng, ngày nghỉ. Giờ mở cửa lưu trong `SystemSetting` |
| Đăng ký | `Enrollment` | Đăng ký lớp |
| Gói và lượt vào | `MembershipPlan`, `Membership`, `MembershipAdjustment`, `CheckIn` | Danh mục gói, gói của Học viên, cộng bù ngày, lượt vào |
| Thanh toán | `Order`, `Payment`, `Invoice`, `RefundRecord` | Đơn, giao dịch, biên nhận, ghi nhận hoàn tiền |
| Đào tạo | `Attendance`, `SessionResult`, `BodyMeasurement` | Điểm danh, kết quả buổi (kèm các chỉ số), lịch sử chỉ số cơ thể |
| | `TrainingPlan`, `TrainingPlanVersion`, `ProgressNote` | Kế hoạch tập và phiên bản, nhận xét tiến độ |
| | `CoachMessage`, `CoachMessageRecipient`, `ClassReview` | Tin của Huấn luyện viên và người nhận, đánh giá lớp |
| AI | `AIRecommendation` | Lần gợi ý, ngữ cảnh đã ẩn danh, kết quả, trạng thái |
| Hỗ trợ | `SupportTicket`, `SupportTicketReply` | Phiếu hỗ trợ và phản hồi |
| Hệ thống | `Notification`, `AuditLog`, `SystemSetting` | Thông báo trong ứng dụng, nhật ký, cấu hình (gửi email kèm thử lại chạy qua Hangfire) |

<a id="table-C-1"></a>

*Bảng C-1: Danh sách thực thể chính*

<a id="phu-luc-d"></a>

# Phụ lục D – Câu hỏi còn mở

| STT | Nội dung | Ghi chú |
|:-:|---|---|
| 1 | Nhà cung cấp VietQR có webhook | **Đã chốt & triển khai:** **payOS** (`PayOsGateway`, tạo/hủy QR, tra cứu đối soát và xác thực webhook HMAC-SHA256; có `FakePayOsGateway` khi kiểm thử) |
| 2 | Nhà cung cấp Email SMTP/API gửi OTP thật | **Đã chốt & triển khai:** **Resend HTTP API** (`ResendEmailSender`, dùng trên Railway) và **MailKit SMTP** (`SmtpEmailSender`), kèm chế độ `Pickup` / `Disabled` khi phát triển/kiểm thử, thử lại qua Hangfire |
| 3 | Nhà cung cấp và khóa API của LLM | **Đã chốt & triển khai:** **Gemini API** (`gemini-3.5-flash-lite` + File Search Store với **13 giáo trình PDF chính thống**); có `MockAiClient` dự phòng |
| 4 | Biểu đồ use case, biểu đồ hoạt động, biểu đồ trạng thái | Đang để chỗ trống, nhóm bổ sung sau |
| 5 | Các giả định thiết kế ở Phụ lục E | Cần nhóm duyệt. Giả định nào bị bác thì sửa use case tương ứng |

<a id="table-D-1"></a>

*Bảng D-1: Câu hỏi còn mở*

<a id="phu-luc-e"></a>

# Phụ lục E – Giả định thiết kế

Các chi tiết dưới đây SRS chưa quy định, được chọn khi đặc tả use case để mỗi use case đủ rõ cho thiết kế và kiểm thử. Mỗi giả định cần nhóm xác nhận. Giả định bị bác thì sửa use case tương ứng.

| STT | Use case | Giả định |
|:-:|---|---|
| 1 | UC01 | PAR-Q+ nằm sau xác minh OTP, trước đặt mật khẩu. Bỏ qua sẽ xóa bản nháp. Dùng cùng quy tắc và dữ liệu hồ sơ UC07. |
| 2 | UC01, UC08 | Khi tạo tài khoản hoặc cập nhật Email, hệ thống kiểm tra lại Email chưa được dùng (không phân biệt hoa thường), vì trong lúc chờ OTP có thể có người khác đăng ký địa chỉ đó. |
| 3 | UC02 | Nhập Email chưa có tài khoản thì báo "Email chưa được đăng ký" và chuyển sang UC01 với Email điền sẵn. |
| 4 | UC02 | Tài khoản đã kích hoạt thì báo "Tài khoản đã được kích hoạt" kèm liên kết "Đăng nhập" và "Quên mật khẩu". |
| 5 | UC02 | Kích hoạt xong thì mở "Hồ sơ của tôi" (UC07) kèm lời nhắc bổ sung thông tin. |
| 6 | UC02, UC08 | Dịch vụ Email lỗi khi gửi OTP thì báo "Không gửi được mã xác thực, vui lòng thử lại sau" và use case kết thúc. |
| 7 | UC03 | Đăng nhập thành công thì bộ đếm sai mật khẩu về 0. |
| 8 | UC03 | Thông báo "Tài khoản đã bị khóa" chỉ hiện khi Email và mật khẩu đều đúng, để không lộ trạng thái tài khoản. |
| 9 | UC03 | Tài khoản đang bị tạm khóa đăng nhập thì hệ thống không kiểm tra mật khẩu, chỉ báo số phút còn lại. |
| 10 | UC03 | Khách được chuyển tới đăng nhập từ trang thông tin công khai (UC19) thì đăng nhập xong quay lại đúng trang đang xem. |
| 11 | UC04 | Đăng xuất không có bước xác nhận. Đăng xuất xong thì về trang chủ công khai. |
| 12 | UC04 | Mất kết nối khi đăng xuất thì hệ thống vẫn xóa phiên trên thiết bị, phiên ở máy chủ tự hết hạn. |
| 13 | UC05 | Email không thuộc tài khoản Hoạt động thì không gửi OTP, màn hình vẫn hiện thông báo chung và mọi mã nhập vào đều báo "Mã xác thực không đúng". |
| 14 | UC05 | Dịch vụ Email lỗi thì thư OTP được xếp hàng gửi lại, màn hình giữ thông báo chung để không lộ Email có tồn tại hay không. |
| 15 | UC06 | Nhân sự đang dùng mật khẩu tạm được chọn "Đăng xuất" thay vì đổi. Lần đăng nhập sau vẫn bị yêu cầu đổi. |
| 16 | UC06 | Đổi mật khẩu không ghi nhật ký. |
| 17 | UC06, UC08 | Nhập sai mật khẩu hiện tại khi đổi mật khẩu hoặc đổi Email chỉ báo lỗi, không tính vào bộ đếm tạm khóa đăng nhập. |
| 18 | UC07 | Học viên tự sửa hồ sơ không ghi nhật ký. Dòng "Sửa hồ sơ Học viên" trong bảng Nhật ký thao tác chỉ áp khi Quản lý hoặc Lễ tân sửa (UC11). |
| 19 | UC07 | Học viên dưới 16 tuổi thiếu người liên hệ khẩn cấp khi mua gói (UC15) hoặc đăng ký lớp (UC27) được chuyển tới UC07 kèm lời nhắc. |
| 20 | UC07 | Khai báo sức khỏe gồm 9 câu Có/Không, rút gọn từ PAR-Q+ và thêm câu mang thai, phẫu thuật gần đây. Không phải bản PAR-Q+ chính thức, không thay cho tư vấn y tế. |
| 21 | UC07, UC09, UC11 | Thông báo lỗi dùng chung: "Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp". |
| 22 | UC08 | Hệ thống không lưu thông tin giấy tờ tùy thân. Lễ tân kiểm tra giấy tờ ngoài hệ thống. |
| 23 | UC08 | Email mới phải khác Email hiện tại. |
| 24 | UC08 | Học viên tự đổi Email thì mọi phiên bị thu hồi và phải đăng nhập lại bằng Email mới. Lễ tân đổi hộ thì ở lại hồ sơ thành viên. |
| 25 | UC09 | Mở từ kết quả "Không tìm thấy thành viên" (UC10) thì điền sẵn Email hoặc SĐT nếu từ khóa khớp định dạng. |
| 26 | UC09 | Email trùng tài khoản Học viên thì báo lỗi kèm liên kết tới hồ sơ. Trùng tài khoản nhân sự thì chỉ báo lỗi. |
| 27 | UC09 | Email hướng dẫn kích hoạt gửi lỗi thì tài khoản vẫn được tạo, thư được xếp hàng gửi lại. |
| 28 | UC10 | Tìm kiếm không phân biệt hoa thường. Từ khóa dài 1–100 ký tự. |
| 29 | UC10 | Kết quả tra cứu được phân trang, tối đa 5 dòng mỗi trang. |
| 30 | UC10 | Thành viên đã có lượt vào trong 30 phút gần nhất thì hệ thống hỏi "Thành viên đã có lượt vào lúc hh:mm. Vẫn ghi thêm?" với nút "Ghi thêm" và "Hủy". |
| 31 | UC10 | Ghi nhận lượt vào không ghi nhật ký. |
| 32 | UC11 | Danh sách thành viên phân trang 5 dòng. Ngoài trạng thái gói và lớp đang học, có thêm bộ lọc trạng thái tài khoản. |
| 33 | UC11 | Bộ lọc trạng thái gói có thêm giá trị "Chưa có gói". Đây chỉ là giá trị lọc, không phải trạng thái của gói. |
| 34 | UC11 | Màn hình quản lý thành viên không sửa Email đăng nhập, mã thành viên và sự đồng ý cho AI. |
| 35 | UC12 | Sửa nhân sự chỉ đổi họ tên và số điện thoại. Vai trò và Email đăng nhập không sửa được. |
| 36 | UC12 | Mở khóa nhân sự không bắt buộc lý do. Sửa thông tin nhân sự không ghi nhật ký. |
| 37 | UC12 | Đặt lại mật khẩu nhân sự có bước xác nhận và thu hồi mọi phiên của người đó. |
| 38 | UC12 | Mật khẩu tạm hiển thị một lần kèm nút "Sao chép", không gửi qua email. |
| 39 | UC12 | "Huấn luyện viên còn buổi chưa diễn ra" gồm cả buổi Huấn luyện viên được gán dạy thay. |
| 40 | UC13 | Lưu khi không có thay đổi thì báo "Không có thay đổi để lưu". |
| 41 | UC13 | Quyền mới áp cho cả người đang đăng nhập, tính từ yêu cầu kế tiếp. |
| 42 | UC14 | Tên gói là duy nhất, không phân biệt hoa thường. |
| 43 | UC14 | Giá gói là số nguyên lớn hơn 0. Chỉ lớp mới được có giá 0. |
| 44 | UC14 | Trạng thái gói trong danh mục là "Đang bán" và "Ngừng bán". |
| 45 | UC15 | Giá đơn lấy theo giá gói tại thời điểm tạo đơn. |
| 46 | UC15 | Gói vừa chuyển Ngừng bán trong lúc mua thì báo "Gói không còn được bán", không tạo đơn. |
| 47 | UC15 | Mỗi Học viên chỉ có một đơn mua gói Chờ thanh toán tại một thời điểm, để hai đơn không cùng nối tiếp một ngày hết hạn rồi vượt trần cấu hình. |
| 48 | UC15 | Lễ tân bán hộ cho Học viên dưới 16 tuổi thiếu người liên hệ khẩn cấp thì bổ sung ở UC11 (cần quyền `member.edit`) hoặc nhờ khách tự bổ sung ở UC07. |
| 49 | UC15, UC27, UC35 | Số tiền nhận không khớp đơn thì đơn chuyển Chờ đối soát ngay. Đăng ký lớp kèm theo vẫn giữ chỗ tới hạn đơn ban đầu rồi chuyển Hết hạn và nhả chỗ. Gói gắn với đơn chuyển Đã hủy như khi đơn bị hủy. |
| 50 | UC16 | "Gói hiện tại hoặc gói nối tiếp cuối cùng" được hiểu là cộng vào gói cuối cùng trong chuỗi, để các gói không chồng lấn. |
| 51 | UC16 | Số ngày cộng bù mỗi lần từ 1 đến 90. Có bước xem trước ngày hết hạn mới và xác nhận trước khi lưu. |
| 52 | UC17 | Lễ tân tạo phiếu hộ dùng quyền `ticket.handle`, vì danh mục quyền không có quyền riêng cho việc tạo hộ. |
| 53 | UC17 | Trạng thái phiếu đi một chiều Mới → Đang xử lý → Đã xong (cho phép nhận phiếu sang Đang xử lý trước khi gửi phản hồi; chuyển sang Đã xong bắt buộc có ít nhất một phản hồi). |
| 54 | UC17 | Nội dung phiếu và phản hồi dài 1–2.000 ký tự. Phiếu không có ảnh đính kèm. |
| 55 | UC17 | Huấn luyện viên xem được phiếu do mình tạo để nhận phản hồi. |
| 56 | UC18 | Chỉ Quản lý cập nhật hồ sơ qua Quản lý nhân sự. Huấn luyện viên vẫn xem được hồ sơ công khai qua UC19. |
| 57 | UC18 | Chứng chỉ là danh sách tối đa 20 dòng văn bản ngắn. Chuyên môn là văn bản ngắn, không liên kết danh mục môn. |
| 58 | UC18 | Số năm kinh nghiệm là số nguyên 0–60. |
| 59 | UC18 | Hồ sơ Huấn luyện viên công khai không hiển thị SĐT và email. |
| 60 | UC18 | Quản lý sửa hồ sơ Huấn luyện viên không ghi nhật ký. |
| 61 | UC19 | "Lớp đang mở" là lớp ở trạng thái Mở đăng ký. Chỉ hiển thị khóa học Hoạt động và gói Đang bán. |
| 62 | UC19 | Bộ lọc ngày lọc theo ngày bắt đầu của lớp. |
| 63 | UC19 | Lớp đã đầy hiển thị nhãn "Đã đầy" thay cho nút "Đăng ký lớp". Không có cách đăng ký lớp đã đầy. |
| 64 | UC19 | Nhân sự đã đăng nhập chỉ xem, không thấy nút "Đăng ký lớp", "Mua gói". |
| 65 | UC21 | Tên phòng là duy nhất, không phân biệt hoa thường. Phòng phải có ít nhất một môn phù hợp. |
| 66 | UC21 | Khi thêm hoặc sửa phòng, chọn Phòng tập nhóm, Phòng Gym, Phòng Yoga, Phòng đa năng, Hồ bơi trong nhà, Hồ bơi ngoài trời, Sân thể thao trong nhà hoặc Sân thể thao ngoài trời. Chọn “Khác” để nhập tay. Khi sửa loại ngoài danh sách, biểu mẫu chọn “Khác” và điền sẵn loại đã lưu. |
| 67 | UC21 | Sức chứa phòng là số nguyên 1–500. |
| 68 | UC21 | Diện tích không bắt buộc, là số dương có tối đa 2 chữ số thập phân và không quá 100.000 m². Vị trí và mô tả không bắt buộc. |
| 69 | UC21 | Phòng có tối đa 10 ảnh. |
| 70 | UC21 | Tên thiết bị duy nhất sau chuẩn hóa, chọn nhóm theo danh sách cố định. Khi thêm hoặc sửa, chọn tên có sẵn sẽ tự điền nhóm và đơn vị tính. Quản lý vẫn có thể chỉnh lại trước khi lưu. Chọn “Khác” để nhập tên hoặc đơn vị tính thủ công. Khi mở biểu mẫu sửa, giữ nguyên dữ liệu đã lưu. |
| 71 | UC21 | Số lượng tổng là số nguyên 1–9.999. Số đang hỏng từ 0 đến số lượng tổng. |
| 72 | UC21 | Mỗi thiết bị chỉ có một dòng trong một phòng. Có thao tác "Bỏ khỏi phòng". |
| 73 | UC21 | Không có thao tác xóa phòng. Thiết bị trong danh mục chỉ được xóa mềm khi không còn gán trong phòng tập nào và chưa có phiếu báo hỏng liên quan (ghi nhật ký). |
| 74 | UC21 | Gỡ môn khỏi phòng hoặc ngừng sử dụng phòng bị chặn (409) nếu phòng còn buổi học sắp tới (Đã lên lịch, chưa bắt đầu) liên quan; Quản lý phải đổi phòng hoặc xử lý lịch trước qua UC30. |
| 75 | UC22 | Sửa khóa học chỉ áp cho lớp tạo sau đó. Lớp đã có giữ số buổi và giá của mình. |
| 76 | UC22 | Mở lại khóa Ngừng mở yêu cầu môn học của khóa đang ở trạng thái Đang sử dụng, để không tạo lớp mới thuộc môn đã ngừng sử dụng. |
| 77 | UC23 | Hệ thống kiểm tra lại xung đột trong giao dịch lưu. Có xung đột mới thì báo "Lịch vừa thay đổi, vui lòng kiểm tra lại" và không lưu. |
| 78 | UC23 | Bản xem trước đánh dấu "Đã bỏ qua ngày nghỉ" cho các ngày bị bỏ qua. |
| 79 | UC23, UC30 | Thời lượng một buổi từ 30 đến 240 phút. |
| 80 | UC24 | Khi mở đăng ký, hệ thống kiểm tra lại xung đột và buổi đầu chưa bắt đầu. Không đạt thì không mở, Quản lý sửa lớp Nháp. |
| 81 | UC25 | Bắt đầu ngay theo giờ máy chủ hoặc chọn mốc tương lai. Kiểm tra lại khi thay đổi thời điểm chặn. |
| 82 | UC25 | Chỉ xác nhận khi đã xử lý đủ các buổi trùng. Hủy thao tác trước xác nhận không làm thay đổi lịch. |
| 83 | UC25 | Cho phép hai lần chặn chồng nhau trên cùng một phòng. |
| 84 | UC25 | Buổi bị trùng thuộc lớp Nháp được sửa qua UC24 thay vì UC30. |
| 85 | UC26 | Khoảng ngày nghỉ mới không được giao với ngày nghỉ đã có. |
| 86 | UC26 | Ngày nghỉ mới và các phương án xử lý buổi đã có được lưu cùng giao dịch như UC25. |
| 87 | UC26 | Hủy buổi phải có lý do. |
| 88 | UC26 | Áp dụng quy định báo trước của UC30. |
| 89 | UC26 | "Dời xuống cuối khóa" đặt buổi vào ngày lặp kế tiếp sau buổi cuối, cùng giờ, cùng phòng, bỏ qua ngày nghỉ, rồi cập nhật ngày kết thúc lớp. |
| 90 | UC26 | Sửa hoặc xóa ngày nghỉ không khôi phục buổi đã hủy hoặc đã dời. |
| 91 | UC26, UC30 | Dời buổi (kể cả đổi giờ buổi thông thường ở UC30) đều kiểm tra ngày nghỉ lễ và giờ mở cửa trung tâm (`FR-2.9`). |
| 92 | UC27 | "Lớp đang có" (BR-2) và "đang học hoặc sắp học" (BR-9) được hiểu là lớp Mở đăng ký hoặc Đang diễn ra mà Học viên có đăng ký Chờ thanh toán hoặc Đã đăng ký. |
| 93 | UC27 | Kiểm tra người dưới 16 tuổi có người liên hệ khẩn cấp nằm ở bước kiểm tra điều kiện, trước khi giữ chỗ. |
| 94 | UC27 | Học viên đóng màn hình thanh toán rồi mở lại đơn trong hạn thì thấy lại QR cũ và thời gian còn lại. |
| 95 | UC28 | Đăng ký Chờ chọn (lớp bị trung tâm hủy) không hủy ở UC28 mà chuyển sang UC33. |
| 96 | UC28 | Hủy đăng ký đã trả không gửi thông báo cho Học viên, màn hình chỉ báo "Đã hủy đăng ký". |
| 97 | UC28, UC35, UC36 | Webhook, thao tác hủy đơn và thao tác thu tiền mặt cùng khóa đơn, thao tác ghi trước được giữ. Hủy ghi trước thì tiền về sau được xử lý như tiền về cho đơn đã hủy (đơn chuyển Chờ đối soát). |
| 98 | UC29 | Lịch chỉ hiện buổi của lớp Đã đăng ký. Đơn chờ thanh toán nằm ở thẻ riêng. Đăng ký Chờ chọn có nút "Chọn phương án". |
| 99 | UC29 | Mở liên kết tới buổi của lớp không đăng ký thì báo không có quyền. |
| 100 | UC30 | Thời điểm mới của buổi phải sau thời điểm hiện tại. |
| 101 | UC30 | Cờ khẩn cấp chỉ vượt hạn báo trước, không vượt giới hạn sức chứa, môn, thời gian hoạt động hoặc xung đột lịch. |
| 102 | UC31 | Khi đổi Huấn luyện viên cả lớp, buổi đã gán dạy thay giữ Huấn luyện viên dạy thay. |
| 103 | UC31 | Buổi đã gán dạy thay có thao tác "Đổi Huấn luyện viên dạy thay" và "Trả về Huấn luyện viên phụ trách". |
| 104 | UC31 | Lớp Nháp đổi Huấn luyện viên bằng cách sửa lớp (UC24). |
| 105 | UC32 | Webhook hoặc thu tiền mặt được ghi nhận trước khi thao tác hủy lớp khóa đơn thì đăng ký đó tính là đã trả và chuyển Chờ chọn. |
| 106 | UC32 | Từ cảnh báo thiếu sĩ số, Quản lý có nút "Vẫn mở lớp" để đóng cảnh báo. |
| 107 | UC32 | Lớp Nháp không có nút "Hủy lớp", hệ thống gợi ý xóa lớp ở UC24. |
| 108 | UC33 | Danh sách lớp đích gồm mọi lớp Mở đăng ký còn chỗ, ưu tiên lớp cùng khóa. |
| 109 | UC33 | Lớp đích giá cao hơn thì đăng ký cũ giữ Chờ chọn tới khi đơn chênh lệch được trả. Đơn chênh lệch hết hạn thì nhả chỗ ở lớp đích, Học viên chọn lại trong hạn 7 ngày. |
| 110 | UC33 | Tiền chênh lệch về sau khi đơn chênh lệch hết hạn thì hoàn tất chuyển lớp nếu số tiền khớp, lớp đích còn chỗ và đăng ký cũ còn Chờ chọn hoặc Chờ xử lý. Ngược lại đơn chuyển Chờ đối soát. |
| 111 | UC33 | Lễ tân làm hộ cần `enrollment.create` cho phương án chuyển lớp và `enrollment.cancel` cho phương án hoàn tiền. Trả chênh lệch tại quầy cần thêm `payment.qr` hoặc `payment.cash`. |
| 112 | UC33 | Hệ thống không thu số tài khoản ngân hàng của Học viên. Lễ tân hoặc Quản lý liên hệ khách ngoài hệ thống để hoàn tiền rồi ghi nhận ở UC37. |
| 113 | UC33 | Sau khi lựa chọn đã hoàn tất (đã chuyển `Chờ hoàn tiền` hoặc đã chuyển lớp thành công), Học viên không đổi lại được. Trong khi một đơn chênh lệch đang `Chờ thanh toán` thì không tạo song song đơn thứ hai; nếu đơn chênh lệch hết hạn mà vẫn còn trong thời hạn chọn cấu hình, Học viên được chọn lại phương án khác. |
| 114 | UC33 | Chỉ Quản lý xử lý đăng ký Chờ xử lý, mở từ hồ sơ thành viên. Lễ tân không xử lý được. Không có thông báo riêng khi đăng ký chuyển Chờ xử lý. |
| 115 | UC33 | Học viên tự chọn phương án không ghi nhật ký. Quản lý xử lý đăng ký Chờ xử lý thì có ghi nhật ký. |
| 116 | UC34 | Danh sách học viên hiển thị họ tên, mã thành viên, giới tính, tuổi và mục tiêu tập luyện. Không hiện SĐT và email. |
| 117 | UC34 | Huấn luyện viên luôn chỉ xem lịch dạy và danh sách học viên của các lớp/buổi mình phụ trách hoặc dạy thay (D04); quyền `schedule.view_all` chỉ áp dụng cho Lễ tân/Quản lý. |
| 118 | UC35 | Mã đơn chính thức có dạng "DH" + 8 chữ số. Với payOS, `orderCode` dùng mã số riêng được lưu cùng QR; nội dung chuyển khoản dùng "DH" + ID dạng base36 (tối đa 8 ký tự), ánh xạ về mã đơn chính thức. Tạo QR lại trong hạn trả QR cũ và không gia hạn đơn. |
| 119 | UC35 | Màn hình QR hiển thị thêm tên tài khoản nhận của trung tâm. |
| 120 | UC35 | Đối soát kiểm tra trùng giao dịch và số tiền như webhook, chỉ bỏ bước kiểm tra chữ ký. Đơn đã Hết hạn hoặc Đã hủy thì xử lý như tiền về trễ. |
| 121 | UC35 | Webhook sai chữ ký chỉ ghi log kỹ thuật, không ghi nhật ký thao tác. |
| 122 | UC35, UC36 | Giao dịch Trả trùng được thông báo cho Quản lý và Lễ tân qua ứng dụng như sự kiện "Có đơn Chờ đối soát". |
| 123 | UC35, UC37 | Giao dịch đến cho đơn không còn ở trạng thái Chờ thanh toán, Hết hạn hay Đã hủy (ví dụ đơn đang Chờ đối soát hoặc Đã xử lý) cũng được đánh dấu Trả trùng và xử lý ở UC37. |
| 124 | UC36 | Ghi chú khi thu tiền mặt tối đa 150 ký tự. |
| 125 | UC37 | Hoàn tiền cho một mục cần xử lý cần quyền `refund.record`. Lễ tân chỉ có `payment.resolve` thì chỉ chọn được "Chấp nhận và hoàn tất" hoặc "Chuyển lớp". |
| 126 | UC37 | Chuyển lớp từ đơn Chờ đối soát áp quy tắc chênh lệch giá như BR-6. Lớp đắt hơn thì tạo đơn chênh lệch. Đơn Chờ đối soát chỉ chuyển Đã xử lý khi đăng ký ở lớp mới thành Đã đăng ký. Đơn chênh lệch hết hạn thì đơn Chờ đối soát giữ nguyên. |
| 127 | UC37 | "Chấp nhận và hoàn tất" đơn lớp tạo một đăng ký Đã đăng ký mới, vì đăng ký cũ có thể đang Hết hạn hoặc Đã hủy. Lớp phải còn Mở đăng ký và còn chỗ. |
| 128 | UC37 | Chấp nhận đơn có số tiền không khớp thì ghi số tiền thực nhận. Phần chênh do nhân viên thống nhất với khách ngoài hệ thống. |
| 129 | UC37 | "Chấp nhận và hoàn tất" đơn gói không kiểm tra lại trần cấu hình, giống trường hợp tiền về trễ tự hoàn tất. |
| 130 | UC37 | Giao dịch Trả trùng chỉ xử lý bằng "Hoàn tiền". Sau khi hoàn, giao dịch được đánh dấu đã xử lý, đơn không đổi. |
| 131 | UC37 | Số tiền hoàn bằng toàn bộ số tiền đủ điều kiện theo loại mục (áp dụng trần BR-6 với đăng ký đã chuyển lớp nếu có); không hoàn một phần. Ngày chuyển khoản không được ở tương lai. |
| 132 | UC37 | Mã tham chiếu chuyển khoản dài 1–50 ký tự, gồm chữ và số. |
| 133 | UC37 | Ghi nhận hoàn tiền không gửi thông báo cho Học viên. "Chấp nhận và hoàn tất" thì phát hành biên nhận và gửi thông báo thanh toán thành công. |
| 134 | UC38 | Số biên nhận có dạng "BN" + năm + "-" + 6 chữ số, ví dụ BN2026-000123. Bản hủy và bản điều chỉnh cũng có số riêng theo cùng dạng. |
| 135 | UC38 | Bản in và PDF biên nhận dùng khổ A5. |
| 136 | UC38 | Điều chỉnh biên nhận chỉ đổi thông tin hiển thị (họ tên người nộp, diễn giải nội dung). Số tiền và phương thức không điều chỉnh. |
| 137 | UC38 | Hủy biên nhận không tự đổi trạng thái đơn, gói hay đăng ký. Biên nhận gốc mang nhãn "Đã có bản hủy". |
| 138 | UC38 | Học viên chỉ có "Tải PDF", không có "In". |
| 139 | UC39 | Các thẻ số liệu trên màn hình tổng quan là đề xuất, SRS chỉ yêu cầu "dạng thẻ số liệu". |
| 140 | UC39 | Khoảng ngày mặc định từ ngày 1 của tháng hiện tại đến hôm nay. Khoảng tối đa 366 ngày. |
| 141 | UC39 | Doanh thu tính theo ngày thanh toán của khoản đã công nhận, gồm đơn Đã xử lý theo phương án Chấp nhận/Chuyển lớp đã hoàn tất. Chỉ khoản hoàn của doanh thu đã công nhận trừ vào ngày ghi nhận hoàn; hoàn trả trùng/chưa công nhận không ảnh hưởng doanh thu thuần. |
| 142 | UC39 | Tỷ lệ lấp đầy = số người `ENROLLED` kể cả lớp miễn phí / sĩ số. Tỷ lệ có mặt = (Có mặt + Đi trễ) / tổng lượt điểm danh đã chốt. |
| 143 | UC39 | "Lớp ít người" là lớp Mở đăng ký hoặc Đang diễn ra có số người `ENROLLED` (kể cả lớp miễn phí) dưới sĩ số tối thiểu của khóa. Khóa không có sĩ số tối thiểu thì lớp không bị liệt kê. |
| 144 | UC39 | Huấn luyện viên có quyền `report.class` chỉ xem lớp mình phụ trách. Lễ tân có quyền này xem mọi lớp. |
| 145 | UC39 | Excel xuất dạng .xlsx, mỗi bảng một trang tính. PDF khổ A4 ngang. Tệp ghi bộ lọc, thời điểm xuất và người xuất. |
| 146 | UC39, UC40 | Xem báo cáo và xem nhật ký không được ghi nhật ký. |
| 147 | UC40 | Danh sách nhật ký mặc định hiện 7 ngày gần nhất, 5 dòng mỗi trang, mới nhất trước. |
| 148 | UC41 | Khoảng giá trị hợp lệ của từng cấu hình được hệ thống kiểm tra bắt buộc khi lưu tại UC41; Phụ lục B liệt kê giá trị mặc định. |
| 149 | UC41 | Cấu hình được sửa theo từng nhóm, có hộp xác nhận giá trị cũ và mới. Hai Quản lý sửa cùng nhóm thì người lưu sau bị từ chối và phải tải lại. |
| 150 | UC41 | Giờ mở cửa nhập theo 7 dòng từ Thứ Hai đến Chủ nhật, mỗi dòng có Giờ mở, Giờ đóng và ô "Nghỉ". Mỗi ngày chỉ có một khung giờ. |
| 151 | UC41 | Giờ chốt điểm danh cấu hình dạng HH:mm trong ngày diễn ra buổi (mặc định 23:59). Tác vụ "Chốt điểm danh" chạy mỗi phút và tự chốt buổi ở lần quét đầu tiên sau giờ chốt (với mặc định 23:59 là khoảng 00:00 ngày hôm sau). |
| 152 | UC42 | Huấn luyện viên mở buổi từ "Lịch dạy", Lễ tân mở từ lịch toàn trung tâm. Danh sách điểm danh có ảnh và mã thành viên. |
| 153 | UC42 | Lưu nhiều lần trước hạn chốt thì hệ thống giữ người ghi cuối và thời điểm ghi cuối cho từng học viên. Khi chốt buổi, hệ thống lưu Vắng cho học viên chưa đánh dấu, để trống người ghi và lưu thời điểm chốt. Khi Quản lý sửa sau chốt, hệ thống ghi nhận người sửa. |
| 154 | UC43 | Huấn luyện viên lưu được kết quả cho một phần học viên. Học viên chưa có kết quả được tính vào "buổi chưa ghi kết quả" trong báo cáo. |
| 155 | UC43 | Quản lý sửa kết quả sau hạn chốt bắt buộc nhập lý do, giống điểm danh. |
| 156 | UC43 | Giá trị chỉ số là số không âm, tối đa 2 chữ số thập phân. Mỗi học viên có tối đa 10 chỉ số trong một buổi. |
| 157 | UC44 | Không đổi được phạm vi (cả lớp hay một học viên) của kế hoạch đã tạo. Huấn luyện viên phụ trách được xóa mềm kế hoạch khi lớp đang ở trạng thái `Mở đăng ký` hoặc `Đang diễn ra`. |
| 158 | UC44 | Bài tập AI đã duyệt được áp dụng để tạo kế hoạch mới hoặc cập nhật kế hoạch đích thành phiên bản mới lưu lịch sử (`D06`). |
| 159 | UC44 | Lớp Kết thúc hoặc Đã hủy thì kế hoạch chỉ xem. |
| 160 | UC45 | "Thông tin cơ bản" của học viên gồm họ tên, mã thành viên, giới tính, năm sinh. |
| 161 | UC45 | Sửa nhận xét trong 24 giờ không gửi thêm thông báo. Xóa nhận xét không ghi nhật ký. |
| 162 | UC45 | Chỉ Huấn luyện viên phụ trách lớp viết nhận xét. Huấn luyện viên dạy thay không viết. |
| 163 | UC46 | Tin có hộp xác nhận trước khi gửi vì tin đã gửi không sửa được. |
| 164 | UC46 | Hạn bài tập về nhà không được trước hôm nay. |
| 165 | UC47 | Lớp chia thành Đang học, Sắp học, Đã kết thúc. Lớp chỉ hiện khi Học viên có đăng ký hợp lệ (kể cả lớp miễn phí 0đ). |
| 166 | UC47 | Buổi chưa điểm danh hiển thị "Chưa điểm danh". Buổi bị hủy có nhãn "Đã hủy". |
| 167 | UC48 | Lời mời đánh giá gửi một lần qua ứng dụng khi lớp kết thúc. Đây là lần "nhắc một lần" trong FR-4.12, không nhắc thêm. |
| 168 | UC48 | Học viên chọn "Để sau" thì không lưu gì và quay lại đánh giá được trong 14 ngày. |
| 169 | UC49 | Lượt gợi ý được tính khi tạo lần gợi ý Đang xử lý. Lần Lỗi được hoàn lượt. Lượt đặt lại lúc 00:00 giờ Việt Nam. |
| 170 | UC49 | Thời gian chờ Dịch vụ AI tối đa 60 giây. Kết quả sai cấu trúc được xử lý như lỗi. |
| 171 | UC49 | Mức độ bài tập gồm Dễ, Trung bình, Khó. Yêu cầu thêm tối đa 500 ký tự. |
| 172 | UC49 | Học viên được chọn chưa đồng ý dùng dữ liệu cho AI, hoặc cả lớp không ai đồng ý, thì không tạo lần gợi ý và không trừ lượt. |
| 173 | UC49 | Có màn hình "Lịch sử gợi ý" để Huấn luyện viên mở lại các lần gợi ý trước. |
| 174 | UC50 | Khoảng hợp lệ của từng chỉ số theo bảng dữ liệu của UC50 (ví dụ cân nặng 20–300 kg, mức mỡ nội tạng 1–30). BMI làm tròn 1 chữ số, tỷ lệ eo/hông làm tròn 2 chữ số thập phân. |
| 175 | UC50 | Chiều cao điền sẵn theo lần đo trước. Ngày đo mặc định là hôm nay, không được ở tương lai. |

<a id="table-E-1"></a>

*Bảng E-1: Danh sách giả định thiết kế*
