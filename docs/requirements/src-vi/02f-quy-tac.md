## Quy tắc nghiệp vụ {#quy-tac}

### Danh sách quy tắc

| Mã | Quy tắc |
|---|---|
| BR-1 | Gói thành viên và lớp là hai sản phẩm **độc lập**. Đăng ký lớp không cần có gói |
| BR-2 | Không trùng giờ học của cùng học viên khi đăng ký, dời, thêm hoặc xếp bù. Tính cả đăng ký lớp miễn phí và chỗ đang giữ còn hạn thanh toán. Loại buổi đã hủy và đơn giữ chỗ đã hết hạn |
| BR-3 | Chỗ trong lớp được giữ từ lúc tạo đơn đến hết hạn đơn. Hết hạn mà chưa trả thì chỗ được nhả |
| BR-4 | Đơn hết hạn sau **15 phút** (mặc định, cấu hình qua `payment.order_expiry_minutes`), không làm mới. Hết hạn thì khách phải đăng ký hoặc mua lại |
| BR-5 | Hủy đăng ký lớp đã thanh toán trước khai giảng: nếu hủy trước mốc cấu hình (`policy.member_cancel_refund_hours`, mặc định **24 giờ**, cho phép cấu hình 0–168 giờ trước buổi đầu tiên) thì chuyển `AWAITING_REFUND` để hoàn 100% thủ công; nếu hủy sát giờ hơn mốc cấu hình thì vẫn nhả ghế nhưng **không hoàn tiền**. Vắng mặt không được bù. Ngoài ra chỉ hoàn tiền khi trung tâm hủy lớp (BR-6), khi đơn ở trạng thái "Chờ đối soát" hoặc khi có giao dịch "Trả trùng" (FR-3.6) |
| BR-6 | Trung tâm hủy lớp thì mỗi Học viên đã thanh toán chọn hoàn tiền hoặc chuyển lớp khác. Lớp mới giá bằng hoặc thấp hơn giá trị đã công nhận: chuyển miễn phí, không hoàn chênh. Giá cao hơn: trả thêm chênh lệch. Quá hạn chọn cấu hình (`class.cancel_choice_deadline_days`, mặc định **7 ngày**, cho phép cấu hình 1–30 ngày) chưa chọn thì Quản lý quyết định. Nếu đăng ký đã chuyển lớp sau đó tiếp tục bị hủy hoặc Học viên hủy trước hạn hoàn tiền (BR-5), giá trị được công nhận để tính chênh lệch chuyển tiếp hoặc hoàn tiền là giá trị nhỏ hơn giữa tổng tiền đã thực nhận trên cả chuỗi chuyển lớp và giá lớp hiện tại (lớp miễn phí 0đ có giá trị công nhận bằng 0, không hoàn) |
| BR-7 | Chỗ trong lớp được nhả khi: đơn chưa trả hết hạn, Học viên tự hủy hoặc Quản lý hủy hộ, giải phóng chỗ giữ của đơn chênh lệch khác, hoặc trung tâm hủy lớp. Ngoài ra Quản lý có thể tăng sức chứa bằng cách tăng sĩ số lớp. Chỗ trống chỉ mở lại cho bất kỳ ai đăng ký trước khi lớp vẫn ở trạng thái `Mở đăng ký` và thỏa điều kiện (hủy cả lớp không mở lại đăng ký) |
| BR-8 | Biên nhận đã phát hành không sửa, không xóa |
| BR-9 | Mỗi Học viên chỉ có **một lớp của cùng một môn** ở trạng thái đang học hoặc sắp học. Khác môn thì học song song được |
| BR-10 | Khi **mua** gói, tổng thời hạn gói còn lại (kể cả gói nối tiếp) không vượt trần do Quản lý cấu hình từ 30 đến 730 ngày, mặc định **180 ngày** (UC41). Cộng bù ngày (FR-1.16) không bị giới hạn này |
| BR-11 | Không có ví hay số dư. Mỗi khoản thanh toán gắn với đúng một đơn |
| BR-12 | Điểm danh và kết quả buổi học bị **chốt** sau 23:59 ngày diễn ra buổi. Học viên chưa được đánh dấu tính là Vắng. Sau hạn chốt chỉ Quản lý sửa |
| BR-13 | Chỉ ghi lượt vào cho tài khoản không bị khóa khi có ít nhất một gói Đang hiệu lực trong thời hạn sử dụng hoặc một đăng ký Đã đăng ký ở lớp Mở đăng ký hay Đang học, kể cả trước ngày khai giảng. Chờ thanh toán và gói chờ hiệu lực không đủ điều kiện. Ghi thêm lượt vào cũng phải kiểm tra lại. Lượt vào không làm thay đổi gói. |
| BR-14 | Sĩ số tối đa của lớp không vượt sức chứa phòng của từng buổi, kể cả khi thay đổi sát giờ |
| BR-15 | Phòng phải phù hợp với môn của khóa, kể cả khi thay đổi sát giờ |

