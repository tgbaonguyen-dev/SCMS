## Đặc tả use case {#dac-ta-uc}

### Quy ước đặc tả và quy tắc dữ liệu chung {#quy-tac-du-lieu}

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

{{BANG:Quy tắc dữ liệu chung}}

{{UCSPECS}}
