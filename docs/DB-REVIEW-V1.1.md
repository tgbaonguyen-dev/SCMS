# SCMS · Database Review v1.1

## 1. Executive Summary

**Baseline được đánh giá: `origin/dev@1f65b7fdee9dbe821c13832561f2165a4589f373`.** Thiết kế đủ làm nền cho ba flow bắt buộc của một trung tâm. Có thể triển khai từng use case trên schema hiện hành. Chưa đủ căn cứ nghiệm thu tính đúng đắn của luồng mở lớp, giữ chỗ và nhận tiền khi nhiều tác nhân thao tác đồng thời.

PostgreSQL đã có chốt chặn cho hai buổi chiếm cùng phòng hoặc cùng HLV, đăng ký lặp của cùng người trong cùng lớp, trùng mã giao dịch và sửa biên nhận. Những trường hợp khó nhất lại trải qua nhiều bảng: một lần chặn phòng và một lần xếp buổi, hai lớp khác nhau mà cùng học viên đăng ký, một khoản tiền về sau khi chỗ đã nhả. Các trường hợp đó cần quyết định nghiệp vụ và giao dịch dùng chung giữa API, webhook và job. Bổ sung bảng hay trigger cho mọi trường hợp sẽ làm tăng chi phí mà chưa giải quyết được quy tắc nào được phép ngoại lệ.

Hai phát hiện ảnh hưởng trực tiếp đến số liệu tài chính: EF biểu diễn một biên nhận gốc chỉ có một bản liên kết, trong khi SQL cho nhiều bản điều chỉnh; UC37 có thể cấp quyền lợi và phát hành biên nhận cho đơn `RESOLVED`, còn UC39 chỉ ghi nhận đơn đã thanh toán. Cần duyệt cách tính trước khi dùng báo cáo doanh thu để đối soát. Xem các ca nghiệm thu trong mục 14.

## 2. Review Scope and Baseline

| Nguồn | Phiên bản và vai trò |
|---|---|
| SRS tiếng Việt | v0.7, đề bài qua ma trận Phụ lục A, FR/BR/NFR, 50 UC, các giả định trong phụ lục. Đề bài gốc của môn được phân biệt với quyết định nhóm. [SRS] |
| Thiết kế | Bản lưu v1.0 ngày 30/11/2026, bản hiện hành v1.1 ngày 02/12/2026, DBML gốc, module, CHANGELOG và DESIGN. [V10] · [DBML] · [CHANGE] · [DESIGN] |
| Bản vật lý và ánh xạ | Đọc SQL, seed, entities, AppDbContext, middleware và model tests trực tiếp tại commit baseline. [SQL] · [EF] · [TEST] |
| Artifact ngoài Git | `../scms-erd-v1-1.html` tính từ repo root, SHA-256 `1f4ea8280fddfdaec3a7a4195fd6b201febd1a3f42ee14bbcf7a6849dd38adb8`. Đã đối chiếu nguồn SVG, badge, đường nối, thuyết minh, script, JSON và panel ẩn. |
| Review đối chiếu | [Bài review v1.0](DB-REVIEW.md) thuộc nhánh `docs/db-erd-review` tại `979ba0a`. Các nguồn trong bài hiện tại được ghim theo commit vì cây file trên nhánh review khác cây file baseline. |

Từ `140fa13` đến `1f65b7f` có 59 file thay đổi, chủ yếu thêm schema, scaffold và middleware. DBML, SRS, CHANGELOG và DESIGN giữ nguyên trong **khoảng commit này**. Việc đổi mô hình **từ v1.0 sang v1.1** đã diễn ra trước đó. [DIFF]

## 3. Review Methodology

**VERIFIED FACT** là nội dung đọc được trong nguồn nêu kèm. **INFERENCE** là hệ quả suy ra từ nguồn, chẳng hạn hai giao dịch cùng thấy còn một chỗ. **UNKNOWN** là câu hỏi chưa có quyết định hoặc chứng cứ thực thi. **PROPOSAL** là giải pháp hay ca nghiệm thu chờ nhóm duyệt. Trong mục 14, cột bằng chứng trình bày sự kiện, kịch bản và tác động là suy luận, hướng xử lý và tiêu chí đạt là đề xuất.

| Cấp chứng cứ | Ví dụ về chỗ cuối | Kết luận có thể dùng |
|---|---|---|
| SRS | UC27 và NFR-2 yêu cầu không vượt sĩ số | Điều người dùng được bảo đảm |
| DBML | Một enrollment thuộc một member và một class, có ghi chú unique một phần | Ý định mô hình |
| SQL / EF | SQL đã khai báo partial unique theo cặp, EF ánh xạ index có điều kiện | Cấu trúc biểu diễn được và DDL sẽ kiểm tra điều gì khi áp dụng |
| Thực thi | Cần hai transaction PostgreSQL độc lập, đồng bộ thời điểm tranh chỗ, kiểm tra dữ liệu sau commit | **UNKNOWN trong phiên này** |

Đối chiếu tên bảng/cột, kiểu sau quy đổi enum, nullability, đích FK, predicate thực của index, hành vi xóa, navigation EF và UC ở nhánh thành công lẫn ngoại lệ. Đọc test để xác định **nó kiểm tra điều gì**. HANDOFF ghi smoke-test Docker và 25 unit test pass; đây là kết quả nhóm báo cáo. Phiên review chỉ kiểm tra tĩnh, chưa chạy DDL, test, benchmark hoặc service. [HANDOFF] · [TEST]

## 4. Database Architecture Overview

Một trung tâm, UTC+7, VND; một PostgreSQL 17 phục vụ monolith .NET. Đường đi dữ liệu là Controller → Service → Repository/EF → PostgreSQL. Service sở hữu nghiệp vụ và Unit of Work. Thiết kế DB-First dùng DDL vật lý rồi scaffold model; DBML cung cấp từ điển và mô hình logic. Quy ước gọi SaveChanges một lần giúp gom các lệnh ghi, nhưng các lần đọc để kiểm tra trước đó vẫn cần ranh giới transaction phù hợp. Hangfire dự kiến dùng schema riêng cho job. [DESIGN] · [BACKEND] · [NFR]

**Mô hình khái niệm.** Trung tâm bán hai sản phẩm độc lập: quyền sử dụng gói theo ngày và chỗ học cả lớp. Môn có nhiều khóa mẫu; một khóa mở nhiều lớp; một lớp sinh nhiều buổi. Học viên mua một gói hoặc đăng ký một lớp. Order định danh khoản phải thu, Payment ghi từng khoản thực nhận, Invoice ghi chứng từ đã phát hành và RefundRecord ghi việc hoàn bên ngoài. Vì một đơn có thể nhận thêm tiền sau lần thu đầu, số đơn, số giao dịch và số biên nhận là ba đại lượng khác nhau.

**Mô hình logic.** DBML và DDL khớp 42 bảng, 404 cột và đích của 89 FK. Hai JSON nội tuyến trong HTML phục vụ giấy phép và bản địa hóa. SVG có 57 đường cho 89 cột FK; ví dụ hai đường nghiệp vụ về enrollment đích/nguồn của order dùng chung cặp bảng. Có 2 profile dùng PK đồng thời là FK đến user, cho phép mỗi user có 0 hoặc 1 profile từng loại. SQL khai báo self-FK nullable, unique cho enrollment đã chuyển. Lực lượng số trong sơ đồ không thay thế predicate SQL, điển hình là mỗi user có nhiều membership nhưng tối đa một dòng ACTIVE. [DBML] · [SQL]

## 5. Changes from v1.0 to v1.1

| Thay đổi | Hệ quả có thể kiểm tra |
|---|---|
| 43 → 42 bảng, vẫn 7 nhóm | Bỏ `notification_deliveries` và hai enum giao vận. Trách nhiệm retry SMS/email chuyển sang Hangfire; nội dung cần để gửi lại OTP vẫn cần thiết kế. |
| Khóa, chuỗi và thời gian | ID theo tải, tiền `bigint`, enum chuỗi, văn bản tự do `text`, lịch tuần ISO 1–7. Độ dài nghiệp vụ của nội dung phải kiểm tra ở backend. |
| Lịch, gói và đăng ký | Session thêm DRAFT, mốc nhắc/chốt. Class thêm mốc kết thúc/cảnh báo. Membership chụp giá và số ngày. Order chênh lệch có hai FK nguồn và mốc đối soát. |
| Bảo toàn lịch sử | Bảy bảng có `deleted_at`, audit nhận ID chuỗi/ghép và mã tra cứu. Payment bổ sung dữ liệu xử lý trả trùng. OTP phân biệt đã xác minh với đã tiêu thụ. |
| DDL và EF sau `140fa13` | Đã có SQL PostgreSQL đầy đủ hơn bản xuất v1.0, seed, 41 class entity và một join table ánh xạ ngầm. Middleware phân biệt unique, exclusion và optimistic concurrency. |