{{BANG:Danh sách quy tắc nghiệp vụ}}

### Giờ quy định cho thao tác của Quản lý {#gio-quy-dinh}

| Thao tác | Quy định mặc định |
|---|---|
| Hủy cả lớp | Lớp chưa khai giảng và còn ít nhất **48 giờ** trước buổi đầu |
| Hủy một buổi | Còn ít nhất **12 giờ** trước khi buổi bắt đầu |
| Đổi giờ hoặc đổi phòng một buổi | Còn ít nhất **12 giờ** trước khi buổi bắt đầu |
| Đổi Huấn luyện viên, gán dạy thay | Không giới hạn, vì học viên không mất buổi |
| Đặt chặn phòng | Không giới hạn. Nếu trùng buổi đã có thì áp quy định hủy hoặc đổi buổi ở trên |
| Lớp đã khai giảng | Không hủy cả lớp, chỉ hủy hoặc đổi từng buổi |
| Ngoại lệ khẩn cấp | Manager nhập lý do 5–500 ký tự để vượt mốc báo trước khi hủy lớp chưa khai giảng (UC32, mặc định 48 giờ) hoặc thay đổi từng buổi (UC25, UC26, UC30, mặc định 12 giờ). Mọi ràng buộc khác giữ nguyên. Ghi nhật ký và thông báo ngay |

{{BANG:Giờ quy định cho thao tác của Quản lý}}

## Phân quyền {#phan-quyen}

### Cơ chế

Hệ thống phân quyền theo **quyền chi tiết gắn với vai trò** (RBAC dựa trên quyền). Bốn vai trò là cố định, mỗi tài khoản có đúng một vai trò.

1. **Quản lý** có mọi quyền và bị khóa, không chỉnh được. Như vậy không ai tự khóa mình.
2. **Quyền của Học viên** cố định, không cấu hình. Đó đều là quyền tự phục vụ.
3. Quản lý chỉ cấu hình quyền cho **Huấn luyện viên và Lễ tân**. Mỗi quyền khai báo sẵn những vai trò được phép nhận nó. Quyền không hợp với một vai trò thì không hiện ở cột của vai trò đó, nên không thể cấp sai.
4. **Quyền lõi** luôn bật, không tắt được, để vai trò đó vẫn làm được việc chính.
5. **Quyền phụ thuộc:** bật quyền con thì tự bật quyền cha, tắt quyền cha thì tự tắt quyền con.
6. **Phạm vi** (lớp mình, của mình, trong hạn chốt) là quy tắc nghiệp vụ, được kiểm tra trong mã nguồn, không nằm trong cấu hình quyền.
7. Đổi quyền có hiệu lực ngay, được ghi nhật ký, có nút "Khôi phục mặc định".
8. Không tạo vai trò mới, không cấp quyền riêng cho từng người.

### Quyền cố định

