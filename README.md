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

## Bắt đầu (thành viên mới)

### 1. Cài công cụ

| Công cụ | Phiên bản | Dùng cho |
|---|---|---|
| Git | mới nhất | Windows: dùng Git for Windows, hook chạy qua Git Bash |
| .NET SDK | 10.0.4xx (xem `backend/global.json`) | Backend |
| Node.js | 22 trở lên | Frontend, công cụ sinh tài liệu, lefthook |
| Python | 3.10 trở lên | Ghép SRS (`docs/build.py`) |
| Docker Desktop | mới nhất | PostgreSQL cho môi trường dev |

### 2. Clone và cài hook

```bash
git clone https://github.com/tgbaonguyen-dev/SCMS.git
cd SCMS
npm install -g lefthook
lefthook install
```

Hook kiểm tra commit message, tên nhánh, tài liệu, format C# và lint frontend trước khi push. Đừng bỏ qua bằng `--no-verify`.

### 3. Cài thư viện

```bash
cd docs/tools && npm install && cd ../..     # công cụ sinh tài liệu (hook cần)
cd frontend && npm install && cd ..
dotnet restore backend/SCMS.slnx
```

### 4. Cấu hình riêng trên máy (không commit)

```bash
cp backend/src/SCMS.Api/appsettings.Local.example.json backend/src/SCMS.Api/appsettings.Local.json
cp frontend/.env.example frontend/.env.local
```

Chỉ sửa hai file này khi máy bạn cần giá trị khác (mật khẩu, API key). Giá trị mặc định đã khớp với Docker Compose.

### 5. Chạy

```bash
docker compose up -d                          # PostgreSQL ở localhost:5432
dotnet run --project backend/src/SCMS.Api     # API ở http://localhost:5012
cd frontend && npm run dev                    # giao diện ở http://localhost:5173
```

Kiểm tra: http://localhost:5012/health trả về `Healthy`; http://localhost:5012/health/ready trả về `Healthy` khi kết nối được database.

## Quy trình làm việc

1. `git checkout dev && git pull`
2. Tạo nhánh: `git checkout -b feat/<module>-<mo-ta>` (ví dụ `feat/identity-otp-login`)
3. Commit theo Conventional Commits, toàn bộ bằng tiếng Anh: `feat(identity): add otp login`
4. Push và mở PR vào `dev`, merge bằng **Squash and merge**
5. Khi phát hành: PR `dev` → `main`, merge bằng **Create a merge commit**
6. Sau khi merge bản phát hành, admin kéo `dev` lên bằng `main` (chỉ tiến lên, không viết lại lịch sử):

   ```bash
   git fetch && git push origin origin/main:dev
   ```

Chi tiết quy tắc: [AGENTS.md](AGENTS.md) (dùng chung cho người và các AI agent), [backend/AGENTS.md](backend/AGENTS.md), [frontend/AGENTS.md](frontend/AGENTS.md).

## Cấu trúc thư mục

```
backend/     ASP.NET Core 10: SCMS.Api → SCMS.Business → SCMS.Data, SCMS.Domain, tests
frontend/    React + TypeScript, Vite, Tailwind CSS
docs/        SRS, ERD, danh sách màn hình, bàn giao
scripts/     script hook của lefthook
```

## Công nghệ

- **Backend:** ASP.NET Core 10 Web API, EF Core + Npgsql, PostgreSQL, Hangfire, JWT, FluentValidation, Serilog, xUnit, Docker Compose.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, oxlint.
