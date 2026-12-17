<div align="center">

# TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM {.unnumbered}
### (Software Requirements Specification – SRS) {.unnumbered}

<br>

## HỆ THỐNG QUẢN LÝ TRUNG TÂM THỂ THAO {.unnumbered}
### Sports Center Management System (SCMS / Kinetra) {.unnumbered}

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

## Lịch sử phiên bản {.unnumbered}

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

## Mục lục {.unnumbered}

{{TOC}}

## Danh mục hình ảnh {.unnumbered}

{{LOF}}

## Danh mục bảng biểu {.unnumbered}

{{LOT}}

<div style="page-break-after: always;"></div>
