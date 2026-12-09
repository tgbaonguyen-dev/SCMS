# Hướng dẫn Deploy & Vận hành SCMS trên Railway (Full Stack + PostgreSQL + payOS + Resend)

Tài liệu này mô tả toàn bộ kiến trúc triển khai thực tế của **SCMS / Kinetra** trên **Railway** (gộp Frontend React/Vite vào `wwwroot/` của Backend `.NET 10` qua `Dockerfile` + `railway.toml`) và liệt kê chi tiết **từng nơi đã cấu hình những gì** để dễ bảo trì, bàn giao hoặc triển khai lại từ đầu.

---

## 1. Kiến trúc tổng quan & luồng kết nối

```text
Trình duyệt người dùng (HTTPS)
   │
   ▼
Railway — Service SCMS (1 container duy nhất: React SPA + .NET 10 API + Hangfire)
   ├──► Railway — Service Postgres (mạng nội bộ: postgres.railway.internal:5432, không mở public)
   ├──► Railway — Volume /data
   │       ├── /data/uploads   (ảnh upload của hội viên/phòng/khóa tập)
   │       └── /data/keys      (khóa ASP.NET Core DataProtection để mã hóa OTP trong Hangfire)
   ├──► payOS API & Webhook
   │       ├── Outbound: tạo link / mã VietQR thanh toán
   │       └── Inbound:  POST https://<domain-railway>/api/webhooks/vietqr (24/7, không cần ngrok)
   └──► Resend HTTPS API (POST https://api.resend.com/emails, cổng 443)
           └── Xác thực domain gửi bằng 4 bản ghi DNS trên Namecheap (DKIM + SPF + DMARC)
                   └──► Hộp thư người dùng (OTP, hướng dẫn kích hoạt, biên lai PDF)
```

---

## 2. Bản đồ nhanh: Mỗi nơi đã setup cái gì?

| Nền tảng | Đã cấu hình gì ở đây | Nơi vào xem / chỉnh khi cần |
|---|---|---|
| **GitHub (`SCMS`)** | Code `Dockerfile`, `railway.toml`, `RailwayConfiguration.cs` (đọc `DATABASE_URL` + `PORT`), `ResendEmailSender.cs` (gửi mail qua HTTPS 443) | Repo GitHub → nhánh `dev` / `main` (merge vào nhánh theo dõi là Railway tự build & deploy) |
| **Railway — Service `SCMS`** | Container chạy cả FE + BE; Volume gắn ở `/data`; toàn bộ biến môi trường (`DATABASE_URL`, `Jwt__*`, `PayOs__*`, `Email__*`, `Uploads__*`, `DataProtection__*`); Domain HTTPS `*.up.railway.app` (target port `8080`) | Railway Project → **SCMS** → tab **Deployments** (xem log), **Variables** (sửa cấu hình), **Volumes**, **Settings → Networking** |
| **Railway — Service `Postgres`** | Database PostgreSQL 17 đã nạp `docs/db/v1.4-2026-12-08/schema.sql` (+ `seed-dev.sql` cho demo); kết nối nội bộ qua `${{Postgres.DATABASE_URL}}`; **đã tắt TCP Proxy công khai** sau khi nạp DB | Railway Project → **Postgres** → tab **Database** / **Variables** / **Settings → Networking** |
| **payOS** | Đăng ký Webhook URL cố định `https://<domain-railway>/api/webhooks/vietqr` để tự xác nhận thanh toán VietQR | payOS Dashboard → kênh thanh toán → **Webhook** (hoặc API `/confirm-webhook`) |
| **Namecheap** | Tên miền riêng (VD: `.me` miễn phí 1 năm từ GitHub Student Developer Pack); giữ Nameservers = `Namecheap BasicDNS`; thêm **4 bản ghi DNS** cho Resend (`TXT resend._domainkey`, `CNAME rsend`, `CNAME send`, `TXT _dmarc`) | Namecheap → **Domain List → Manage → Advanced DNS** |
| **Resend** | Xác minh domain gửi (chọn region Tokyo `ap-northeast-1` cho gần VN); tạo API Key (`re_...`, quyền *Sending access* cho domain) để gửi tối đa 3.000 mail/tháng (100/ngày) miễn phí | Resend Dashboard → **Domains** (trạng thái DNS), **API keys**, **Logs** (xem từng email gửi đi) |

