# 08 · Test Execution Report

**Kỳ tổng hợp 13/12/2026 · Baseline nghiệp vụ `cddf7fb` · Mốc công bố `523be28`**

Các số dưới đây tổng hợp từ các lượt đo đã ghi nhận trước khi công bố. Mỗi bảng giữ revision và phạm vi của lượt tương ứng. Số ca thiết kế và trạng thái triển khai test nằm ở [Test Cases](04-TEST-CASES.md) và [RTM](05-REQUIREMENTS-TRACEABILITY-MATRIX.md). `Fail` của Playwright gồm timeout nếu được báo trong `unexpected`. `Skip / không chạy` bao gồm guard và chuỗi serial bị dừng trong lượt đã discovery. Provisioning bị chặn trước Playwright được ghi riêng.

## Mốc lịch sử trước cddf7fb

| Mốc | Kết quả ghi nhận | Giới hạn |
|---|---|---|
| PR #106 | Full E2E 201 pass, 3 fail, 2 không chạy | Trước UI overhaul #109 và seed v1.5 |
| PR #109 | Smoke 2/2 | Chỉ smoke, phạm vi UI overhaul rộng hơn |
| CI 3aa28a4 · 48425888758 | Backend 371/0/0, FE lint/build và Docs đạt | Số backend bằng baseline sau đó, workflow không có browser regression |
| CI a372f43 · 49080268727 | Run cancelled | Run cddf7fb kế tiếp hoàn tất |

## Baseline ứng dụng · cddf7fb

| Đợt | Pass | Fail | Skip / không chạy | Kết luận và căn cứ |
|---|---:|---:|---:|---|
| Backend CI, cddf7fb | 371 | 0 | 0 | GitHub Actions run 49080275146 ghi nhận. Frontend lint/build và Docs đạt. Workflow hiện hành không có Playwright. |
| Backend local Release, PostgreSQL 17 | 371 | 0 | 0 | 61 test đánh dấu PostgresFact thực chạy. 13 lớp fixture PostgreSQL chứa 106 case theo báo cáo, 265 case ngoài các lớp đó. Khoảng 26 giây test. |
| Isolated SCMS78 nguyên trạng | — | — | 122 chưa khởi chạy | Exit 2 trong `manager-prep.sql` do seed v1.5 không khớp ID cứng. 0 test bắt đầu, không có assertion fail. |
| Shared Run 1 | 0 | 79 | 10 | Lượt không hợp lệ để kết luận chức năng. Dependency frontend lỗi thời, Vite không dựng SPA. |
| Shared Run 2, bản cddf7fb và lockfile sạch | 37 | 42 | 10 | Lượt baseline shared 89 ca, khoảng 12,1 phút. 10 ca class-scheduling ghi dữ liệu skip ngoài owned runner. |

Theo phân loại của baseline Run 2, 42 lỗi gồm 36 selector/copy/cấu trúc UI, 4 biểu hiện cùng lỗi tràn ngang tại quầy, 1 đường dẫn Pickup, 1 locator QR strict-mode. Báo cáo ghi 8 ca nghi vấn tái hiện khi chạy đích danh. Số CI và local backend khớp aggregate, theo báo cáo chưa đối chiếu tên từng test.

## Phase 1 · Khôi phục provisioning và isolation

`scms-test-infrastructure` trên nền ứng dụng `cddf7fb`. Số liệu gồm các lượt đo ban đầu và sau review remediation.

