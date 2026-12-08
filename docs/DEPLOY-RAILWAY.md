# Hướng dẫn Deploy SCMS lên Railway (Gộp Frontend + Backend + PostgreSQL)

Cấu hình trong repo (`Dockerfile` + `railway.toml`) đóng gói trọn bộ **Frontend React/Vite** vào `wwwroot/` của **Backend `.NET 10`**, chạy gọn trong **1 container duy nhất + 1 PostgreSQL** trên Railway (không cần Supabase, Vercel hay ngrok).

---

## Bước 1: Tạo Project & PostgreSQL trên Railway
1. Vào [railway.com](https://railway.com) → **New Project** → **Deploy from GitHub repo** → chọn repo `SCMS` (chọn nhánh `dev` hoặc `main`).
2. Trong cùng Project đó, bấm **+ New → Database → Add PostgreSQL**.

---

## Bước 2: Nạp Schema DB `v1.4` (+ dữ liệu mẫu nếu cần)
1. Mở service **Postgres** trên Railway → tab **Variables** → copy giá trị `DATABASE_PUBLIC_URL`.
2. Chạy từ máy local (cần `psql`, hoặc chạy bằng container Postgres tạm):
   ```bash
   psql "<DATABASE_PUBLIC_URL>" -f docs/db/v1.4-2026-12-08/schema.sql
   # Tùy chọn: nạp tài khoản & dữ liệu mẫu demo
   psql "<DATABASE_PUBLIC_URL>" -f docs/db/seed-dev.sql
   ```

---

## Bước 3: Gắn 1 Volume `/data` để giữ ảnh upload & khóa OTP
1. Mở service **SCMS** (GitHub repo) → tab **Volumes** → **Add Volume**.
2. Đặt **Mount Path** = `/data`.

*(Mọi ảnh upload lưu tại `/data/uploads` và khóa DataProtection lưu tại `/data/keys` — hoàn toàn tách khỏi `wwwroot/` và không bao giờ bị mất khi redeploy.)*

---

## Bước 4: Khai báo Biến môi trường (Variables) cho service SCMS
Mở tab **Variables** của service **SCMS** và thêm các biến sau:

| Biến | Giá trị | Ghi chú |
|---|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | Nối tự động vào Postgres nội bộ Railway |
| `Jwt__SigningKey` | *(chuỗi base64 ≥ 32 byte)* | Tạo bằng `openssl rand -base64 48` |
| `Uploads__RootPath` | `/data/uploads` | Lưu ảnh bền vững trên Volume |
| `DataProtection__KeysPath` | `/data/keys` | Lưu khóa mã hóa OTP trên Volume |
| `PayOs__Mode` | `PayOs` | Bắt buộc ngoài Development |
| `PayOs__ClientId` | `<Client ID payOS>` | Lấy từ dashboard payOS |
| `PayOs__ApiKey` | `<API Key payOS>` | Lấy từ dashboard payOS |
| `PayOs__ChecksumKey` | `<Checksum Key payOS>` | Lấy từ dashboard payOS |
| `PayOs__ReturnUrl` | `https://<domain-railway>/member/payments/qr` | Cập nhật sau Bước 5 |
| `PayOs__CancelUrl` | `https://<domain-railway>/member/payments/qr` | Cập nhật sau Bước 5 |
| `Email__Mode` | `Resend` *(hoặc `Disabled` nếu tạm chưa gửi mail)* | Railway Hobby chặn cổng SMTP (`25`/`465`/`587`/`2525`); dùng `Resend` qua HTTPS (cổng 443). `Smtp` vẫn dùng được ở local/host không chặn SMTP |
| `Email__ApiKey` | `re_...` | API Key (quyền *Sending access*) lấy từ Resend Dashboard |
| `Email__From` | `no-reply@<domain-da-verify>` | Địa chỉ người gửi thuộc domain đã verify trên Resend |
| `Gemini__ApiKey` | *(tùy chọn)* | Để trống hệ thống tự chạy `MockAiClient` |

*(Không cần cấu hình `Cors__AllowedOrigins` khi gộp Frontend + Backend cùng 1 domain Railway. Nếu vẫn muốn chạy FE ở domain riêng, thêm `Cors__AllowedOrigins__0=https://<domain-fe>`.)*

---

## Bước 5: Tạo Domain HTTPS & gắn payOS Webhook
1. Mở service **SCMS** → tab **Settings → Networking → Generate Domain** để lấy domain dạng `https://<ten-app>.up.railway.app`.
2. Cập nhật lại 2 biến `PayOs__ReturnUrl` và `PayOs__CancelUrl` theo domain vừa tạo.
3. Kiểm tra `https://<ten-app>.up.railway.app/health/ready` trả về `Healthy`, và mở trang chủ `https://<ten-app>.up.railway.app` đăng nhập thử.
4. Vào **payOS Dashboard** (hoặc gọi `/confirm-webhook`) đăng ký Webhook URL cố định:
   ```
   https://<ten-app>.up.railway.app/api/webhooks/vietqr
   ```
   Từ đây mỗi lần merge code vào nhánh đang theo dõi, Railway tự build lại và payOS webhook hoạt động 24/7 không cần ngrok.
