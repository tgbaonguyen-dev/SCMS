## Quy trình nghiệp vụ {#quy-trinh}

Mỗi quy trình dưới đây gồm các bước chính dạng chữ và một chỗ trống cho biểu đồ hoạt động. Chi tiết từng bước nằm ở use case tương ứng.

### Quy trình đăng ký và kích hoạt tài khoản

1. **Tự đăng ký (UC01):** Khách nhập Email trên ứng dụng, hệ thống kiểm tra Email chưa được dùng rồi gửi OTP qua Email. Khách nhập OTP (nhập sai đến lần thứ 5 hoặc quá 5 phút theo cấu hình mặc định thì mã bị hủy và phải yêu cầu mã mới) rồi đặt mật khẩu; tài khoản chuyển sang `Hoạt động`.
2. **Đăng ký hộ tại quầy (UC09):** Lễ tân nhập Email và thông tin khách. Hệ thống kiểm tra Email chưa được dùng, tạo tài khoản ở trạng thái `Chưa kích hoạt` và gửi **email hướng dẫn kích hoạt** (không gửi sẵn OTP).
3. **Kích hoạt tài khoản do Lễ tân tạo (UC02):** Khách mở liên kết hướng dẫn, chủ động yêu cầu gửi OTP qua Email, xác minh OTP (sai đến lần thứ 5 hoặc quá 5 phút thì mã bị hủy) và tự đặt mật khẩu; tài khoản chuyển sang `Hoạt động`. Trong lúc chưa kích hoạt, khách không đăng nhập được nhưng vẫn mua gói và đăng ký lớp tại quầy được.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, hai làn: Khách/Lễ tân và Hệ thống.

{{HINH:Biểu đồ hoạt động đăng ký và kích hoạt tài khoản}}

### Quy trình mua gói thành viên

1. Học viên (hoặc Lễ tân) chọn gói.
2. Hệ thống tính ngày bắt đầu: hôm nay nếu không còn gói hiệu lực, hoặc ngày sau ngày hết hạn cuối cùng nếu còn.
3. Hệ thống kiểm tra trần 180 ngày (BR-10). Vượt trần thì từ chối và báo số ngày còn mua được.
4. Hệ thống tạo đơn. Khách trả bằng QR (UC35) hoặc tiền mặt (UC36).
5. Thanh toán thành công: gói chuyển `Đang hiệu lực` hoặc `Chờ hiệu lực`, hệ thống phát hành biên nhận.
6. Đơn hết hạn chưa trả: đơn chuyển `Hết hạn`, gói chuyển `Đã hủy`.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, ba làn: Học viên/Lễ tân, Hệ thống, Dịch vụ thanh toán.

{{HINH:Biểu đồ hoạt động mua gói thành viên}}

### Quy trình mở lớp và sinh lịch

1. Quản lý tạo khóa học với đề cương, số buổi chuẩn, giá gợi ý (UC22).
2. Quản lý tạo lớp từ khóa: chọn Huấn luyện viên, phòng, sĩ số, giá, ngày bắt đầu, quy tắc lặp (UC23).
3. Hệ thống sinh buổi cho đến khi đủ số buổi, bỏ qua ngày nghỉ lễ, tính ngày kết thúc.
4. Hệ thống kiểm tra từng buổi: thời lượng 30–240 phút, nằm trong giờ mở cửa trung tâm (`FR-2.9`), trùng phòng, trùng Huấn luyện viên, phòng bị chặn, sức chứa (`BR-14`), môn phù hợp (`BR-15`). Có lỗi thì báo buổi bị trùng để Quản lý sửa.
5. Lớp được lưu ở trạng thái `Nháp`. Quản lý xem lại rồi chuyển sang `Mở đăng ký` (UC24).
6. Bộ lập lịch tự chuyển lớp sang `Đang diễn ra` khi buổi đầu bắt đầu, và `Kết thúc` khi buổi cuối kết thúc.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, hai làn: Quản lý và Hệ thống.

{{HINH:Biểu đồ hoạt động mở lớp và sinh lịch}}

### Quy trình đăng ký lớp và thanh toán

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

{{HINH:Biểu đồ hoạt động đăng ký lớp và thanh toán}}

### Quy trình thanh toán QR và đối soát