| Lượt / project | Pass | Fail | Skip / không chạy | Ghi chú |
|---|---:|---:|---:|---|
| `0ab0937a72` preflight | 1 | 0 | 0 | Schema/seed nạp và ownership được xác minh |
| `0ab0937a72` SCMS78 | 25 | 72 | 25 | 122 ca. Select/base UI và cascading là nguyên nhân chính được báo |
| `0ab0937a72` shared chromium | 36 | 44 | 9 | 89 ca, có các spec ghi trên owned stack |
| **`0ab0937a72` tổng** | **62** | **116** | **34** | 212 ca, 0 flaky reported, exit 1, khoảng 36 phút |
| `a8e95f12a9` shared-only | 37 | 43 | 9 | So với baseline 37/42/10, một ca class-scheduling đổi từ skip sang fail selector khi được phép ghi |
| Infra lúc đầu | 32 | 0 | 0 | Lượt hạ tầng ban đầu |
| Infra sau review remediation | 114 | 0 | 0 | Lượt hạ tầng sau review |
| Infra DB sau review remediation | 17 | 0 | 0 | PostgreSQL 17 dùng một lần |
| Smoke Coach workspace + switch safety sau review | 1 | 10 | 9 | preflight pass riêng, lỗi selector vẫn tồn tại lúc đó |

Báo cáo ghi cleanup thành công và backend 371 lấy từ baseline. Các lượt smoke và shared-only được đo riêng.

## Phase 2 · Tương thích UI và helper

Phase 2 được đo trên `4638e35` cùng các thay đổi Phase 2 tại thời điểm thực thi. Full run xảy ra trước lần sửa race tải lớp trong test AI. Lượt đo trên commit `5898e87` nằm ở mục Phase 3.

| Lượt / project | Pass | Fail | Skip / không chạy | Ghi chú |
|---|---:|---:|---:|---|
| `4f614db9f3` preflight | 1 | 0 | 0 | Stack sở hữu |
| `4f614db9f3` SCMS78 | 120 | 3 | 0 | 123 ca gồm một ca màu được tách ra |
| `4f614db9f3` shared chromium | 55 | 42 | 9 | 106 ca gồm 17 ca harness. 42 = 38 failed + 4 timedOut |
| **`4f614db9f3` tổng** | **176** | **45** | **9** | 230 ca, 0 flaky reported, khoảng 29 phút |
| Infra `test:e2e:infra` | 139 | 0 | 0 | 114 cũ + 25 helper |
| Infra DB `test:e2e:infra:db` | 17 | 0 | 0 | Kết quả riêng |
| Targeted t11 AI, sau sửa race | 10 | 0 | 0 | Chỉ spec AI recommendations |
| Targeted t12 helper harness | 17 | 0 | 0 | Chỉ helper harness |
| Targeted t13 Manager read-only | 10 | 0 | — | Loại assertion màu tab C06 bằng bộ lọc |
| Targeted t14 OTP | 1 | 0 | — | Chỉ luồng đổi email Member |

Ba lỗi SCMS78 full gồm race tải lớp trong test AI, màu tab C06 và kỳ vọng bề mặt thẻ C08. Các lượt targeted ghi riêng vì phạm vi khác full. Phase 2 báo đã dọn container và listener của lượt đo. Full run sau đó được đo riêng tại Phase 3. `0 flaky` là thống kê của một lượt.

## Phase 3 · Xác minh baseline tại `5898e87`

E2E full run `9957a527d4` dùng stack sở hữu với PostgreSQL 17 disposable. Backend được đo bằng các lượt riêng trên PostgreSQL thật với `SCMS_TEST_POSTGRES`. Tất cả thời điểm tính theo giờ Việt Nam.

| Đợt / project | Tổng | Pass | Fail | Skip / không chạy | Ghi chú |
|---|---:|---:|---:|---:|---|
| `scms78-preflight` | 1 | 1 | 0 | 0 | Preflight của E2E full |
| `scms78` | 123 | 120 | 3 | 0 | Integration Coach tại revision cũ |
| `chromium` shared | 106 | 55 | 42 | 9 không chạy | Có 17 ca harness. Nhóm class-scheduling dừng serial |
| **E2E full** | **230** | **176** | **45** | **9 không chạy** | 27,6 phút, Playwright báo 0 flaky trong lượt này |
| Backend parallel mặc định, lượt 1 | 371 | 358 | 13 | 0 | PostgreSQL fixture gặp lỗi `23505` tại `pg_extension_name_index` |
| Backend parallel mặc định, lượt 2 | 371 | 350 | 21 | 0 | Cùng cấu hình. Tập lỗi thay đổi |
| Backend tuần tự | 371 | 371 | 0 | 0 | `xUnit.ParallelizeTestCollections=false` |
| Infra | 139 | 139 | 0 | 0 | Kiểm thử hạ tầng tại Phase 3 |
| Infra DB | 17 | 17 | 0 | 0 | Fixture/guard trên PostgreSQL disposable |

