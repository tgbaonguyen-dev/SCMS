# SCMS-84: điểm Backend còn thiếu cho C01 và C02

Phát hiện khi làm `C01` Lịch dạy và `C02` Lớp của tôi (nhánh `feat/coach-schedule-class-detail`). Backend không bị sửa ở nhánh này. Mỗi mục ghi cách giao diện đang xử lý để chủ Backend biết cần đổi gì.

| # | Điểm | Mức |
|---|---|---|
| 1 | Huấn luyện viên không xem được lịch toàn trung tâm | Cao (đặc tả `UC34`) |
| 2 | `GET /api/coaches/me/schedule` không có sĩ số buổi | Trung bình |
| 3 | `roster` không có số buổi đã điểm danh và chỉ số cơ thể | Trung bình |
| 4 | Ngưỡng hiện điểm đánh giá không có trong API | Thấp |
| 5 | `hasHealthFlag` không phân biệt "chưa khai báo" với "không có cờ" | Thấp |

## 1. Huấn luyện viên không xem được lịch toàn trung tâm

- **Đặc tả:** `UC34`: Huấn luyện viên có quyền `schedule.view_all` xem lịch toàn trung tâm, lọc theo phòng, Huấn luyện viên và môn, không thấy danh sách học viên của lớp khác.
- **Thực tế:** `GET /api/sessions` luôn ép `coachId` về Huấn luyện viên đang đăng nhập (`SessionService.cs` dòng 74–77, thêm có chủ đích ở PR #79). Quyền `schedule.view_all` của Huấn luyện viên vì vậy không mở thêm dữ liệu nào.
- **Giao diện hiện làm (đã được xác nhận):** chỉ hiện nút "Xem lịch toàn trung tâm" khi có `schedule.view_all`; bấm vào thì báo "Lịch toàn trung tâm chưa khả dụng" và không gọi API nào, để không hiển thị một lịch thiếu mà trông như đầy đủ.
- **Cần chốt:** nếu `UC34` đúng, cho `GET /api/sessions` trả toàn trung tâm cho Huấn luyện viên có `schedule.view_all` (không kèm học viên). Nếu PR #79 đúng, sửa `UC34` và bỏ nút.

## 2. Lịch của tôi không có sĩ số

- **Đặc tả:** `UC34` bước 1 ghi số học viên của từng buổi.
- **Thực tế:** `SessionCalendarItemDto` không có số học viên. Số này chỉ lấy được bằng cách mở từng lớp.
- **Giao diện hiện làm:** không hiện sĩ số trên lịch; số học viên đã thanh toán nằm ở `C02`.

## 3. Danh sách học viên thiếu dữ liệu so với Figma

- **Figma `C02` (`66:146`):** mỗi học viên có "x/y buổi" đã tham dự và chỉ số cơ thể.
- **Thực tế:** `roster` của `GET /api/classes/{id}` không có số buổi đã điểm danh hay BMI.
- **Giao diện hiện làm:** bỏ hai cột này, không dựng số giả.

## 4. Ngưỡng hiện điểm đánh giá

- `GET /api/coaches/me/reviews/summary` trả điểm trung bình ở mọi số lượt đánh giá và chỉ trả `anonymousComments` khi đủ `training.coach_rating_min_reviews`. Huấn luyện viên không đọc được ngưỡng này.
- **Giao diện hiện làm:** coi nhận xét ẩn danh được trả về là dấu hiệu duy nhất đã đủ ngưỡng (cùng quy tắc với `C03` và `C08`, `features/training/utils/coachRating.ts`). `C02` chỉ hiện điểm của lớp đang xem, không hiện thêm điểm trung bình các khóa trước như Figma, vì hai con số cạnh nhau cho phép trừ ra điểm của nhóm chưa đủ ngưỡng.
- **Đề xuất:** thêm cờ `isReleased` vào summary để Backend tự quyết định.

## 5. `hasHealthFlag` luôn là true hoặc false

- Cột `member_profiles.has_health_flag` không null, nên học viên chưa từng khai báo PAR-Q+ cũng trả `false`.
- **Giao diện hiện làm:** `false` ghi là "Không có cờ cảnh báo", kèm dòng chú thích rằng không có cờ không có nghĩa học viên đủ sức khỏe. Không bao giờ ghi "sức khỏe bình thường".
- **Đề xuất:** trả `null` khi chưa khai báo (`health_declared_at` rỗng).