1. Hệ thống gọi dịch vụ thanh toán tạo QR có hạn bằng hạn của đơn.
2. Khách quét QR và chuyển khoản.
3. Dịch vụ thanh toán gọi webhook. Hệ thống kiểm tra chữ ký, kiểm tra giao dịch chưa được ghi nhận (idempotent); nếu là giao dịch mới đủ điều kiện hoàn tất thì chuyển đơn sang `Đã thanh toán`.
4. Đơn quá hạn mà chưa nhận webhook: tác vụ đối soát hỏi lại dịch vụ thanh toán.
5. Tiền về sau khi đơn hết hạn: gói thành viên tự hoàn tất; với đơn lớp chỉ khôi phục và tự hoàn tất nếu số tiền khớp và thỏa toàn bộ điều kiện FR-3.6(a) (đơn chênh lệch còn yêu cầu đăng ký nguồn đang `Chờ chọn` hoặc `Chờ xử lý`). Nếu không đủ điều kiện, đơn đã bị hủy, hoặc số tiền không khớp thì đơn chuyển `Cần xử lý` và không giữ chỗ. Đơn đã thanh toán mà nhận thêm giao dịch khác thì giao dịch đó được đánh dấu "Trả trùng". Nhân viên xử lý các mục này ở UC37.

> **[Chỗ chèn hình]** Biểu đồ tuần tự hoặc hoạt động: Khách, Hệ thống, Dịch vụ thanh toán, Bộ lập lịch.

{{HINH:Biểu đồ thanh toán QR và đối soát}}

### Quy trình trung tâm hủy lớp

1. Quản lý hủy lớp khi lớp chưa khai giảng và còn ít nhất 48 giờ trước buổi đầu, hoặc bật cờ khẩn cấp (UC32).
2. Hệ thống hủy mọi đơn chưa trả, thông báo mọi học viên.
3. Mỗi học viên đã trả chọn hoàn tiền hoặc chuyển lớp khác (UC33, BR-6):
    - Chuyển sang lớp giá bằng hoặc thấp hơn: miễn phí, không hoàn chênh.
    - Chuyển sang lớp giá cao hơn: trả thêm chênh lệch qua QR hoặc tiền mặt tại quầy.
    - Hoàn tiền: Lễ tân hoặc Quản lý chuyển khoản ngoài hệ thống, rồi ghi nhận "Đã hoàn" (UC37).
4. Quá thời hạn chọn cấu hình (mặc định 7 ngày) chưa chọn: đăng ký chuyển `Chờ xử lý`, Quản lý quyết định.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, ba làn: Quản lý, Hệ thống, Học viên.

{{HINH:Biểu đồ hoạt động trung tâm hủy lớp}}

### Quy trình buổi học: điểm danh, kết quả, nhận xét

1. Trước buổi theo cấu hình (mặc định 2 giờ), học viên nhận nhắc lịch.
2. Khi buổi bắt đầu, Huấn luyện viên (hoặc Huấn luyện viên dạy thay) mở danh sách học viên có đăng ký ở trạng thái `Đã đăng ký` (kể cả lớp miễn phí 0đ) và điểm danh (UC42).
3. Huấn luyện viên ghi kết quả cho từng học viên có mặt (UC43).
4. Đến giờ chốt cấu hình (mặc định 23:59 cùng ngày), điểm danh và kết quả bị chốt. Sau đó chỉ Quản lý sửa được.
5. Bất cứ lúc nào Huấn luyện viên cũng viết được nhận xét tiến độ (UC45) và gửi thông báo, bài tập về nhà (UC46).

> **[Chỗ chèn hình]** Biểu đồ hoạt động, hai làn: Huấn luyện viên và Hệ thống.

{{HINH:Biểu đồ hoạt động buổi học}}

### Quy trình gợi ý bài tập bằng AI

1. Huấn luyện viên chọn học viên hoặc cả lớp (`Mở đăng ký`/`Đang diễn ra`, ≥ 1 học viên), chọn bộ lọc 3 chiều ẩn danh (cấp độ, nhóm tuổi, ca tập), trọng tâm và số bài (3–10) rồi bấm "Gợi ý bài tập" (UC49).
2. Hệ thống kiểm tra `ai.enabled`, hạn mức cá nhân (`ai.daily_limit_per_coach`), trần toàn trung tâm (`ai.daily_limit_global`) và sự đồng ý của học viên.
3. Hệ thống gom ngữ cảnh đã ẩn danh kèm danh sách chống lặp từ 2 lần gợi ý gần nhất và gọi Gemini API + File Search (13 giáo trình PDF).
4. Dịch vụ AI trả kết quả kèm `targetAudience`, `suitabilityReason` và `sourceReference`. Trạng thái chuyển `Xong` hoặc `Lỗi`, ghi nhật ký không PII.
5. Huấn luyện viên xem, sửa hoặc bỏ từng bài, rồi áp dụng để tạo kế hoạch mới hoặc phiên bản kế hoạch mới. Không áp dụng thì gợi ý chỉ được giữ lại để đối chiếu.

> **[Chỗ chèn hình]** Biểu đồ hoạt động, ba làn: Huấn luyện viên, Hệ thống, Dịch vụ AI.

{{HINH:Biểu đồ hoạt động gợi ý bài tập bằng AI}}