**Inventory Phase 3 · 757** = 371 backend + 139 infra + 17 infra DB + 230 Playwright. Mỗi ca backend được đếm một lần trong inventory.

42 lỗi shared trùng tập lỗi Phase 2. Trong integration, lỗi màu tab C06 và kỳ vọng nền thẻ C08 còn tồn tại. Ca AI bị race ở Phase 2 đã pass trong lượt full Phase 3. Ca mở báo hỏng thiết bị từ sidebar Coach timeout ở lượt full, rồi pass 3/3 lần lặp đích danh. Nguyên nhân timeout chưa xác minh. Các lượt targeted được giữ riêng khỏi tổng full run.

Backend parallel có race giữa các fixture cùng nạp `CREATE EXTENSION` vào một DB. Kết quả tuần tự 371/371 giúp cô lập nguyên nhân hạ tầng. Race chưa sửa. [D19–D21 trong sổ lỗi](07-DEFECT-REGISTER.md)

## Hợp nhất cấu trúc E2E · migration dẫn tới `8d6c984`

| Kiểm tra trên snapshot hợp nhất | Kết quả |
|---|---|
| Infra / Infra DB | 152/152 và 17/17 |
| Discovery | 230 ca owned, 75 ca shared ngoài owned run. Project đổi tên thành `integration` và `integration-preflight` |
| Shared smoke | 2/2 trên stack sở hữu |
| Full E2E / integration runtime | NOT RUN. Guard thời gian từ chối integration trước khi cấp phát |

Đây là bước trung gian trước khi tách npm project độc lập. [Commit hiện hành và kiến trúc](00-SQA-INDEX.md)

## Tách npm project E2E · mốc `523be28`

Số liệu dưới đây thuộc bước tách project tương ứng với `523be28`. Báo cáo extraction ghi nhận các lượt đo trên snapshot thay đổi trước commit. Kiểm tra hook chạy trực tiếp được ghi riêng.

| Kiểm tra | Phạm vi hoặc kết quả |
|---|---|
| Infra | **161/161 PASS** |
| Infra DB | **17/17 PASS** |
| Playwright discovery | **230** ca owned gồm 123 integration, 106 chromium và 1 preflight. Ngoài owned run, discovery có 75 ca shared |
| Shared smoke + component harness | **19/19 PASS** trên stack sở hữu, gồm 2 smoke và 17 Select/DatePicker harness dùng cấu hình Vite E2E |
| Shared smoke + harness + sidebar | **20 PASS, 1 FAIL** trong lượt riêng. `sidebar-layout.spec.ts:47` ở 390 px đã fail tại Phase 3 |
| Frontend build, lint, typecheck | PASS |
| E2E lint, typecheck | PASS |
| Hook script `scripts/hooks/check-e2e.sh` | PASS khi chạy trực tiếp. Hook invocation qua Lefthook chưa được xác minh |
| Full E2E `npm run test:all` | **NOT RUN**. Guard thời gian từ chối trước khi cấp phát |
| Project `integration` runtime | **NOT RUN** |
| Backend runtime | Dùng kết quả riêng ở Phase 3. Bước tách project chưa chạy lại backend |

Discovery xác nhận số ca được liệt kê. Lượt full gần nhất đã ghi nhận thuộc Phase 3 tại `5898e87`, với 9 ca không chạy trong 230 ca discovery. Theo dõi các lỗi và điều kiện cần đóng trước nghiệm thu trong [Defect Register](07-DEFECT-REGISTER.md) và [Automation Backlog](06-AUTOMATION-COVERAGE-AND-BACKLOG.md).