---

## 3. Hướng dẫn setup chi tiết từng bước

### Bước 1: Tạo Project & PostgreSQL trên Railway
1. Vào [railway.com](https://railway.com) → **New Project** → **Deploy from GitHub repo** → chọn repo `SCMS` (chọn nhánh `dev` hoặc `main`).
2. Trong cùng Project đó, bấm **+ New → Database → Add PostgreSQL**.
3. Railway tự đọc `railway.toml` và `Dockerfile` ở root:
   - Stage 1: build Frontend (`frontend/dist`) với `VITE_API_BASE_URL=""` (gọi API cùng origin).
   - Stage 2: publish Backend `.NET 10` (`SCMS.Api`).
   - Stage 3: copy `frontend/dist` vào `/app/wwwroot`, cài `fontconfig` + `fonts-dejavu-core` (cho QuestPDF xuất biên lai tiếng Việt) + `tzdata`.

---

### Bước 2: Nạp Schema DB `v1.5` & đóng Public TCP Proxy

Nếu PostgreSQL đang chạy v1.4, chạy `docs/db/migrations/004_v1.4_to_v1.5_automatic_absence.sql` trước khi bật phiên bản backend mới.
> **Lưu ý quan trọng:** Host `postgres.railway.internal` chỉ phân giải được *bên trong* mạng nội bộ Railway — không thể chạy `psql` trực tiếp từ máy cá nhân vào host này.

1. Mở service **Postgres** → tab **Settings → Networking** → bấm **Add Public Access** (bật tạm TCP Proxy) để Railway sinh biến `DATABASE_PUBLIC_URL`.
2. Chuyển sang tab **Variables** của **Postgres** → copy giá trị `DATABASE_PUBLIC_URL`.
3. Chạy từ máy local để nạp schema (và dữ liệu mẫu nếu cần):
   ```bash
   psql "<DATABASE_PUBLIC_URL>" -f docs/db/v1.5-2026-12-09/schema.sql
   # Tùy chọn: nạp tài khoản & dữ liệu mẫu demo
   psql "<DATABASE_PUBLIC_URL>" -f docs/db/seed-dev.sql
   ```
4. Nạp xong quay lại **Postgres → Settings → Networking** → bấm **Remove TCP Proxy** để đóng kết nối public, chỉ giữ truy cập nội bộ từ service `SCMS`.

---

### Bước 3: Gắn Volume `/data` để giữ ảnh upload & khóa OTP
1. Mở service **SCMS** → tab **Volumes** → **Add Volume**.
2. Đặt **Mount Path** = `/data`.

*(Ảnh upload lưu tại `/data/uploads` và khóa DataProtection mã hóa OTP hàng đợi Hangfire lưu tại `/data/keys` — tách biệt khỏi `/app/wwwroot`, không bị mất khi redeploy.)*

---

### Bước 4: Cấu hình Domain (Namecheap) & Resend (Email qua HTTPS)

**Vì sao cần Resend thay vì Gmail SMTP?**
- Gói **Railway Hobby** chặn toàn bộ cổng SMTP outbound (`25`, `465`, `587`, `2525`) để chống spam, nên `Email__Mode=Smtp` (`smtp.gmail.com`) sẽ luôn lỗi/timeout trên Railway.
- **Resend** gửi qua **HTTPS cổng 443** (`POST https://api.resend.com/emails`), không bị chặn, miễn phí **3.000 email/tháng (100/ngày)** và hỗ trợ đính kèm file PDF biên lai.
- Resend yêu cầu xác minh **1 domain riêng** để gửi OTP tới mọi email người dùng (không dùng `@gmail.com` làm địa chỉ gửi).

#### 4.1. Lấy domain riêng (miễn phí 1 năm cho sinh viên)
1. Kích hoạt **GitHub Student Developer Pack** tại [education.github.com/pack](https://education.github.com/pack).
2. Chọn ưu đãi **Namecheap** (`.me` miễn phí 1 năm, 0đ, không cần thẻ) → bấm link sang `nc.me`.
   - *Lưu ý:* Ở bước checkout `nc.me`, nhập **Primary Email của GitHub** (không nhập email trường nếu trường chưa có trong danh sách riêng của Namecheap), sau đó mở hộp thư xác nhận link và tạo/đăng nhập tài khoản Namecheap để hoàn tất đơn `$0.00`.
   - Kiểm tra Gmail để xác minh email liên hệ ICANN từ Namecheap (`IMMEDIATE VERIFICATION required`) tránh bị khóa tên miền sau 15 ngày.

#### 4.2. Thêm 4 bản ghi DNS vào Namecheap
1. Đăng nhập [resend.com](https://resend.com) bằng GitHub → **Domains → Add Domain** → nhập domain (VD: `example.me`), chọn region **Tokyo (`ap-northeast-1`)**.
2. Mở **Namecheap → Domain List → Manage** (của domain vừa mua) → đảm bảo **Nameservers** là `Namecheap BasicDNS` → mở tab **Advanced DNS → HOST RECORDS**.
3. Bấm **ADD NEW RECORD** và thêm đủ 4 dòng theo đúng bảng Resend cung cấp (nhớ bấm tick xanh **✓** sau mỗi dòng):

| # | Type (Namecheap) | Host (Name) | Value / Target | TTL |
|---|---|---|---|---|
| 1 | `TXT Record` | `resend._domainkey` | *(click copy đủ chuỗi DKIM `p=MIGfMA...` trên Resend)* | Automatic |
| 2 | `CNAME Record` | `rsend` | *(click copy đủ chuỗi SPF `rsend-ap...mta.net` trên Resend)* | Automatic |
| 3 | `CNAME Record` | `send` | *(click copy đủ chuỗi SPF `send.for...mta.net` trên Resend)* | Automatic |
| 4 | `TXT Record` | `_dmarc` | `v=DMARC1; p=none;` | Automatic |

*(Lưu ý: không gõ lặp tên miền vào cột Host vì Resend đã tách sẵn phần prefix; click trực tiếp vào ô Content trên Resend để copy chuỗi đầy đủ thay vì gõ tay.)*

4. Quay lại Resend bấm **Verify DNS Records** (chờ 1–5 phút chuyển xanh **Verified**).
5. Vào **Resend → API keys → Create API Key**:
   - Permission: **Sending access**
   - Domain: chọn đúng domain vừa verify
   - Copy chuỗi `re_...` (chỉ hiện 1 lần).

#### 4.3. Luồng gửi email trong SCMS khi bật `Email__Mode=Resend`
- **OTP đăng ký (`REGISTER`) & kích hoạt (`ACTIVATE`):** gọi trực tiếp `ResendEmailSender.SendOtpAsync` (timeout 15 giây); lỗi HTTP/mạng trả `503 OTP_DELIVERY_FAILED`.
- **OTP quên mật khẩu (`RESET_PASSWORD`):** trả phản hồi đồng nhất ngay (chống dò email), mã hóa OTP bằng DataProtection (`/data/keys`) và đẩy vào **Hangfire** (`OtpEmailJob`, tự retry tối đa 3 lần sau `10s → 30s → 60s`).
- **Hướng dẫn kích hoạt tài khoản:** gửi ngay; nếu lỗi tự đẩy Hangfire retry tối đa 5 lần.
- **Biên lai thanh toán PDF:** đẩy vào Hangfire (`PaymentReceiptEmailJob`) → render PDF bằng QuestPDF → đính kèm base64 (`content_type: application/pdf`) gửi qua Resend (tự retry tối đa 5 lần).

---

### Bước 5: Khai báo Biến môi trường (Variables) cho service `SCMS`
Mở tab **Variables** của service **SCMS** trên Railway và khai báo:

| Biến | Giá trị mẫu / Quy ước | Ghi chú |
|---|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | Variable Reference nối nội bộ sang Postgres Railway |
| `Jwt__SigningKey` | `<chuỗi base64 ≥ 32 byte>` | Tạo bằng `openssl rand -base64 48` |
| `Uploads__RootPath` | `/data/uploads` | Lưu ảnh upload bền vững trên Volume `/data` |
| `DataProtection__KeysPath` | `/data/keys` | Lưu khóa mã hóa OTP bền vững trên Volume `/data` |
| `PayOs__Mode` | `PayOs` | Bắt buộc ngoài môi trường Development |
| `PayOs__ClientId` | `<Client ID payOS>` | Lấy từ payOS Dashboard |
| `PayOs__ApiKey` | `<API Key payOS>` | Lấy từ payOS Dashboard |
| `PayOs__ChecksumKey` | `<Checksum Key payOS>` | Lấy từ payOS Dashboard |
| `PayOs__ReturnUrl` | `https://<domain-railway>/member/payments/qr` | Cập nhật theo domain ở Bước 6 |
| `PayOs__CancelUrl` | `https://<domain-railway>/member/payments/qr` | Cập nhật theo domain ở Bước 6 |
| `Email__Mode` | `Resend` *(hoặc `Disabled` nếu tạm chưa gửi mail)* | Dùng `Resend` trên Railway Hobby; `Smtp` vẫn hoạt động ở local/host mở cổng SMTP |
| `Email__ApiKey` | `re_...` | API Key (quyền *Sending access*) từ Resend |
| `Email__From` | `no-reply@<domain-da-verify>` | Phải thuộc đúng domain đã verify xanh trên Resend |
| `Email__SenderName` | `Kinetra` *(tùy chọn)* | Tên hiển thị người gửi (mặc định `Kinetra`) |
| `Gemini__ApiKey` | *(tùy chọn)* | Để trống hệ thống tự chạy `MockAiClient` |

*(Không cần cấu hình `Cors__AllowedOrigins` khi gộp Frontend + Backend cùng 1 domain Railway. Nếu tách FE ở domain riêng, thêm `Cors__AllowedOrigins__0=https://<domain-fe>`.)*

---

### Bước 6: Tạo Domain HTTPS trên Railway & gắn payOS Webhook
1. Mở service **SCMS → Settings → Networking → Generate Domain** (chọn target port `8080`) để lấy URL `https://<ten-app>.up.railway.app`.
   - *(Tùy chọn)* Nếu muốn gắn subdomain đẹp từ domain riêng (VD: `kinetra.<domain>`), bấm **+ Custom Domain** trên Railway rồi thêm 1 bản ghi `CNAME` (`Host: kinetra`, `Target`: giá trị Railway cấp) trong Namecheap → Advanced DNS.
2. Cập nhật lại 2 biến `PayOs__ReturnUrl` và `PayOs__CancelUrl` theo domain HTTPS chính thức.
3. Kiểm tra nhanh:
   - `GET https://<domain>/health/ready` → trả về `200 Healthy`
   - `GET https://<domain>/` → hiển thị giao diện Kinetra
4. Đăng ký Webhook URL cố định trên **payOS Dashboard** (hoặc gọi API `/confirm-webhook`):
   ```text
   https://<domain>/api/webhooks/vietqr
   ```

---

## 4. Xử lý sự cố nhanh (Troubleshooting)

| Triệu chứng | Nguyên nhân phổ biến | Cách kiểm tra & khắc phục |
|---|---|---|
| `psql: could not translate host name "postgres.railway.internal"` | Chạy `psql` từ máy local bằng URL nội bộ | Bật tạm TCP Proxy trên Postgres, dùng `DATABASE_PUBLIC_URL`, chạy xong nhớ xóa TCP Proxy |
| App crash ngay khi boot với lỗi `Email:*` | Thiếu `Email__ApiKey` hoặc `Email__From` sai định dạng khi `Email__Mode=Resend` | Xem **Railway → SCMS → Deployments → View Logs**, kiểm tra lại 3 biến `Email__*` |
| Gửi OTP báo `503 OTP_DELIVERY_FAILED` | Domain trên Resend chưa xanh **Verified**, `Email__From` không thuộc domain đã verify, hoặc API Key sai/thiếu quyền | Mở **Resend → Domains** (xác nhận Verified) và **Resend → Logs** xem mã lỗi chi tiết; kiểm tra **Railway Logs** xem dòng `Resend email delivery failed with HTTP <StatusCode>` |
| Không nhận được mail dù Resend báo `Delivered` | Thư rơi vào mục Spam / Quảng cáo lần đầu | Kiểm tra mục Spam/Promotions và đảm bảo đã thêm bản ghi `TXT _dmarc` ở Bước 4.2 |
| payOS thanh toán xong nhưng đơn không tự cập nhật | Webhook URL chưa trỏ đúng domain HTTPS hiện tại hoặc sai `PayOs__ChecksumKey` | Kiểm tra lại URL `https://<domain>/api/webhooks/vietqr` trên payOS và log request tại Railway |