| Vai trò | Quyền |
|---|---|
| Khách | Xem khóa học, lớp đang mở, gói thành viên, hồ sơ Huấn luyện viên, giờ mở cửa. Đăng ký tài khoản |
| Học viên | Tự đăng ký, sửa hồ sơ, đổi Email, đổi mật khẩu, mua gói, đăng ký và hủy lớp, thanh toán QR. Xem lịch, kế hoạch, kết quả, nhận xét, tin của Huấn luyện viên, biên nhận của mình. Đánh giá lớp đã học. Tạo phiếu hỗ trợ |
| Mọi vai trò đã đăng nhập | Xem thông tin công khai, phòng và thiết bị của phòng |
| Huấn luyện viên (phạm vi) | Chỉ làm việc trên lớp mình phụ trách và buổi mình dạy thay. Luôn xem được lịch dạy và danh sách học viên lớp mình |

{{BANG:Quyền cố định theo vai trò}}

### Việc chỉ Quản lý làm

- Tạo, khóa tài khoản nhân sự. Phân quyền. Cấu hình hệ thống.
- Quản lý môn, khóa học, lớp, giá, lịch, phòng, thiết bị, chặn phòng, ngày nghỉ, giờ mở cửa, danh mục gói.
- Đổi Huấn luyện viên và gán dạy thay. Sửa điểm danh và kết quả sau hạn chốt. Sửa hồ sơ Huấn luyện viên và tải ảnh hồ sơ Huấn luyện viên.
- Xem nhật ký, đánh giá chi tiết, hoạt động đào tạo của mọi lớp, báo cáo đầy đủ.

### Danh mục quyền cấu hình được {#danh-muc-quyen}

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
| | `enrollment.cancel` | Chọn hoàn tiền hộ khi trung tâm đã hủy lớp (UC33), không cấp quyền hủy đăng ký (UC28) | L | Bật |
| | `schedule.view_all` | Xem lịch toàn trung tâm (HLV luôn chỉ xem lịch của chính mình) | L | Bật |
| | `class.roster_all` | Xem danh sách học viên mọi lớp | L | Bật |
| Thanh toán | `payment.cash` | Thu tiền mặt | L | Bật |
| | `payment.qr` | Tạo QR tại quầy | L | Bật |
| | `receipt.print` | In hoặc xuất biên nhận | L | Bật |
| | `receipt.void` | Hủy hoặc điều chỉnh biên nhận (cần `receipt.print`) | L | Tắt |
| | `payment.resolve` | Xem danh sách đối soát | L | Bật |
| | `refund.record` | Ghi nhận hoàn tiền | L | Tắt |
| Đào tạo | `attendance.own` | Điểm danh, ghi kết quả lớp mình | C | Lõi |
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

{{BANG:Danh mục quyền cấu hình được}}

## Vòng đời trạng thái {#vong-doi}