Nguồn cho thay đổi phiên bản và thay đổi implementation. [CHANGE] · [V10] · [DIFF] · [MW]

## 6. Business Requirements Coverage

| Yêu cầu | Dữ liệu và điểm kiểm tra nghiệp vụ | Mức bao phủ |
|---|---|---|
| Flow 1 · Thành viên và gói | User/profile, trạng thái kích hoạt, RBAC, OTP, token; plan và từng lần mua, bù ngày, lượt vào. Check-in chỉ thống kê theo BR-13. | Có mô hình và DDL. Kiểm tra lịch hiệu lực, quyền xem hồ sơ và gửi nhắc còn cần service/job. |
| Flow 2 · Đăng ký và lịch | Môn → khóa → lớp → buổi. Phòng–môn, closure, HLV thực tế, enrollment, giữ chỗ và hạn đơn. | DDL bảo vệ xung đột buổi với buổi. Kiểm tra liên bảng, quyền khẩn cấp và đăng ký đồng thời còn mở. |
| Flow 3 · Thanh toán và báo cáo | Đơn, thực thu, trả trùng, biên nhận gốc/bản sau và hoàn tiền; tổng hợp theo loại đơn, người thu, kỳ. | Có nguồn dữ liệu. Số thuần theo kỳ phụ thuộc quyết định về khoản bất thường và quy tắc đếm một lần. |
| Flow 4 · Đào tạo đã chọn | Điểm danh, kết quả, plan có phiên bản, nhận xét, tin nhắn, đánh giá và chỉ số. | Đủ hạt dữ liệu theo buổi/người. Điều kiện tham gia, hạn sửa và quyền HLV cần kiểm tra theo ngữ cảnh. |
| Flow 5 · AI đã chọn | Consent ở profile, context, kết quả, trạng thái và cờ tính hạn mức. | Hỗ trợ luồng gợi ý cho HLV. Consent và ẩn danh phải được kiểm tra tại thời điểm gửi. |
| Flow 6 · Trợ lý cho học viên | SRS v0.7 giới hạn phạm vi. | Ngoài phạm vi phiên bản; không dùng làm lý do thêm bảng chat. |

Manager vận hành và xem báo cáo; Receptionist làm hộ theo quyền; Coach chỉ thao tác lớp/buổi phụ trách; Member chỉ truy cập dữ liệu của mình. Các FK tới `users.id` xác định người liên quan, còn quyền hành động, vai trò và phạm vi phải được chứng minh ở từng use case. [SRS] · [BR] · [NFR]

## 7. Data Modeling and Normalization

| Mức | Phụ thuộc và đánh giá |
|---|---|
| 1NF | Bảng chính có hạt dữ liệu rõ ràng. Theo cách hiểu quan hệ cổ điển, danh sách ngày học, ảnh và chứng chỉ là thuộc tính đa trị; PostgreSQL xử lý mỗi mảng như một giá trị kiểu riêng. Chấp nhận khi đọc/ghi cả danh sách. Nếu cần lịch sử từng chứng chỉ hoặc quyền trên từng ảnh thì quan hệ con mới có lợi. `room_sports` đã tách đúng vì cần join và ràng buộc theo từng cặp. |
| 2NF | `(room_id,equipment_id) → total_qty,broken_qty`; tên/đơn vị thiết bị nằm riêng ở equipment. `(message_id,member_id) → seen_at`, nội dung chỉ nằm ở message. Bốn PK ghép (gồm cả role_permissions và room_sports) tránh lặp thông tin của một phía. |
| 3NF | `class_id → course_id → sport_id`; không sao chép sport vào session hay enrollment. Phòng/HLV của session có thể khác mặc định lớp, nên đây là dữ kiện độc lập. Giá và thời hạn đã mua, tên người nộp trên biên nhận, HLV được đánh giá là snapshot có ý nghĩa theo thời điểm. Đọc lại danh mục hiện tại để thay snapshot sẽ làm sai lịch sử. |
| BCNF và ngoại lệ | Với room_sports, cặp khóa là định danh tự nhiên, không thấy định thức phi khóa nào từ quy tắc đã cung cấp. Unique có điều kiện trên enrollment không biến `(class_id,member_id)` thành candidate key trên toàn bộ lịch sử. Chưa đủ tập phụ thuộc hàm để chứng nhận BCNF toàn hệ thống. |
| Dữ liệu dẫn xuất | BMI, tỉ lệ eo/hông, cờ sức khỏe, ngày kết thúc lớp và trạng thái hiện hành có nguy cơ lệch dữ liệu gốc. SQL kiểm tra miền số nhưng không chứng minh BMI khớp cân nặng/chiều cao. Cần một đường ghi nhất quán và ca cập nhật lại. `audit_logs.old_values/new_values` và JSON context là ảnh chụp lịch sử có chủ đích. |

## 8. PostgreSQL Physical Design

**Khóa và kiểu.** Kiểm theo PK thực tế: 30 PK đơn int, 5 bigint, 2 smallint, một khóa chuỗi và bốn khóa ghép. FK trỏ profile và các actor có optionality khác nhau; actor hệ thống trên audit có thể NULL, coach trên session thì bắt buộc. `date` mô tả ngày gói/ngày lễ, `time` cho giờ lặp, `timestamptz` cho lần diễn ra. Cần chuyển ngày nghiệp vụ theo UTC+7 ở biên ứng dụng, nhất là cutoff, doanh thu và job nửa đêm. `numeric` phù hợp số đo có phần lẻ; `bigint` VND không cần làm tròn tiền ở từng phép cộng. [SQL] · [NFR]

**Ràng buộc và đường truy vấn.** Functional unique theo `LOWER(BTRIM(name))` và predicate chưa xóa bảo vệ tên khóa trong môn. GiST trên room/coach và khoảng giờ kết hợp toán tử bằng với giao khoảng; B-tree trên `(room_id,starts_at)`, `(coach_id,starts_at)` phục vụ tra lịch. Khoảng ngày lễ đóng hai đầu; khoảng giờ buổi dùng mặc định nửa mở. Phiên 18–19h và 19–20h có thể nối tiếp. Refund có bốn index **đơn**. Thêm index có chi phí ghi và lưu trữ, đặc biệt trên log tăng liên tục. [SQL]

