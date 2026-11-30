# Báo cáo rà soát ERD của SCMS

**Ngày rà soát** 01/12/2026

**Phiên bản đặc tả** SRS v0.7

## Kết luận

ERD bao phủ các nhóm dữ liệu của một trung tâm thể thao theo phạm vi đã chốt. Cả 43 bảng đều hiện diện trong 7 sơ đồ module, từ điển dữ liệu và bản SQL xuất. Có bốn vấn đề cần chốt trước khi triển khai luồng đăng ký và thanh toán, một điểm cần bổ sung cho hàng đợi OTP và một lỗi đã xác nhận ở sơ đồ tách module.

Phạm vi đối chiếu gồm [mô tả dự án](../README.md), [ma trận 32 yêu cầu của đề bài](src-vi/04-phu-luc.md#L5), [SRS](SRS-SCMS-VI.md), 50 đặc tả use case, [DBML gốc](db/scms.dbml), [sơ đồ theo module](db/modules/) và [bản SQL xuất](db/scms.generated.sql). Phần đề bài được đối chiếu qua ma trận truy vết trong SRS. Kết quả dựa trên đọc tài liệu và so sánh cấu trúc tĩnh. DDL chưa được chạy trên PostgreSQL.

## Mức bao phủ

| Phạm vi trong SRS | Dữ liệu chính trong ERD |
|---|---|
| Flow 1 · Thành viên, tài khoản và gói | Tài khoản, hồ sơ, RBAC, OTP, phiên đăng nhập, gói, cộng bù ngày, lượt vào và phiếu hỗ trợ. |
| Flow 2 · Lớp và lịch | Môn, khóa, lớp, buổi, phòng, thiết bị, chặn phòng, ngày nghỉ và đăng ký cả lớp. |
| Flow 3 · Thanh toán và báo cáo | Đơn, giao dịch VietQR và tiền mặt, biên nhận, hoàn tiền và nhật ký. Các báo cáo lấy dữ liệu từ các bảng nghiệp vụ. |
| Flow 4 · Đào tạo | Điểm danh, kết quả từng buổi, kế hoạch có phiên bản, nhận xét, tin nhắn, đánh giá và lịch sử chỉ số cơ thể. |
| Flow 5 · AI giả lập | Lần yêu cầu, dữ liệu ngữ cảnh, kết quả và trạng thái. Hồ sơ học viên lưu sự đồng ý dùng dữ liệu. |

Flow 6 nằm ngoài phạm vi SRS v0.7. [Phạm vi SRS](src-vi/01-gioi-thieu.md#L24) · [Từ điển dữ liệu](db/README.md)

## Phát hiện và đề xuất

### 1. P1 · Đơn chênh lệch chưa xác định rõ nguồn chuyển lớp

`orders.enrollment_id` trỏ đến đăng ký ở lớp đích. Khi tiền về, UC33 cần kiểm tra trạng thái của đăng ký cũ. UC37 cần xác định đúng đơn ban đầu đang `Cần xử lý` để đóng khi chuyển lớp thành công. `enrollments.transferred_to_id` mô tả đăng ký đích nhưng chưa quy định cách lưu từng lần thử đang chờ hoặc đã hết hạn. Nếu học viên đổi lớp đích sau khi một đơn chênh lệch hết hạn, giao dịch đến trễ vẫn phải được đối chiếu với đúng lần chuyển ban đầu.

**Đề xuất.** Lưu liên kết nguồn khi tạo từng đơn chênh lệch. Khi xử lý thanh toán, kiểm tra lại điều kiện ở nguồn và lớp đích, sau đó cập nhật các bản ghi liên quan trong cùng giao dịch.

[ERD · đăng ký và đơn](db/scms.dbml#L470) · [UC33 · đơn chênh lệch hết hạn và tiền về trễ](src-vi/uc/UC33.yaml#L65) · [UC37 · chuyển lớp từ đơn cần xử lý](src-vi/uc/UC37.yaml#L35)

### 2. P1 · Luồng QR về trễ chưa kiểm tra đủ điều kiện đăng ký

UC35 cho phép hoàn tất đơn lớp đã hết hạn nếu số tiền khớp và lớp còn chỗ. Sau khi chỗ được nhả, học viên có thể đã đăng ký một lớp khác cùng môn hoặc trùng giờ. Nếu đơn cũ được hoàn tất tự động, đăng ký mới có thể vi phạm BR-2 hoặc BR-9.

**Đề xuất.** Dùng lại kiểm tra đăng ký của UC27 tại thời điểm lấy lại chỗ. Bổ sung cách ghi nhận lý do và chuyển đơn sang `Cần xử lý` nếu học viên đã có lớp xung đột.

[UC35 · hoàn tất khi tiền về trễ](src-vi/uc/UC35.yaml#L48) · [UC27 · điều kiện đăng ký](src-vi/uc/UC27.yaml#L74) · [BR-2 và BR-9](src-vi/02f-quy-tac.md#L7)

### 3. P1 · Báo cáo doanh thu có thể bỏ sót giao dịch đã được chấp nhận

UC37 cho phép chấp nhận khoản tiền thực nhận, phát hành biên nhận và đưa đơn sang `Đã xử lý`. UC39 chỉ cộng đơn `Đã thanh toán` và trừ các khoản đã ghi nhận hoàn. Hai quy tắc này có thể khiến tiền đã thu và đã phát hành biên nhận bị bỏ khỏi doanh thu.

**Đề xuất.** Chốt giao dịch nào được ghi nhận doanh thu, số tiền được dùng và khoản hoàn nào được trừ. Đối chiếu kết quả báo cáo cho ba trường hợp chấp nhận tiền lệch, chuyển lớp có chênh lệch và hoàn khoản trả trùng.

[UC37 · chấp nhận khoản tiền thực nhận](src-vi/uc/UC37.yaml#L29) · [UC39 · quy tắc tính doanh thu](src-vi/uc/UC39.yaml#L69) · [ERD · giao dịch và hoàn tiền](db/scms.dbml#L515)

### 4. P1 · Bản SQL xuất còn thiếu ràng buộc để triển khai

Bản `scms.generated.sql` khớp danh sách bảng và cột của DBML. Bản xuất hiện có index thường trên `(class_id, member_id)` và chưa có ràng buộc loại trừ trùng phòng hoặc HLV. `CHECK` ràng buộc loại đơn với đúng một đối tượng mua và trigger bảo vệ biên nhận, nhật ký cũng chưa có. Phần thiếu này đã được ghi trong `HANDOFF.md`. UC15 còn yêu cầu mỗi học viên có tối đa một đơn mua gói đang chờ, còn FR-1.12 giới hạn mỗi học viên có tối đa một gói đang hiệu lực.

**Đề xuất.** Thêm các ràng buộc vào migration. Bảo đảm thao tác đếm chỗ và giữ chỗ diễn ra nguyên tử, vì unique theo lớp và học viên chỉ chặn một người đăng ký lặp vào cùng lớp. Kiểm thử tối thiểu ca hai học viên giành chỗ cuối, một học viên gửi hai yêu cầu mua gói cùng lúc và hai buổi trùng phòng hoặc HLV.

[SQL xuất · index](db/scms.generated.sql#L684) · [HANDOFF · DDL còn thiếu](HANDOFF.md#L128) · [NFR-2 và NFR-3](src-vi/03-phi-chuc-nang.md#L31) · [FR-1.12](src-vi/02a-chuc-nang.md#L41) · [UC15](src-vi/uc/UC15.yaml#L68)

### 5. P2 · Hàng đợi OTP thiếu dữ liệu để gửi lại sau khi khởi động lại

`notification_deliveries` lưu người nhận, trạng thái và số lần thử. `otp_codes` chỉ lưu bản băm để xác minh. Hai bảng hiện chưa mô tả nguồn nội dung mà worker cần để gửi lại cùng một mã OTP sau khi khởi động lại.

**Đề xuất.** Chốt cách lưu nội dung SMS ngắn hạn có bảo vệ, thời điểm xóa và điều kiện dừng retry khi OTP hết hạn.

[ERD · mã OTP](db/scms.dbml#L237) · [ERD · hàng đợi gửi](db/scms.dbml#L779) · [NFR-18](src-vi/03-phi-chuc-nang.md#L34)

### 6. P2 · Sơ đồ tách module làm mất kiểu mảng của ba cột

Hàm `pruneRefs` trong `split_dbml.js` xóa cặp `[]` khi dọn thuộc tính DBML. So sánh 43 định nghĩa bảng gốc với các bảng đầy đủ trong sơ đồ module cho thấy ba khác biệt. `coach_profiles.certifications` và `rooms.image_urls` thành `text`, còn `classes.days_of_week` thành `smallint`. DBML gốc, từ điển dữ liệu và SQL xuất đều giữ đúng kiểu mảng.

**Đề xuất.** Giới hạn thao tác dọn cặp ngoặc vào phần thuộc tính của cột, sau đó sinh lại sơ đồ và kiểm tra ba kiểu mảng.

[Script sinh module](tools/split_dbml.js#L119) · [Chứng chỉ HLV](db/modules/1-identity.dbml#L86) · [Ảnh phòng](db/modules/2-catalog.dbml#L75) · [Ngày lặp lịch lớp](db/modules/3-scheduling.dbml#L36)

## Thứ tự xử lý

1. Chốt liên kết nguồn khi chuyển lớp và quy tắc ghi nhận doanh thu, vì hai quyết định này xác định dữ liệu phải lưu từ đơn đầu tiên.
2. Đồng bộ luồng QR về trễ với điều kiện đăng ký, rồi đưa các ràng buộc đã chốt vào migration và kiểm thử đồng thời trên PostgreSQL.
3. Bổ sung thiết kế gửi lại OTP và sửa script sinh sơ đồ module.