| Đối tượng | Trạng thái và chuyển tiếp |
|---|---|
| Tài khoản | `Chưa kích hoạt → Hoạt động ⇄ Đã khóa` |
| Gói của Học viên | `Chờ thanh toán → Đang hiệu lực → Hết hạn`. Gói nối tiếp: `Chờ thanh toán → Chờ hiệu lực → Đang hiệu lực → Hết hạn`. Đơn hết hạn hoặc bị hủy: `Chờ thanh toán → Đã hủy`. Tiền về trễ (FR-3.6): `Đã hủy → Đang hiệu lực` hoặc `Đã hủy → Chờ hiệu lực` |
| Khóa học | `Hoạt động ⇄ Ngừng mở` |
| Lớp | `Nháp → Mở đăng ký → Đang diễn ra → Kết thúc`, hoặc `Mở đăng ký → Đã hủy`. Lớp `Nháp` xóa được |
| Buổi học | Đã lên lịch → Hoàn thành hoặc Đã hủy. Loại buổi độc lập với trạng thái. Dời giữ nguyên buổi. Hủy và xếp bù giữ lịch sử buổi đã hủy, tạo buổi mới liên kết và tính lại ngày lớp trong cùng giao dịch |
| Đăng ký lớp | Lớp có phí: `Chờ thanh toán → Đã đăng ký`, hoặc `Chờ thanh toán → Hết hạn`, hoặc `→ Đã hủy` (Học viên hủy đơn chưa trả). Lớp miễn phí (0đ): tạo thẳng `Đã đăng ký` không qua đơn thanh toán. Hủy trước khai giảng: sát giờ hơn mốc cấu hình `policy.member_cancel_refund_hours` (mặc định 24 giờ) hoặc lớp miễn phí 0đ chuyển `Đã đăng ký → Đã hủy` (không hoàn tiền); trước mốc cấu hình với lớp có phí chuyển `Đã đăng ký → Chờ hoàn tiền → Đã hoàn`. Tiền về trễ cho đơn hết hạn chỉ khôi phục `Hết hạn → Đã đăng ký` khi số tiền khớp và thỏa toàn bộ điều kiện FR-3.6(a) (đăng ký `Đã hủy` không được khôi phục). Khi trung tâm hủy lớp: lớp miễn phí chuyển `Đã đăng ký → Đã hủy` (không hoàn); lớp có phí chuyển `Đã đăng ký → Chờ chọn → Đã chuyển lớp` hoặc `Chờ chọn → Chờ hoàn tiền → Đã hoàn`. Quá thời hạn chọn cấu hình (`class.cancel_choice_deadline_days`, mặc định 7 ngày): `Chờ chọn → Chờ xử lý`, sau đó Quản lý quyết định: `Chờ xử lý → Chờ hoàn tiền` hoặc `Chờ xử lý → Đã chuyển lớp` |
| Đơn thanh toán | `Chờ thanh toán → Đã thanh toán`, hoặc `→ Hết hạn`, hoặc `→ Đã hủy`. Tiền về trễ: `Hết hạn → Đã thanh toán` (đơn gói thành viên, hoặc đơn lớp thỏa toàn bộ điều kiện FR-3.6(a), với đơn chênh lệch còn yêu cầu đăng ký nguồn đang `Chờ chọn`/`Chờ xử lý`) hoặc `Hết hạn → Chờ đối soát → Đã xử lý` (khi không đủ điều kiện). Số tiền nhận không khớp đơn: `Chờ thanh toán → Chờ đối soát`. Tiền về cho đơn đã hủy: `Đã hủy → Chờ đối soát` (đăng ký đã hủy giữ nguyên `Đã hủy`). Mục cần xử lý được giải quyết: `Chờ đối soát → Đã xử lý` (chỉ ghi nhận hoàn tiền). Giao dịch trả trùng không đổi trạng thái đơn, chỉ đánh dấu giao dịch "Trả trùng" |
| Phòng | `Hoạt động ⇄ Ngừng sử dụng` |
| Chặn phòng | `Có hiệu lực → Đã hủy` |
| Phiếu hỗ trợ | `Mới → Đang xử lý → Đã xong` (cho phép `Mới → Đã xong` trực tiếp khi đã có ít nhất một phản hồi) |
| Gợi ý AI | `Đang xử lý → Xong`, hoặc `Đang xử lý → Lỗi` |

{{BANG:Vòng đời trạng thái}}

> **[Chỗ chèn hình]** Biểu đồ trạng thái cho Lớp, Đăng ký lớp, Đơn thanh toán (nếu cần).

{{HINH:Biểu đồ trạng thái lớp, đăng ký và đơn thanh toán}}

## Thông báo {#thong-bao}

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

{{BANG:Danh sách thông báo}}

Mọi tài khoản đều có Email bắt buộc nên OTP, hướng dẫn kích hoạt và thông báo ngoài ứng dụng đều gửi qua Email (không dùng SMS).

## Nhật ký thao tác {#nhat-ky}

Nhật ký lưu: người thao tác, thời điểm, loại thao tác, đối tượng, giá trị cũ và giá trị mới, lý do (nếu có). Nhật ký chỉ được thêm, không sửa, không xóa. Chỉ Quản lý xem.