**Hiệu năng chưa đo.** Lấy lịch tuần nên giới hạn thời gian và tài nguyên trước khi join; kiểm tra học viên dùng index `enrollments(member_id)`, sau đó join class/session cho các đăng ký liên quan. Lọc ngày báo cáo bằng khoảng thời gian tương ứng UTC, tránh nhân dòng khi join payments với nhiều invoices/refunds. PROPOSAL: với tải demo 50 người đồng thời, đo p95 so với NFR-19, độ trễ webhook so với NFR-20 và kế hoạch `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu đại diện. Chỉ cân nhắc index bổ sung, BRIN/partition cho audit hay cache sau khi có phân bố và truy vấn chậm; chưa có số liệu biện minh thay đổi. [NFR]

## 9. Module-by-Module Assessment

Mỗi dòng là một bảng vật lý ở baseline. “Cần kiểm” chỉ ra quy tắc ở tầng khác hoặc ca nghiệm thu, không phải kết luận đã có lỗi khi chạy. [DBML] · [SQL]

| Module / bảng | Hạt dữ liệu, khóa hoặc ràng buộc đã đọc | Điểm cần kiểm theo nghiệp vụ |
|---|---|---|
| Identity · `roles` | Một vai trò seed, code unique. | Bốn vai trò cố định; gán một role/user. |
| `users` | Tài khoản, phone unique, role bắt buộc, người tạo có thể NULL. | Phân biệt tài khoản chưa kích hoạt với bị khóa; thu hồi phiên khi đổi thông tin xác thực. |
| `member_profiles` | PK/FK user_id, member_code unique, PAR-Q+ JSONB, consent. | Không suy ra quyền đọc sức khỏe chỉ vì được xem danh sách lớp; kiểm tra liên hệ khẩn cấp theo tuổi. |
| `coach_profiles` | PK/FK user_id, chứng chỉ dạng mảng và giới hạn năm kinh nghiệm. | Hồ sơ công khai khác phạm vi dữ liệu học viên của HLV. |
| `permissions` | Quyền có mã unique, parent_id tự tham chiếu. | FK không chứng minh cây không chu trình hay quyền cha đã bật. |
| `role_permissions` | PK role–permission, CHECK quyền lõi phải enabled. | Phân biệt mặc định với giá trị hiện thời; đổi quyền cần audit. |
| `otp_codes` | OTP theo phone/purpose, code_hash, expires/verified/consumed. | Hai bước xác minh và tiêu thụ; chỉ lần hợp lệ được dùng, retry gửi phải hết hiệu lực đúng hạn. |
| `refresh_tokens` | Token hash unique, user, hết hạn và revoked_at. | Nhiều thiết bị; vô hiệu hóa đúng tập phiên theo hành động tài khoản. |
| Catalog · `sports` | Môn, tên unique chuẩn hóa khi còn tồn tại. | Ngừng dùng và xóa mềm có điều kiện khác nhau khi đã có khóa. |
| `courses` | Một khóa mẫu/môn, 1–100 buổi, tên duy nhất trong môn chưa xóa. | UC22 khóa sửa khi có lớp OPEN/ONGOING; kiểm tra cùng lúc mở lớp. |
| `rooms` | Một phòng, tên unique, sức chứa 1–500, ảnh mảng. | INACTIVE chặn xếp mới; lịch đã có tiếp tục tra được. |
| `room_sports` | PK phòng–môn, EF ánh xạ many-to-many. | Kiểm tra môn của khóa tại thời điểm chọn/đổi phòng. |
| `equipment` | Danh mục thiết bị, tên chuẩn hóa unique, nhóm và đơn vị. | Đổi tên một lần cho các phòng; không trộn với tồn kho. |
| `room_equipment` | PK phòng–thiết bị, 0 ≤ hỏng ≤ tổng. | Báo hỏng dẫn tới phiếu; số hỏng không tự tạo closure. |
| `room_closures` | Một khoảng/room, ends_at > starts_at, ACTIVE/CANCELLED. | Cho phép chặn lên buổi cũ có xác nhận; ngăn buổi mới sau đó. |
| `holiday_closures` | Một kỳ nghỉ toàn trung tâm, GiST loại trừ trùng ngày chưa xóa. | Sinh lịch bỏ ngày nghỉ; lịch đã tồn tại đi qua luồng xử lý của UC26. |
| Scheduling · `classes` | Một đợt mở/khóa, HLV/phòng mặc định, giá, capacity, quy tắc lặp, xmin. | Cảnh báo ít người không tự hủy lớp. Tăng capacity phải xét phòng từng buổi. |
| `sessions` | Một buổi/lớp, unique class–seq_no, phòng và HLV thực, hai exclusion. | DRAFT chưa giữ tài nguyên; đổi một buổi không ghi đè mẫu của lớp. |
| Membership · `membership_plans` | Danh mục, giá > 0, thời hạn 1–180, cờ bán, xóa mềm. | Ngừng bán vẫn giữ lịch sử các lần mua. |
| `memberships` | Một lần mua/user/plan, snapshot giá–số ngày, tối đa một ACTIVE/user. | Nhiều lần mua và nhiều gói chờ là hợp lệ; kiểm tra khoảng nối tiếp. |
| `membership_adjustments` | Một lần cộng 1–90 ngày, lý do và người thao tác. | Cộng vào gói cuối, cập nhật hạn và lịch sử cùng transaction. |
| `check_ins` | Một lượt vào, FK member và người ghi. | BR-13 cho phép thống kê độc lập với attendance và hạn gói. |
| Billing · `enrollments` | Đăng ký cả lớp, partial unique trên cặp lớp–người và self-FK đích. | Phân biệt đang giữ, đã học, hết hạn, chờ quyết định; lớp miễn phí thành công ngay. |
| `orders` | Khoản phải thu có code unique, CHECK đúng target theo loại; hai FK nguồn. | Khi chuyển lớp kiểm tra quyền sở hữu và trạng thái cả nguồn lẫn đích. |
| `payments` | Mỗi lần thực nhận thuộc một order; provider_txn_id unique khi có, xmin. | Phân biệt một webhook lặp và hai giao dịch tiền thật; tiền mặt cần kiểm soát người thu. |
| `invoices` | Một chứng từ, số unique, original_id nullable, trigger bất biến. | Nhiều bản điều chỉnh có thể cùng gốc; tối đa một VOID/gốc. |
| `refund_records` | Một hoàn tiền, CHECK đúng một nguồn order/enrollment/payment. | Ràng buộc chọn nguồn chưa bảo vệ số lần hoặc tổng tiền được hoàn cho cùng nguồn. |
| Training · `attendances` | Một trạng thái điểm danh/buổi/người, unique cặp. | Chỉ người có quyền dự buổi; sửa sau cutoff theo vai trò và audit. |
| `session_results` | Một kết quả/buổi/người, mức 1–5, metrics JSONB. | Đối chiếu điểm danh có mặt; Lễ tân điểm danh hộ không được ghi kết quả. |
| `training_plans` | Plan theo lớp và member tùy chọn, NULL mang nghĩa cả lớp. | Index cặp không tuyên bố duy nhất; số plan hiệu lực đồng thời cần theo UC44. |
| `training_plan_versions` | Unique plan–version_no, ngày hiệu lực hợp lệ. | Hai lần sửa đồng thời không được mất phiên bản; xử lý lỗi unique/tải lại. |
| `progress_notes` | Nhận xét có coach, class, member, deleted_at. | Phạm vi được giao, giới hạn chỉnh sửa 24h, truy vấn lịch sử. |
| `coach_messages` | Tin/bài tập theo class, cờ gửi cả lớp, hạn nộp tùy chọn. | Giữ danh sách nhận theo thời điểm phát hành. |
| `coach_message_recipients` | PK message–member, seen_at theo người. | Đánh dấu đã xem không được làm thay người khác. |
| `class_reviews` | Unique class–member, hai điểm 1–5, coach_id chụp đối tượng đánh giá. | Hạn 14 ngày từ lúc kết thúc, ngưỡng công khai theo cấu hình. |
| `body_measurements` | Lần đo theo member/ngày, CHECK miền, cặp huyết áp, ít nhất một số đo. | Kiểm tra công thức dẫn xuất và phạm vi xem/sửa từng người. |
| `ai_recommendations` | Một yêu cầu, context/result JSONB, trạng thái và cờ tính lượt. | Có consent, lọc ngữ cảnh, giới hạn theo HLV/ngày; lỗi phải hoàn lượt đúng một lần. |
| Support/System · `support_tickets` | Chủ phiếu khác người tạo hộ; FACILITY đòi cả room và equipment. | Hai FK riêng không chứng minh thiết bị thuộc đúng phòng đã chọn. |
| `support_ticket_replies` | Phản hồi theo ticket/author với status_after tùy chọn. | Đổi trạng thái và lưu lời phản hồi phải nguyên tử, theo NEW → IN_PROGRESS → DONE. |
| `notifications` | Thông báo trong ứng dụng/user, read_at. | Chỉ người nhận được đọc/đánh dấu; job gửi ngoài có vòng đời riêng. |
| `audit_logs` | Append-only qua trigger hàng; actor có thể NULL, id đối tượng dạng chuỗi. | Ghi nguyên nhân và giá trị cũ/mới trong transaction; lọc trường nhạy cảm. |
| `system_settings` | PK key, value/default_value lưu text, có value_type, group và xmin. | Kiểm tra kiểu/miền ở service, đồng thuận tên khóa và phạm vi concurrency. |

### Vòng đời và điều kiện chuyển

| Đối tượng | Chuyển trạng thái và tác nhân | Dữ liệu phải đi cùng |
|---|---|---|
| Class / Session | Manager mở DRAFT → OPEN, job chuyển ONGOING rồi FINISHED; hủy lớp đang mở theo UC32. Session DRAFT → SCHEDULED khi mở, sau đó COMPLETED hoặc CANCELLED. | Ghi mốc thực tế và lý do tương ứng; không tính buổi CANCELLED vào giữ tài nguyên. Xóa lớp Nháp là thao tác khác hủy lớp mở. |
| Enrollment | Lớp có phí giữ PENDING_PAYMENT rồi ENROLLED, EXPIRED hoặc CANCELLED. Khi trung tâm hủy, ENROLLED → AWAITING_CHOICE; quá hạn → PENDING_DECISION. Chọn chuyển → TRANSFERRED; chọn hoàn → AWAITING_REFUND → REFUNDED. | Xác nhận nguồn chỉ khi đích thành công. Đơn chênh lệch hết hạn nhả chỗ đích, giữ trạng thái chờ ở nguồn; tự hủy lớp đã trả theo UC28 không hoàn. |
| Membership | PENDING_PAYMENT → ACTIVE hoặc PENDING_START → ACTIVE → EXPIRED. Hủy/hết hạn đơn có thể đưa gói sang CANCELLED; tiền đúng về trễ có đường khôi phục. | Tính ngày từ chuỗi tại lúc nhận tiền theo snapshot; ghi cộng bù có lý do riêng. Thời hạn một gói khác trần tổng ngày còn lại khi mua. |
| Order / Payment / Invoice | PENDING → PAID, EXPIRED hoặc CANCELLED. Các ngoại lệ đi qua NEEDS_REVIEW → RESOLVED; tiền thực nhận thêm có thể là payment trùng giữ nguyên trạng thái order. | Phân biệt thời điểm thu, giải quyết, phát hành và hoàn. VOID/ADJUSTMENT thêm chứng từ liên kết, không sửa chứng từ gốc. |

Nguồn trạng thái và nhánh ngoại lệ. [BR] · [UC15] · [UC33] · [UC35] · [UC37] · [UC38]

## 10. Scheduling and Conflict Resolution

**Q65 là quyết định đã chốt.** Manager chọn phòng lúc tạo lớp và đổi phòng. Hệ thống lọc tập phòng hợp lệ, cho xem xung đột theo buổi, rồi kiểm tra lại khi ghi. Không chấm điểm, gợi ý hay tự gán phòng. Giờ mở cửa theo thứ chỉ để thông tin theo UC41; ngày nghỉ toàn trung tâm và khoảng chặn phòng mới có quy tắc tác động đến lịch. [Q65] · [UC23] · [UC30] · [UC41]

1. **Sinh bản xem trước.** Từ start_date theo ngày địa phương, duyệt các ngày trùng bộ thứ ISO, bỏ ngày lễ còn hiệu lực, sinh đủ standard_sessions và suy ra end_date. Ví dụ lịch thứ 2/4, nếu thứ 4 nghỉ lễ thì lấy ngày lặp kế tiếp để đủ buổi. Duyệt theo ngày có chi phí tuyến tính với số ngày khảo sát; chuẩn hóa bộ thứ tránh nhân đôi ngày. Lưu seq_no và tài nguyên thực từng buổi, giữ thay đổi riêng khi xem trước. UC23 yêu cầu báo buổi lỗi nếu trùng lịch hoặc phòng bị chặn, không tự dời mọi loại xung đột như ngày lễ.
2. **Interval overlap và interval search.** Với khoảng nửa mở, A giao B khi `A.start < B.end` và `B.start < A.end`. Kiểm tra cả buổi bắt đầu trước cửa sổ nhưng kết thúc bên trong. Với một phòng đã chọn, thu hẹp theo room_id và cửa sổ thời gian, xét trạng thái và khoảng giao; tương tự cho HLV thực dạy. Ưu tiên truy vấn tập hợp cho cả bản xem trước, dùng phạm vi GiST khi phù hợp. B-tree trên thời điểm bắt đầu giúp thu hẹp ứng viên, không tự chứng minh hai khoảng không giao nhau.
3. **Constraint filtering.** Lọc phòng hoạt động, môn tương thích, capacity theo chính sách đã duyệt, loại closure ACTIVE và session giữ tài nguyên. Báo lỗi theo phòng/HLV/buổi để Manager sửa. Khi đổi từ phòng A sang B, bỏ chính session đang sửa khỏi truy vấn xung đột; khi mở lớp, kiểm toàn bộ tập buổi trong cùng giao dịch. Loại bỏ bản Nháp khác khỏi phần giữ tài nguyên theo thiết kế SQL. Kiểm tra lịch học viên cần đối chiếu enrollment của các lớp khác, độc lập với kiểm tra HLV.
4. **Điều chỉnh sau mở.** UC31 đổi HLV chính cho các buổi chưa diễn ra, giữ các buổi đã có HLV dạy thay, giữ lịch sử buổi trước. Gán dạy thay chỉ đổi session tương ứng. UC25 cho danh sách buổi bị closure mới ảnh hưởng; query theo giao khoảng có thể dựng danh sách hiện thời mà chưa cần bảng liên kết. UC26 dời xuống cuối khóa phải cập nhật end_date sau khi kiểm tra ngày nghỉ và tài nguyên. Hủy buổi theo UC30 không tự sinh buổi bù. Ghi audit và phát thông báo cho đúng người sau khi thao tác thành công. [UC25] · [UC26] · [UC30] · [UC31]

| Thuật toán | Phù hợp ở đâu | Quyết định phạm vi |
|---|---|---|
| Interval overlap / interval search | Kiểm tra cặp khoảng và tìm tập buổi/closure liên quan bằng index. | Cần trong thiết kế hiện tại; không cần xây cây khoảng riêng trong bộ nhớ. |
| Constraint filtering | Loại từng phòng vi phạm và trả lý do; Manager giữ quyền chọn. | Cần theo Q65. |
| Greedy | Lấy ngày lặp hợp lệ tiếp theo để sinh đủ buổi theo UC23 là quy tắc tất định. Greedy chọn phòng trống đầu tiên lại tự ra quyết định và có thể làm bế tắc buổi sau. | Chỉ dùng duyệt ngày như đặc tả. |
| MRV | Nếu có bài toán phân công, thử buổi còn ít phòng khả thi nhất trước. MRV là heuristic chọn biến, tự nó không tìm lời giải. | Ngoài Q65. |
| Backtracking | Thử phòng rồi quay lui khi xung đột; không gian xấu nhất tăng theo số tổ hợp phòng và buổi. | Chỉ xem xét khi có yêu cầu xếp nhiều lớp tự động. |
| Constraint programming | Biến phòng/HLV/slot, ràng buộc cứng và hàm mục tiêu có thể giải bài toán xếp tài nguyên toàn cục. | Cần thay đổi yêu cầu, dữ liệu ưu tiên, cách giải thích kết quả và tiêu chí đánh giá. Không cần cho flow hiện hành. |

## 11. Transaction and Concurrency Assessment

**PROPOSAL.** Với một trung tâm, bắt đầu bằng transaction ngắn và khóa dòng trên tài nguyên ổn định. Khóa phải có ở **mọi đường ghi liên quan**. Khóa các closure hoặc enrollment hiện có sẽ bỏ lọt trường hợp đối thủ sắp chèn dòng đầu tiên. Có thể dùng `SERIALIZABLE` với retry toàn bộ transaction thay thế cho một số giao thức khóa, nhưng phải tái đọc, tái kiểm tra, và bảo đảm tác dụng bên ngoài chỉ xảy ra một lần. Không suy ra mức cô lập thực tế từ sơ đồ.

| Giao dịch | Đơn vị cần nhất quán và kết quả sau commit |
|---|---|
| Mở lớp | Khóa lớp; xác nhận vẫn DRAFT. Khóa các phòng liên quan theo thứ tự ổn định và kiểm tra lại closure; chuyển toàn bộ buổi sang SCHEDULED và lớp sang OPEN. GiST là hàng rào cuối cho cả phòng và HLV. Một buổi lỗi phải rollback cả lớp. |
| Đổi buổi hoặc thêm closure | Khóa cùng dòng phòng ở cả hai luồng; nếu đổi phòng, khóa cả cũ/mới theo ID tăng dần. Đọc lại sau khi lấy khóa. Nếu buổi có trước, trả danh sách cần xác nhận; nếu closure có trước, từ chối xếp mới. Nếu danh sách ảnh hưởng đổi từ lúc preview, yêu cầu xác nhận đúng tập mới. |
| Giữ/nhả chỗ và chuyển lớp | Khóa lớp liên quan để bảo vệ tổng chỗ, khóa member để bảo vệ điều kiện xuyên lớp. Đếm ENROLLED và giữ chỗ còn hiệu lực, đối chiếu thời điểm hết hạn và xử lý release idempotent. Kiểm tra OPEN, lịch, môn, sức chứa, trạng thái nguồn rồi mới ghi order/enrollment/audit. Lớp miễn phí bỏ bước order. |
| Ghi tiền, cộng bù hoặc chạy job | Khóa order và các bản ghi liên quan theo cùng quy ước với các đường ghi khác. Xác nhận provider_txn_id, phân biệt bản gửi lại với giao dịch thật thứ hai, thay đổi quyền lợi và chứng từ trong một commit. Với gói, mọi luồng mua/kích hoạt/bù/ngày hết hạn cùng tuần tự hóa theo member. Giữ liên kết nguồn tới khi chênh lệch thanh toán thành công. |

Thống nhất **một thứ tự khóa toàn hệ thống** cho các thao tác chạm nhiều loại tài nguyên; khóa nhiều ID cùng loại theo thứ tự tăng dần. Khi tập người/lớp chưa biết trước, đọc để xác định ứng viên, lấy khóa, đọc lại tập và thử lại nếu đã đổi. Giới hạn số lần retry, ghi nhận conflict rõ cho người dùng. Khóa theo một khóa advisory chung dễ kiểm tra nhưng vô hiệu hóa song song giữa các lớp độc lập. Khóa fine-grained tăng thông lượng đổi lấy yêu cầu kỷ luật cao hơn. Bảng reservation có thể hữu ích nếu xuất hiện đặt phòng độc lập hay nhiều loại tài nguyên mới; với UC25 nó vẫn phải phân biệt closure đặt sau với buổi đặt sau. Chưa có căn cứ thay toàn bộ mô hình lịch.

Job nhắc buổi/hết gói, hết hạn đơn và đối soát phải chịu được chạy lại. Timestamp “đã gửi” giúp tìm ứng viên, nhưng crash giữa ghi DB và gửi SMS/email có thể làm mất hoặc lặp thông báo. Dùng job bền vững với khóa nghiệp vụ/dedupe, xử lý sau commit; nếu enqueue và ghi nghiệp vụ tách transaction, cần cơ chế quét bù. Chỉ cân nhắc transactional outbox nếu yêu cầu bảo đảm giao nhận vượt khả năng đã kiểm chứng của cấu hình Hangfire. [BR] · [NFR]

## 12. EF Core Mapping Assessment

- **VERIFIED FACT.** `room_sports` dùng skip navigation qua shared entity. 41 class vẫn bao phủ 42 bảng. Với `User → Membership/Order`, EF đã sửa thành 1:N và có test metadata. Self-reference `Invoice.Original` còn dùng WithOne dù unique SQL chỉ áp dụng cho VOID. [EF] · [TEST]
- **VERIFIED FACT.** `Class, Order, Payment, SystemSetting` dùng system column xmin làm concurrency token. SaveChangesAsync cập nhật UpdatedAt theo UTC cho entity modified có property tương ứng. xmin bảo vệ ghi đè trên cùng dòng; việc hai request chỉ chèn enrollment mới không tự làm xmin của class thay đổi. [CUSTOM]
- **VERIFIED FACT.** Global query filters chỉ áp dụng cho HolidayClosure, ProgressNote, BodyMeasurement. Các truy vấn danh mục Sport, Course, MembershipPlan và Class phải lọc deleted_at tường minh để các JOIN lịch sử vẫn đọc được cha. HANDOFF còn nhắc file Custom riêng; mã cuối ở cùng AppDbContext.cs. [CUSTOM] · [BACKEND]
- **INFERENCE.** Scaffold lại có thể mất custom mapping/filter. Đối chiếu metadata và hành vi query sau mỗi lần scaffold, đặc biệt 1:N có partial unique, join table và SQL ngoài khả năng biểu đạt của model. Middleware ánh xạ exclusion sang 409; cần test transaction sử dụng PostgreSQL thật mới xác nhận đường đi từ DB đến response. [TEST] · [MW]

## 13. Security and Data Integrity

Phân quyền theo role/permission, scope theo owner, lớp và **ngày HLV dạy thay**. FK hợp lệ vẫn có thể nối người dùng sai vai trò hoặc sai lớp. Kiểm tra scope tại service trước khi truy vấn dữ liệu sức khỏe, cả ở API export và khi tạo AI context; dùng DTO chỉ chọn trường cần thiết. Có consent chưa đủ nếu snapshot hay ghi chú tự do còn chứa thông tin nhận dạng. Đề xuất ca âm cho lễ tân, HLV lớp khác, HLV dạy thay sau ngày dạy và học viên đã rút consent. [NFR] · [UC31]

`otp_codes.code_hash` và `refresh_tokens.token_hash` hỗ trợ lưu bí mật ở dạng băm. Quyền xem job payload, thời hạn lưu và chính sách bỏ retry sau expiry vẫn cần quy định. Với audit/invoice, trigger được khai báo ở cấp hàng cho UPDATE/DELETE. Khả năng bảo vệ còn phụ thuộc quyền DB của ứng dụng và quyền quản trị; chưa kiểm chứng vai trò vận hành thực tế. Nên tách quyền runtime và triển khai schema, chỉ cho ghi sự kiện audit thuộc danh mục, che token, OTP, dữ liệu sức khỏe và payload ngân hàng khỏi bản sao audit/log. Actor NULL dành cho hệ thống; thao tác khẩn cấp cần actor, lý do và thực thể đích rõ ràng. [SQL] · [NFR]

Ràng buộc một bảng có thể xử lý điều kiện số lượng hỏng, nguồn hoàn tiền, miền giá và biên thời gian. Điều kiện như người được điểm danh đã đăng ký lớp của session, thiết bị nằm trong phòng của phiếu, tên HLV đánh giá đúng tại thời điểm kết thúc cần kiểm tra theo ngữ cảnh. Kiểm tra trong transaction ở điểm ghi khi phụ thuộc có thể đổi đồng thời. Ưu tiên FK ghép khi quan hệ phải bất biến suốt vòng đời; cân nhắc lịch sử phiếu trước khi buộc tồn kho hiện tại phải giữ một liên kết mãi mãi.

## 14. Findings and Recommendations

**15 finding: 9 HIGH, 6 MEDIUM, 0 CRITICAL, 0 LOW.** HIGH có thể cấp sai quyền học, bán vượt chỗ hoặc làm sai tiền nếu luồng triển khai theo cách mô tả. MEDIUM có tác động hẹp hơn tới lịch sử, cấu hình, xác thực hoặc khả năng bảo trì. Severity biểu thị tác động của kịch bản, không phải xác nhận sự cố sản xuất. Mã F chỉ dùng để tham chiếu trong báo cáo.

### F01 · HIGH · Session và Room Closure ghi đồng thời

**Scheduling / Catalog.** UC25 cho phép xác nhận chặn lên buổi đã xếp. SQL chỉ có index theo phòng–giờ ở room_closures; các exclusion nằm bên sessions. [UC25] · [SCHEDULE]

**Kịch bản và hậu quả.** Hai transaction cùng đọc phòng R trống lúc 18h; một ghi room_closures.status=ACTIVE, một ghi sessions.room_id/starts_at. Cả hai có thể commit mà Manager chưa thấy buổi bị ảnh hưởng. Phòng bảo trì vẫn nhận buổi, danh sách xác nhận có thể lỗi thời.

**Đề xuất và đánh đổi.** Transaction + Business Logic: cùng khóa phòng, đọc lại tập giao khoảng; yêu cầu xác nhận nếu phát sinh buổi mới. Đổi lại, ghi cùng phòng phải chờ nhau.

**Tiêu chí kiểm chứng.** Đảo thứ tự commit: closure trước thì buổi bị từ chối; buổi trước thì closure chỉ lưu sau xác nhận danh sách hiện hành.

### F02 · HIGH · Hai lớp Nháp mở cùng lúc

**Scheduling.** UC23 ghi buổi nháp là Đã lên lịch; DBML và SQL đặt sessions.status=DRAFT; GiST chỉ giữ SCHEDULED/COMPLETED. UC24 yêu cầu kiểm tra trước mở. [UC23] · [UC24] · [SCHEDULE]

**Kịch bản và hậu quả.** Hai lớp khác nhau có cùng phòng hoặc cùng HLV, preview đều hợp lệ. Nếu công bố classes.status=OPEN riêng trước khi đổi trạng thái nhiều session, lần đổi buổi sau có thể bị GiST từ chối. Người học thấy lớp mở trong khi một phần lịch không được bảo đảm. GiST đã chặn trùng buổi, rủi ro còn lại nằm ở ranh giới ghi lớp.

**Đề xuất và đánh đổi.** Business Requirement + Transaction: thống nhất DRAFT chưa giữ chỗ; public lớp và chuyển toàn bộ buổi trong một transaction. Giữ Nháp linh hoạt đổi lại preview không bảo đảm quyền ưu tiên.

**Tiêu chí kiểm chứng.** Hai kết nối cùng mở lớp có ba buổi, chỉ buổi cuối trùng. Đúng một lớp OPEN; lớp thua vẫn DRAFT với đủ ba buổi Nháp, lỗi nêu buổi xung đột.

### F03 · HIGH · Hai học viên tranh chỗ cuối

**Billing / Scheduling.** UC27, BR-3/4, NFR-2. Unique chỉ theo enrollments(class_id,member_id) khi PENDING_PAYMENT/ENROLLED. [UC27] · [BILL]

**Kịch bản và hậu quả.** Lớp capacity=10, đã giữ 9. Hai member khác nhau đọc số 9 rồi mỗi người thêm enrollment và order. Có 11 chỗ đã cấp hoặc giữ, dù không hề trùng khóa; một người có thể trả tiền cho chỗ không tồn tại.

**Đề xuất và đánh đổi.** Transaction: tuần tự hóa theo class, đếm lại các chỗ hiệu lực trong khóa, giữ chỗ và tạo order nguyên tử. Đọc hết hạn theo cùng chính sách với job. Có chờ ngắn trên lớp bán nhanh.

**Tiêu chí kiểm chứng.** Hai kết nối tranh chỗ cuối: đúng một đăng ký mới, không có đơn mồ côi. Chạy lại khi một giữ chỗ vừa hết hạn và khi lớp miễn phí.

### F04 · HIGH · Cùng học viên vào hai lớp khác nhau

**Billing / Scheduling.** BR-2/9 và UC27. Môn nằm ở courses.sport_id; thời gian thực ở sessions, member ở enrollments. [BR] · [UC27] · [SQL]

**Kịch bản và hậu quả.** Hai tab chọn hai lớp cùng môn, hoặc khác môn nhưng trùng một buổi. Khóa riêng từng lớp không gây tranh chấp; cả hai có thể đọc lịch học viên trống. Học viên được thu tiền hai lần cho hai quyền học không tương thích. Cặp khóa của hai enrollment khác nhau.

**Đề xuất và đánh đổi.** Transaction + Business Logic: dùng cùng khóa theo member cho tự đăng ký, Lễ tân, chuyển lớp và khôi phục; kiểm lại lịch/môn sau khóa lớp và member theo thứ tự thống nhất. Tăng tranh chấp chỉ cho cùng người/lớp.

**Tiêu chí kiểm chứng.** Chạy hai ca song song cùng môn khác giờ và khác môn trùng giờ; chỉ một thành công. Khác môn có giờ tiếp giáp thì cả hai thành công.

### F05 · HIGH · Tiền đến sau khi đăng ký hết hạn hoặc sau lần chuyển khác

**Billing.** UC35 kiểm tiền khớp và còn chỗ; UC37 kiểm cả OPEN, BR-2/9. UC33 có điều kiện trạng thái nguồn; review_reason hiện có ba giá trị. [UC35] · [UC37] · [UC33] · [DBML]

**Kịch bản và hậu quả.** Order A hết hạn, học viên đăng ký lớp B trùng giờ, rồi QR của A về đúng số tiền. Với CLASS_DIFFERENCE, có thể một order mới đã chuyển quyền từ cùng source_enrollment_id. Khôi phục sai dẫn đến hai quyền học hoặc đóng nhầm đăng ký nguồn. Các ID nguồn đã có nhưng riêng FK không kiểm được tình trạng hiện tại.

**Đề xuất và đánh đổi.** Business Requirement + Transaction: chốt điều kiện tái cấp chỗ và lý do review khi xung đột; kiểm nguồn/đích và member trong một transaction với payment/receipt. Thêm xử lý thủ công cho ca hiếm thay vì bỏ mất khoản đã nhận.

**Tiêu chí kiểm chứng.** Webhook và đối soát cùng báo một giao dịch: một payment, tối đa một lần cấp quyền. Nguồn đã đóng hoặc member xung đột: tiền có dấu vết và xử lý đúng chính sách đã duyệt.

### F06 · HIGH · Sức chứa khi đổi phòng và ngoại lệ khẩn cấp

**Scheduling / Catalog.** BR-14 so capacity lớp và số người đăng ký với phòng thực; UC24 xét mọi buổi, UC30 cho bypass sức chứa/môn, vẫn cấm trùng tài nguyên và closure. [BR] · [UC24] · [UC30]

**Kịch bản và hậu quả.** Lớp capacity=20, đã có 8 người, một buổi chuyển sang phòng 10. Kiểm theo người đã trả có thể cho đổi, trong khi tương lai vẫn bán đủ 20; còn có các chỗ đang giữ. Bán vượt số chỗ dùng được hoặc chặn sai một lần đổi phòng được phép; BR và UC cho kết quả khác nhau.

**Đề xuất và đánh đổi.** Business Requirement trước, Business Logic sau: duyệt ngưỡng trước/sau khẩn cấp, số chỗ giữ được tính và trần tiếp nhận mới; ghi actor/reason. Chặn cứng mọi vi phạm sẽ làm mất nhánh khẩn cấp đã đặc tả.

**Tiêu chí kiểm chứng.** Chạy ca 8 đã trả + 3 đang giữ, phòng 10, class 20 với cờ bật/tắt. Sau đổi kiểm cả lượt đăng ký kế tiếp; cờ không vượt lỗi trùng phòng/HLV/closure.

### F07 · HIGH · Đổi giờ tạo xung đột cho người đã đăng ký

**Scheduling / Billing.** UC30 liệt kê phòng, HLV, closure, môn và sức chứa; BR-2 áp tại đăng ký. Chưa thấy chính sách khi sessions.starts_at/ends_at đổi sau đó. [UC30] · [BR]

**Kịch bản và hậu quả.** Một member học A và B khác môn. Manager dời buổi A trùng B, phòng và HLV đều hợp lệ. Enrollment mới có thể được tạo trong lúc Manager xác nhận. Hai buổi cùng xuất hiện trong lịch học viên; kiểm tài nguyên SQL đều qua. Việc gửi thông báo chưa xác định ai chịu mất buổi.

**Đề xuất và đánh đổi.** Business Requirement: chọn chặn, cảnh báo có xác nhận hoặc phương án xử lý học viên. Business Logic + Transaction: tính tập bị ảnh hưởng, tái kiểm khi ghi, phối hợp khóa với đăng ký. Chặn tuyệt đối làm giảm khả năng dời buổi khẩn.

**Tiêu chí kiểm chứng.** Lịch A/B, dời A đè B: kết quả và người nhận thông báo đúng quyết định đã duyệt; chạy thêm một enrollment vào A hoặc B khi đang xác nhận.

### F08 · HIGH · Đối soát doanh thu và hoàn tiền

**Billing / Reporting.** UC37 có thể ghi orders.status=RESOLVED, resolution=ACCEPTED và phát hành biên nhận; UC39 tính đơn Đã thanh toán, hoàn theo ngày ghi nhận. [UC37] · [UC39] · [BILL]

**Kịch bản và hậu quả.** Đơn 500.000, thực nhận 450.000 được chấp nhận ngày 1; hoặc nhận thêm một giao dịch trùng rồi hoàn ngày 2. Lọc PAID làm mất khoản thứ nhất; trừ hoàn trùng khi chưa từng cộng thu trùng làm lệch thuần. Quản lý không đối chiếu được báo cáo với tiền thật; join payment × invoice × refund có thể nhân số tiền.

**Đề xuất và đánh đổi.** Business Requirement + Business Logic: duyệt bảng sự kiện và số tiền được ghi nhận, tách tổng dòng tiền khỏi doanh thu, duyệt ngày ghi nhận/hoàn. Tổng hợp từng nguồn trước khi join; chưa cần thêm sổ cái.

**Tiêu chí kiểm chứng.** Fixture gồm thu đủ, thu lệch được chấp nhận, chuyển có chênh lệch, trả trùng và hoàn hôm sau. Tổng theo ngày, loại và phương thức phải khớp số tiền nhóm duyệt; in lại/điều chỉnh biên nhận không đổi doanh thu.

### F09 · HIGH · Chuỗi hiệu lực khi mua, cộng bù và tiền về trễ

**Membership.** UC15/16/35 dùng snapshot, ngày bao gồm đầu/cuối, cộng vào gói cuối; SQL unique theo member chỉ cho status ACTIVE. [MEM] · [UC15] · [UC16] · [UC35]

**Kịch bản và hậu quả.** Gói cuối hết 31/12. Request mua nối tiếp dùng 01/01 làm ngày đầu trong khi Lễ tân cộng 10 ngày vào gói cuối. Hai dòng có thể chồng ngày dù chỉ một dòng ACTIVE. Sai ngày hết hạn hoặc mất ngày đã mua; hai job chuyển hiệu lực cùng lúc có thể gặp unique.

**Đề xuất và đánh đổi.** Transaction + Background Job: khóa member, đọc lại chuỗi, tính ngày đầu sau ngày cuối, end=start+duration−1, ghi history và reset mốc nhắc khi bù. Trần khi mua khác ngoại lệ bù/tiền trễ. Đổi lại phải phối hợp cùng khóa ở job.

**Tiêu chí kiểm chứng.** Cho mua, bù và job chạy xen kẽ vào ranh giới ngày; không mất ngày, không đè khoảng hiệu lực đã cấp, tối đa một ACTIVE và retry không cộng hai lần.

### F10 · MEDIUM · Navigation biên nhận gốc bị thu hẹp

**Billing / EF.** SQL chỉ unique invoices.original_id với kind=VOID, EF WithOne(InverseOriginal); UC38 hiển thị các bản hủy/điều chỉnh. [INV] · [INVEF] · [UC38]

**Kịch bản và hậu quả.** Hai ADJUSTMENT trỏ cùng original_id đều hợp lệ trong SQL. Navigation ngược kiểu Invoice? chỉ có chỗ cho một bản. Lịch sử hiển thị hoặc entity tracking không phản ánh đủ, dù các hàng vật lý còn nguyên.

**Đề xuất và đánh đổi.** EF Mapping: đổi quan hệ thành 1:N, giữ partial unique chỉ cho VOID; thêm test khi scaffold. Chi phí nhỏ, cần kiểm các query dùng navigation.

**Tiêu chí kiểm chứng.** Lưu/đọc hai điều chỉnh và một VOID cho cùng gốc qua PostgreSQL và EF, đọc lại đủ ba; VOID thứ hai bị từ chối.

### F11 · MEDIUM · Xóa lớp Nháp và session con

**Catalog / Scheduling.** UC24 xóa lớp cùng các buổi. classes.deleted_at có xóa mềm; sessions.class_id ON DELETE CASCADE chỉ áp khi DELETE vật lý, session không có deleted_at. [UC24] · [SCHEDULE] · [CUSTOM]

**Kịch bản và hậu quả.** Đặt deleted_at cho lớp xong, truy vấn lịch phòng chỉ đọc sessions: buổi Nháp của lớp đã xóa vẫn có thể xuất hiện. Rác trong danh sách nội bộ/job nếu bộ lọc không xét cha. Session DRAFT không chiếm phòng ở GiST.

**Đề xuất và đánh đổi.** Business Logic + Transaction: chốt giữ buổi và lọc theo cha ở mọi truy vấn thích hợp, hoặc xử lý buổi Nháp rõ ràng khi xóa lớp nếu được duyệt. Giữ lịch sử tăng chi phí query.

**Tiêu chí kiểm chứng.** Xóa Nháp có nhiều buổi, kiểm lịch theo lớp/phòng/HLV, job, audit và hành vi người xem lịch sử; lớp đang mở phải bị từ chối.

### F12 · MEDIUM · Tên khóa và ý nghĩa giờ mở cửa

**Support / Scheduling.** DBML/HTML ghi opening_hours; SQL seed center.opening_hours với mẫu 06:00–21:00 mỗi ngày. UC41 nói Manager nhập và giờ chỉ dùng thông tin. [SETTING] · [SEED] · [UC41]

**Kịch bản và hậu quả.** Service đọc khóa ngắn sẽ bỏ qua thay đổi của Manager; nếu coi giờ mẫu là closure thì một buổi ngoài giờ bị chặn sai. Màn hình hiển thị sai hoặc hạn chế nghiệp vụ ngoài yêu cầu; hiện chưa kiểm chứng service có lỗi đó.

**Đề xuất và đánh đổi.** Business Logic + tài liệu: thống nhất tên key, kiểm định JSON 7 ngày và ý nghĩa seed ở môi trường mới. Chỉ chuyển đổi dữ liệu khi xác nhận có DB dùng key cũ.

**Tiêu chí kiểm chứng.** Sửa giờ thứ Hai qua UC41, tải lại đúng; dữ liệu đổi giờ không tự hủy/chặn buổi hiện hữu. Closure ACTIVE vẫn chặn xếp mới.

### F13 · MEDIUM · Trạng thái chuỗi chưa có giới hạn nhất quán ở ứng dụng

**Scheduling / EF.** DESIGN chọn enum C# có conversion; ở scaffold Session.Status là string và exclusion lọc hai literal. [DESIGN] · [SESSIONEF] · [SCHEDULE]

**Kịch bản và hậu quả.** Một đường ghi gán sai literal của SCHEDULED. Dòng có giờ hợp lệ nhưng rơi ngoài predicate, có thể bị bỏ qua khi kiểm tra trùng. Lịch hoặc báo cáo thiếu dòng; cùng vấn đề với predicate giữ chỗ hay hiệu lực gói.

**Đề xuất và đánh đổi.** Business Logic + EF Mapping: thống nhất enum/converter hoặc bộ giá trị và transition validator tập trung ở mọi đường ghi, có kiểm tra dữ liệu cũ trước chuyển. CHECK cứng tăng chi phí phát hành trạng thái mới.

**Tiêu chí kiểm chứng.** Input trạng thái không hợp lệ bị từ chối trước commit; round-trip đủ giá trị, gồm DRAFT; job và API tạo cùng một literal.

### F14 · MEDIUM · Retry OTP sau restart

**Identity / Notifications.** otp_codes.code_hash chỉ phục vụ xác minh; Hangfire nhận trách nhiệm delivery theo NFR-18, verified_at không phải nội dung SMS. [SQL] · [CHANGE] · [NFR]

**Kịch bản và hậu quả.** Worker dừng sau khi ghi OTP nhưng trước gửi SMS; chỉ đọc hash không thể tái tạo nội dung. UNKNOWN về payload bền vững và giới hạn retry. Khách có thể không nhận mã hoặc nhận mã cũ; lưu rõ mã vào job/log làm tăng phạm vi tiếp xúc.

**Đề xuất và đánh đổi.** Background Job + Security: chốt payload ngắn hạn được bảo vệ hoặc cơ chế cấp mã thay thế có vô hiệu hóa mã cũ, dừng khi hết hạn/đã dùng. Có thêm quản lý vòng đời bí mật.

**Tiêu chí kiểm chứng.** Mô phỏng restart trước gửi và sau gửi, kiểm mã nào còn hợp lệ, thời điểm bỏ retry, quyền đọc job và log không lộ OTP.

### F15 · MEDIUM · Hoàn tiền được gửi lại

**Billing.** refund_records CHECK đúng một FK nguồn; UC37 đổi trạng thái nguồn cùng ghi nhận hoàn. Không có unique tổng quát trên từng nguồn. [BILL] · [UC37]

**Kịch bản và hậu quả.** Hai người cùng xác nhận đã hoàn cho một enrollment AWAITING_REFUND; hoặc retry sau timeout. Hai dòng có ID khác nhau vẫn thỏa CHECK. Ghi nhận hoàn hai lần, sai doanh thu thuần và trạng thái quầy.

**Đề xuất và đánh đổi.** Transaction + Business Requirement: khóa nguồn và chuyển trạng thái có điều kiện, nhận diện cùng lần ghi nhận; duyệt có cho hoàn từng phần trước khi chọn unique một nguồn. Chuyển khoản bên ngoài không rollback theo DB.

**Tiêu chí kiểm chứng.** Hai xác nhận cùng chứng từ chỉ cho một lần ghi nhận. Có bằng chứng chuyển ngoài nhưng mất phản hồi API: retry đối chiếu được, không chỉ thị chuyển lần nữa.

## 15. Comparison with Previous Review

Đối chiếu theo sáu vấn đề của [bài ngày 01/12](DB-REVIEW.md). “Đã giải quyết” ở đây chỉ rõ cấp chứng cứ tương ứng.

| Nhận định ở v1.0 | Kết quả kiểm lại ở v1.1 | Điều nên mang sang review |
|---|---|---|
| Đơn chênh lệch thiếu nguồn | **Đã giải quyết ở cấu trúc**. Có source_enrollment_id, source_order_id và hai index lọc khác NULL; self-FK chuyển đăng ký vẫn còn. | Bỏ đề xuất thêm lại cột. Kiểm tính nhất quán của owner, nguồn đang chờ, đích và lần retry theo UC33/37. [BILL] |
| QR trễ chỉ kiểm còn chỗ | **Đồng thuận, còn mở**. UC35 và UC37 vẫn dùng hai tập điều kiện. | F05. Đủ cột để tra cứu chưa đồng nghĩa nhóm đã quyết định khi nào phải từ chối tự kích hoạt. |
| Bỏ sót doanh thu khoản được chấp nhận | **Đồng thuận về nguy cơ**. Chưa có kết quả chạy hay báo cáo sai đã quan sát. | F08. Đặt kỳ vọng bằng một bảng đối soát mẫu trước khi viết truy vấn. |
| SQL xuất thiếu ràng buộc | **Đúng cho bản xuất v1.0; đã có DDL v1.1** cho exclusions, partial unique, target của order, triggers và giới hạn gói. | Không đưa lại đề xuất dựng migration nền cho các ràng buộc đã có. Last-seat, member conflict và giao dịch liên bảng vẫn là vấn đề riêng. [SQL] |
| Hàng đợi OTP thiếu dữ liệu để retry | **Đổi kiến trúc, còn câu hỏi vận hành.** Đã bỏ bảng delivery và chọn Hangfire. Không đủ bằng chứng kết luận replay thành công hay thất bại. | F14. Kiểm hợp đồng enqueue/retry/expiry và dữ liệu nhạy cảm; chưa có căn cứ khôi phục bảng cũ. [CHANGE] |
| Công cụ tách module làm mất kiểu mảng | **Đã giải quyết trong artifact v1.1**. Ba file module ghi đúng certifications text[], image_urls text[], days_of_week smallint[]. Hàm dọn ngoặc hiện yêu cầu khoảng trắng trước cặp ngoặc thuộc tính. | Bỏ đề xuất sửa lại ba cột. Khi thay generator, đối chiếu kiểu ở output với DBML gốc. [ARRAY1] · [ARRAY2] · [ARRAY3] · [SPLIT] |

Phát hiện mới nhờ có SQL/EF gồm cardinality Invoice, giới hạn cascade khi xóa mềm, tên key thực tế trong seed và literal trạng thái EF. Phân tích lịch bổ sung hướng race closure–session, xung đột lịch học viên **sau** đổi buổi và sự khác nhau giữa khóa theo lớp với khóa theo người. Việc schema có đầy đủ bảng không phải bằng chứng các flow đã chạy thành công.

## 16. Prioritized Improvement Roadmap

| Thời điểm | Công việc đề xuất và bên cần phối hợp | Tiêu chí ra quyết định |
|---|---|---|
| Trước khi chốt đặc tả cho Flow 2–3 | Manager/BA và hai người phụ trách scheduling–billing duyệt chính sách mục 17. Viết ví dụ đầu vào, bên thắng, trạng thái cuối, người nhận thông báo và tiền ghi nhận. | Mỗi tình huống có đúng một kết quả dự kiến được nhóm chấp nhận. |
| Trước khi mở API ghi | Backend thống nhất thứ tự khóa, tập trạng thái chiếm chỗ, giao dịch payment/restore/refund; duyệt sửa mapping Invoice và hợp đồng cấu hình. | Đường tự phục vụ, tại quầy, webhook và job cùng tuân thủ một quy tắc. Giao dịch thất bại không để lại lớp mở một phần, order mồ côi hay biên nhận thừa. |
| Trước nghiệm thu | Chạy ca mục 14 trên DB cô lập PostgreSQL 17 từ schema baseline, hai kết nối thật với barrier, cả hai thứ tự commit và retry. Kiểm cả dữ liệu, audit, response, notification. | Có log kết quả, bản ghi sau commit, trường hợp rollback. Tách test metadata, integration constraint, test API và test nghiệp vụ. |
| Khi có dữ liệu/tải mẫu | Đo lịch tuần, chỗ trống, dashboard, báo cáo theo kỳ và cleanup dữ liệu nhạy cảm; đối chiếu NFR-19/20. | Chỉ thêm index, cache, reservation hay outbox khi yêu cầu hoặc phép đo chứng minh cần. |

## 17. Open Business Questions

1. Nhóm có duyệt session DRAFT không giữ phòng/HLV và đổi hậu điều kiện UC23 không? Khi hai lớp cùng mở, bên thua hiển thị buổi và nguyên nhân nào?
2. Đổi phòng xét capacity đã công bố, số đã trả hay cả chỗ đang giữ? Sau ngoại lệ khẩn cấp thì lớp còn được bán thêm bao nhiêu chỗ?
3. Khi Manager đổi giờ làm một học viên đã đăng ký bị trùng lịch, ai quyết định chặn hay tiếp tục, học viên có lựa chọn gì?
4. Khi tiền về trễ và lớp đã đóng, lịch học viên đã đổi hoặc nguồn chuyển đã được xử lý, có chuyển NEEDS_REVIEW không? Bộ lý do và xử lý tiền thực nhận gồm những gì?
5. UC39 ghi nhận khoản ACCEPTED, khoản trùng, phần chênh lệch và hoàn vào kỳ nào, dùng số tiền nào? Có cho ghi hoàn từng phần/nhiều lần trên cùng nguồn không?
6. Khi xóa mềm lớp Nháp, lịch sử nào cần giữ cho Manager? Với giờ mở cửa, lịch seed có phải giá trị chính thức khi trung tâm chưa nhập không?

Đây là đề xuất xin quyết định. Các quy tắc đã chốt như Q65, lớp và gói độc lập, ngày lễ bị bỏ khi sinh lịch, cộng bù vào gói cuối và lịch mở cửa chỉ để thông tin được giữ nguyên.

## 18. Final Assessment

**Chấp nhận mô hình làm nền triển khai có điều kiện.** Không có bằng chứng cần thiết kế lại toàn bộ 42 bảng. Có thể phát triển danh mục và các thao tác ghi đơn giản trên baseline này. Với thao tác cấp quyền học, dời lịch và ghi nhận tiền, điều kiện nghiệm thu là chính sách đã được duyệt, transaction giữ bất biến xuyên bảng, mapping bảo toàn lịch sử và ca cạnh tranh qua DB thật có kết quả tái lập được.

**Blocker quyết định** nằm ở ngoại lệ khẩn cấp, xử lý xung đột người học, tiền về trễ và công thức doanh thu. **Giới hạn bằng chứng** nằm ở runtime, performance, phân quyền thực tế và hành vi job sau lỗi. Không có blocker truy cập nguồn cho review tĩnh này.

## 19. References

Các liên kết kỹ thuật trỏ tới blob của commit baseline, kể cả khi checkout nhánh review không có các đường dẫn đó. Số dòng ở các liên kết là vị trí bắt đầu của bằng chứng.

- Yêu cầu và quyết định: [SRS] · [BR] · [NFR] · [Q65] · [UC15] · [UC16] · [UC23] · [UC24] · [UC25] · [UC26] · [UC27] · [UC30] · [UC31] · [UC33] · [UC35] · [UC37] · [UC38] · [UC39] · [UC41].
- Mô hình, vật lý và lịch sử phiên bản: [V10] · [CHANGE] · [DBML] · [SQL] · [SCHEDULE] · [MEM] · [BILL] · [INV] · [SETTING] · [SEED] · [DIFF].
- Ánh xạ, kiểm thử và tài liệu triển khai: [DESIGN] · [BACKEND] · [HANDOFF] · [EF] · [INVEF] · [CUSTOM] · [SESSIONEF] · [MW] · [TEST].
- Kiểm chứng lỗi mảng ở tài liệu sinh: [ARRAY1] · [ARRAY2] · [ARRAY3] · [SPLIT]. Hai artifact đối chiếu độc lập được định danh ở mục 2.

[SQL]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/schema.sql
[DBML]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/scms.dbml
[SCHEDULE]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/schema.sql#L213
[MEM]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/schema.sql#L313
[BILL]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/schema.sql#L377
[INV]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/schema.sql#L458
[INVEF]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/backend/src/SCMS.Data/AppDbContext.cs#L686
[CUSTOM]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/backend/src/SCMS.Data/AppDbContext.cs#L1675
[EF]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/backend/src/SCMS.Data/AppDbContext.cs
[SETTING]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/scms.dbml#L866
[SEED]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/schema.sql#L876
[SESSIONEF]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/backend/src/SCMS.Domain/Entities/Scheduling/Session.cs#L24
[MW]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/backend/src/SCMS.Api/Middleware/GlobalExceptionMiddleware.cs#L115
[TEST]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/backend/tests/SCMS.Tests/AppDbContextModelTests.cs#L18
[HANDOFF]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/HANDOFF.md#L47
[DESIGN]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/design/DESIGN.md#L17
[BACKEND]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/backend/AGENTS.md#L65
[V10]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.0-2026-11-30/scms.dbml
[CHANGE]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/CHANGELOG.md#L7
[SRS]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/SRS-SCMS-VI.md
[BR]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/02f-quy-tac.md#L7
[NFR]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/03-phi-chuc-nang.md#L19
[Q65]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/HANDOFF.md#L122
[ARRAY1]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/modules/1-identity.dbml#L87
[ARRAY2]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/modules/2-catalog.dbml#L79
[ARRAY3]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/db/v1.1-2026-12-02/modules/3-scheduling.dbml#L37
[SPLIT]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/tools/split_dbml.js#L124
[UC15]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC15.yaml
[UC16]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC16.yaml
[UC23]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC23.yaml
[UC24]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC24.yaml
[UC25]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC25.yaml
[UC26]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC26.yaml
[UC27]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC27.yaml
[UC30]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC30.yaml
[UC31]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC31.yaml
[UC33]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC33.yaml
[UC35]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC35.yaml
[UC37]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC37.yaml
[UC38]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC38.yaml
[UC39]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC39.yaml
[UC41]: https://github.com/tgbaonguyen-dev/SCMS/blob/1f65b7fdee9dbe821c13832561f2165a4589f373/docs/requirements/src-vi/uc/UC41.yaml
[DIFF]: https://github.com/tgbaonguyen-dev/SCMS/compare/140fa13c4adf3a8defa42b3a0e291b53e25a932a...1f65b7fdee9dbe821c13832561f2165a4589f373
