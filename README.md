# SWP391 – Sports Center Management System (SCMS)

Hệ thống quản lý một trung tâm thể thao: thành viên và gói thành viên, khóa học và lớp, phòng và lịch, thanh toán VietQR, điểm danh và kế hoạch tập, gợi ý bài tập bằng AI.

## Tài liệu

| Tài liệu | Đường dẫn |
|---|---|
| Đặc tả yêu cầu (SRS) bản Word | [docs/SRS-SCMS-VI.docx](docs/SRS-SCMS-VI.docx) |
| Đặc tả yêu cầu (SRS) bản Markdown | [docs/SRS-SCMS-VI.md](docs/SRS-SCMS-VI.md) |
| ERD (dbdiagram.io) và từ điển dữ liệu | [docs/db/README.md](docs/db/README.md) |
| Danh sách màn hình | [docs/screens.md](docs/screens.md) |
| Bàn giao, trạng thái dự án | [docs/HANDOFF.md](docs/HANDOFF.md) |

Nguồn SRS nằm ở `docs/src-vi/` (Markdown và YAML cho 50 use case). Sinh lại tài liệu:

```bash
cd docs
python3 build.py vi                                   # ghép SRS, kiểm tra tham chiếu
cd tools && npm install && cd ..                      # lần đầu
node tools/build_docx.js vi                           # xuất Word
node tools/split_dbml.js && node tools/gen_db_readme.js   # sau khi sửa db/scms.dbml
```

## Công nghệ (backend)

ASP.NET Core 8 Web API, EF Core + Npgsql, PostgreSQL, Hangfire, JWT, Docker Compose. Frontend do nhóm khác thực hiện.