| Nhóm | Thao tác được ghi |
|---|---|
| Tài khoản | Tạo, khóa, mở khóa tài khoản nhân sự. Lễ tân đăng ký hộ, khóa, mở khóa tài khoản Học viên (Học viên tự đăng ký không ghi). Sửa hồ sơ Học viên. Đổi Email. Đặt lại mật khẩu nhân sự. Tạm khóa đăng nhập do sai mật khẩu |
| Phân quyền, cấu hình | Đổi quyền của vai trò, khôi phục mặc định. Đổi giá trị cấu hình |
| Danh mục, lớp, lịch | Thêm, sửa, ngừng, mở lại hoặc xóa: môn học, khóa học, phòng, loại phòng, thiết bị, đơn vị tính, gói thành viên, ngày nghỉ, chặn phòng, lớp (kể cả xóa lớp Nháp, mở đăng ký, tăng sĩ số). Hủy lớp hoặc buổi (kèm cờ khẩn cấp và lý do). Đổi giờ, đổi phòng, dời buổi. Đổi Huấn luyện viên, gán dạy thay |
| Thanh toán | Thu tiền mặt. Xử lý đơn "Chờ đối soát". Ghi nhận hoàn tiền. Hủy hoặc điều chỉnh biên nhận. Cộng bù ngày gói. Đăng ký hộ do Lễ tân hoặc Quản lý thực hiện, hủy đăng ký hộ do Quản lý thực hiện (ghi rõ người thao tác và học viên được hỗ trợ) |
| Đào tạo | Sửa điểm danh hoặc kết quả sau hạn chốt |
| AI | Tạo gợi ý AI (`AI_RECOMMENDATION_CREATED`) và áp dụng gợi ý AI vào kế hoạch (`AI_RECOMMENDATION_APPLIED`), không lưu PII |

{{BANG:Phạm vi nhật ký thao tác}}

## Tác vụ tự động {#tac-vu-tu-dong}

Bộ lập lịch chạy các tác vụ sau. Tần suất là giá trị đề xuất cho thiết kế.

| Tác vụ | Tần suất | Kết quả |
|---|---|---|
| Hết hạn đơn & hủy QR | Mỗi phút | Đơn quá hạn chuyển `Hết hạn`, hủy QR phía payOS (tác vụ riêng `cancel-expired-order-qr`), nhả chỗ |
| Đối soát thanh toán | 5 phút (cấu hình được) | Hỏi lại dịch vụ thanh toán cho các đơn quá hạn chưa nhận webhook |
| Chuyển trạng thái lớp và buổi | Mỗi phút | Đóng đăng ký khi buổi đầu bắt đầu. Lớp sang `Đang diễn ra`, `Kết thúc`. Buổi sang `Hoàn thành` khi kết thúc |
| Chốt điểm danh | Mỗi phút (theo giờ chốt) | Khi quá `training.attendance_cutoff_time` (mặc định 23:59 ngày diễn ra buổi), học viên chưa đánh dấu được tính là Vắng, khóa sửa với Huấn luyện viên |
| Kích hoạt và hết hạn gói | Hằng ngày, 00:05 | Gói `Chờ hiệu lực` đến ngày bắt đầu chuyển `Đang hiệu lực`. Gói quá ngày hết hạn chuyển `Hết hạn` |
| Nhắc gói sắp hết hạn | Hằng ngày, 08:00 | Gửi nhắc cho gói còn trong ngưỡng cấu hình (`membership.expiry_reminder_days`, mặc định 7 ngày) và chưa có gói nối tiếp |
| Nhắc buổi học | 5 phút | Gửi nhắc cho các buổi bắt đầu sau khoảng cấu hình (`class.session_reminder_hours`, mặc định 2 giờ) |
| Cảnh báo thiếu sĩ số | Mỗi giờ | Cảnh báo Quản lý cho lớp còn trong ngưỡng cấu hình (`class.min_capacity_warning_hours`, mặc định 48 giờ) trước buổi đầu mà chưa đủ sĩ số tối thiểu |
| Mời và đóng đánh giá | Hằng ngày | Mời đánh giá lớp vừa kết thúc. Đóng đánh giá sau thời hạn cấu hình (`training.review_window_days`, mặc định 14 ngày) |
| Hạn chọn phương án khi lớp bị hủy | Hằng ngày | Đăng ký `Chờ chọn` quá thời hạn cấu hình (`class.cancel_choice_deadline_days`, mặc định 7 ngày) chuyển `Chờ xử lý` |
| Gửi thông báo | Liên tục | Gửi email theo hàng đợi, thử lại khi lỗi |

{{BANG:Danh sách tác vụ tự động}}
