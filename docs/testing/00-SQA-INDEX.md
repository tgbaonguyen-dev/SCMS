# SCMS / Kinetra · Hồ sơ kiểm thử và đảm bảo chất lượng

**FPTU SWP391 · 13/12/2026 · Bản công bố trên `fix/test-infrastructure`**

SQA bao phủ các luồng của một trung tâm thể thao, từ xác thực, vận hành lớp/gói và tài chính đến đào tạo, sức khỏe, AI và báo cáo. Bộ hồ sơ có **54 ca thiết kế**, **104/105 FR/NFR** có ca liên kết, cùng **50/50 UC** và **15/15 BR** được dẫn trong các ca. Mức chi tiết ưu tiên rủi ro. [RTM](05-REQUIREMENTS-TRACEABILITY-MATRIX.md) ghi phần còn thiếu theo từng yêu cầu.

| Tài liệu | Cách dùng | Trạng thái |
|---|---|---|
| [00 · SQA Index](00-SQA-INDEX.md) | Chọn tài liệu và kiểm mốc nguồn | Sẵn sàng bàn giao |
| [01 · Test Strategy](01-TEST-STRATEGY.md) | Dùng mức rủi ro, tầng test và cổng nghiệm thu | Đã soạn trên baseline |
| [02 · Test Plan](02-TEST-PLAN.md) | Chuẩn bị fixture, môi trường, thứ tự chạy và báo cáo | Đã soạn. Chờ các xác nhận nghiệm thu |
| [03 · Test Suites](03-TEST-SUITES.md) | Chọn ca theo domain và đợt thực thi | 20 suite nghiệp vụ và 1 suite phi chức năng |
| [04 · Test Cases](04-TEST-CASES.md) | Thực thi và ghi kết quả từng biến thể | 54 thiết kế ca. Chưa thực thi trong phiên SQA |
| [05 · Requirements Traceability Matrix](05-REQUIREMENTS-TRACEABILITY-MATRIX.md) | Kiểm liên kết SRS → UC → BR → ca → test | 105 dòng FR/NFR. NFR-23 chờ xác nhận stack |
| [06 · Automation Coverage and Backlog](06-AUTOMATION-COVERAGE-AND-BACKLOG.md) | Đối chiếu inventory và ưu tiên bổ sung | Cấu trúc E2E và tham chiếu test tại `523be28` |
| [07 · Defect Register](07-DEFECT-REGISTER.md) | Phân công triage theo bằng chứng và quyết định | Gồm lỗi, ứng viên và câu hỏi nghiệm thu |
| [08 · Test Execution Report](08-TEST-EXECUTION-REPORT.md) | Tra bằng chứng theo từng revision | Phase 3 có kết quả tại `5898e87`. Full E2E và integration runtime tại `523be28` là NOT RUN |

## Mốc nguồn và thứ tự đọc

- **Đặc tả và mã ứng dụng** · `SCMS @ cddf7fb`. [AGENTS](../../AGENTS.md), [HANDOFF](../HANDOFF.md), [SRS](../requirements/SRS-SCMS-VI.md), [UC YAML](../requirements/src-vi/uc/), [Business Rules và permission matrix](../requirements/src-vi/02f-quy-tac.md), [Phụ lục](../requirements/src-vi/04-phu-luc.md), [API-SPEC](../design/API-SPEC.md), [DESIGN](../design/DESIGN.md), [ERD v1.5](../db/v1.5-2026-12-09/scms.dbml), [schema v1.5](../db/v1.5-2026-12-09/schema.sql), [CI](../../.github/workflows/ci.yml).
- **Mã test và cấu trúc hiện hành** · `523be28` trên `fix/test-infrastructure`. Backend, SRS, DB và workflow CI tại mốc này khớp `cddf7fb`. E2E dùng npm project độc lập ở root, gồm `specs/`, `specs/integration/`, `fixtures/`, `helpers/` và `lib/`. [Hướng dẫn E2E](../../e2e/README.md) · [Runner](../../e2e/runner.mjs) · [Playwright config](../../e2e/playwright.config.ts) · [Vite config](../../e2e/vite.config.mjs) · [Package](../../e2e/package.json) · [Lockfile](../../e2e/package-lock.json)
- **Bằng chứng thực thi** · Phase 3 tại `5898e87`, bước hợp nhất kiến trúc dẫn tới `8d6c984` và bước tách npm project dẫn tới `523be28` được ghi riêng theo từng lượt. [Execution Report](08-TEST-EXECUTION-REPORT.md)
- Đọc **01 → 02 → 03 → 04** để chuẩn bị một đợt chạy. Dùng **05 → 06** để tìm lỗ hổng và lên backlog. Nối **07 → 08** khi phân loại lỗi, xác nhận lại hoặc quyết định nghiệm thu.

## Quy ước bàn giao

- Ca có mã nội bộ dạng `ENR-01`. Mã FR/NFR/UC/BR giữ nguyên theo SRS. `D01`… là mã của sổ lỗi trong bộ này, độc lập với mã Jira.
- Hồ sơ công bố dùng đường dẫn tương đối trong repository và bảng tổng hợp kết quả theo revision. Bản thiết kế ca, bằng chứng tĩnh và số liệu đã đo có trạng thái riêng.
