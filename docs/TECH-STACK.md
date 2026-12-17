# Tech stack của Kinetra (SCMS)

Tài liệu này giải thích từng công nghệ nhóm dùng: **nó là gì, vì sao chọn, dùng ở đâu trong dự án và dùng như thế nào**. Viết cho người mới học C# và React.

Mỗi mục có nhãn trạng thái:

- **Đã cài**: đã có trong repo, dùng được ngay.
- **Sẽ cài**: đã chốt sẽ dùng, cài khi làm tới phần đó.

---

## 1. Bức tranh tổng thể

```
Trình duyệt (người dùng)
   │  HTTPS, JSON
   ▼
Frontend: React + TypeScript (frontend/)
   │  gọi API: GET/POST http://localhost:5012/api/...
   ▼
Backend: ASP.NET Core 10 (backend/)
   ├─ SCMS.Api        Controllers: nhận request, kiểm tra quyền
   ├─ SCMS.Business   Services: xử lý nghiệp vụ
   ├─ SCMS.Data       Repositories + AppDbContext: đọc, ghi database
   └─ SCMS.Domain     Entity, enum dùng chung
   │  SQL qua EF Core
   ▼
PostgreSQL 17 (chạy bằng Docker)

Backend còn gọi ra ngoài: payOS (VietQR), Email (OTP + thông báo), AI (Gemini + bản giả lập dự phòng)
```

Một request đi theo đường: **Trình duyệt → Controller → Service → Repository → Database**, rồi kết quả đi ngược lại.

---

## 2. Frontend

### 2.1 React 19 · Đã cài

**Là gì:** thư viện JavaScript để xây giao diện từ các **component**, mỗi component là một mảnh giao diện tự quản lý dữ liệu của nó.

**Vì sao chọn:** phổ biến nhất, nhiều tài liệu, dễ tìm người hỗ trợ.

**Dùng như thế nào:**

```tsx
// Một component hiển thị thẻ lớp học
function ClassCard({ name, seatsLeft }: { name: string; seatsLeft: number }) {
  return (
    <div>
      <h3>{name}</h3>
      <p>{seatsLeft > 0 ? `Còn ${seatsLeft} chỗ` : 'Đã đầy'}</p>
    </div>
  )
}
```

Dữ liệu thay đổi thì dùng `useState`, gọi API khi mở trang thì dùng `useEffect` (hoặc thư viện như TanStack Query nếu nhóm FE muốn).

### 2.2 TypeScript · Đã cài

**Là gì:** JavaScript có thêm **kiểu dữ liệu**. Viết sai kiểu thì báo lỗi ngay lúc code, không đợi tới lúc chạy.

**Dùng như thế nào:** khai báo kiểu cho dữ liệu nhận từ API, để cả nhóm biết API trả về gì.

```ts
type ClassDto = {
  id: number
  name: string
  startDate: string   // ISO, ví dụ "2026-12-09"
  seatsLeft: number
}
```

Hook `pre-push` chạy `tsc -b`: code sai kiểu thì **không push được**.

### 2.3 Vite · Đã cài

**Là gì:** công cụ chạy server lúc phát triển và đóng gói (build) frontend. Lưu file là trình duyệt cập nhật ngay.

```bash
cd frontend
npm install      # lần đầu, hoặc khi package.json đổi
npm run dev      # mở http://localhost:5173
npm run build    # đóng gói ra thư mục dist/
```

Biến môi trường của frontend đặt trong `frontend/.env.local` (copy từ `.env.example`). Chỉ biến bắt đầu bằng `VITE_` mới dùng được trong code, ví dụ `import.meta.env.VITE_API_BASE_URL`. **Không để bí mật ở đây**, vì mọi thứ trong frontend đều lộ ra trình duyệt.

### 2.4 Tailwind CSS v4 · Đã cài

**Là gì:** viết giao diện bằng các class có sẵn ngay trong HTML, không cần file CSS riêng.

```tsx
<button className="rounded-lg bg-orange-500 px-4 py-2 font-semibold text-black hover:bg-orange-600">
  Đăng ký lớp
</button>
```

Màu, font, khoảng cách nên lấy theo Figma của nhóm (cam `#FF7A1A`, nền tối, font Chakra Petch và Be Vietnam Pro).

### 2.5 oxlint · Đã cài

**Là gì:** công cụ soát lỗi code JavaScript/TypeScript (biến không dùng, lỗi hay gặp). Rất nhanh.

```bash
cd frontend && npm run lint
```

---

## 3. Backend

### 3.1 .NET 10 và ASP.NET Core 10 · Đã cài

**Là gì:** .NET là nền tảng chạy code C#. ASP.NET Core là phần để viết **Web API**. Bản 10 là bản hỗ trợ dài hạn (LTS) hiện tại; .NET 8 đã hết hỗ trợ tháng 11/2026 nên nhóm dùng 10.

**Cấu trúc 4 project** (thư mục `backend/src/`):

| Project | Chứa gì | Được gọi bởi |
|---|---|---|
| `SCMS.Api` | Controllers, `Program.cs`, cấu hình | Trình duyệt |
| `SCMS.Business` | Services (nghiệp vụ), validator, DTO | Api |
| `SCMS.Data` | `AppDbContext`, Repositories | Business |
| `SCMS.Domain` | Entity (`User`, `Class`, `Order`…), enum | Cả ba |

**Lệnh thường dùng:**

```bash
cd backend
dotnet build SCMS.slnx                     # biên dịch
dotnet run --project src/SCMS.Api          # chạy API ở http://localhost:5012
dotnet test SCMS.slnx                      # chạy test
dotnet format SCMS.slnx                    # tự sửa format code
```

Kiểm tra API sống: mở `http://localhost:5012/health`.

### 3.2 Controller → Service → Repository · Quy ước của nhóm

Mỗi lớp làm đúng một việc:

```csharp
// SCMS.Api/Controllers/Scheduling/ClassesController.cs
[ApiController]
[Route("api/classes")]
public class ClassesController : ControllerBase
{
    private readonly IClassService _classService;

    public ClassesController(IClassService classService)
    {
        _classService = classService;
    }

    [HttpPost("{classId}/enrollments")]
    public async Task<IActionResult> Enroll(int classId)
    {
        int memberId = User.GetUserId();                // lấy từ JWT
        var result = await _classService.EnrollAsync(classId, memberId);
        return Ok(result);
    }
}
```

```csharp
// SCMS.Business/Services/Scheduling/ClassService.cs
public class ClassService : IClassService
{
    private readonly IClassRepository _classes;
    private readonly IEnrollmentRepository _enrollments;
    private readonly IUnitOfWork _unitOfWork;

    public ClassService(IClassRepository classes, IEnrollmentRepository enrollments, IUnitOfWork unitOfWork)
    {
        _classes = classes;
        _enrollments = enrollments;
        _unitOfWork = unitOfWork;
    }

    public async Task<EnrollmentDto> EnrollAsync(int classId, int memberId)
    {
        var cls = await _classes.GetByIdAsync(classId)
                  ?? throw new NotFoundException("Không tìm thấy lớp");

        if (await _enrollments.CountActiveAsync(classId) >= cls.Capacity)
            throw new BusinessException("Lớp đã đầy");

        var enrollment = new Enrollment(classId, memberId);
        _enrollments.Add(enrollment);                    // chỉ thêm vào bộ nhớ

        await _unitOfWork.SaveChangesAsync();            // lưu MỘT lần ở cuối
        return EnrollmentDto.From(enrollment);
    }
}
```

**Ba quy tắc:**

1. Controller không chứa nghiệp vụ, không gọi database.
2. Repository **không bao giờ** gọi `SaveChanges`.
3. Service gọi `SaveChangesAsync()` **đúng một lần** ở cuối mỗi nghiệp vụ.

### 3.3 Dependency Injection (DI) · Có sẵn trong ASP.NET Core

**Là gì:** thay vì tự `new` đối tượng, ta **đăng ký** một lần, ASP.NET Core tự tạo và đưa vào constructor (như `ClassService` nhận `IClassRepository` ở trên).

**Đăng ký ở đâu:** `SCMS.Data/DependencyInjection.cs` (repository) và `SCMS.Business/DependencyInjection.cs` (service).

```csharp
services.AddScoped<IClassRepository, ClassRepository>();   // trong AddData
services.AddScoped<IClassService, ClassService>();         // trong AddBusiness
```

`AddScoped` nghĩa là mỗi request dùng chung một đối tượng. Repository và service luôn dùng `AddScoped`.

### 3.4 EF Core + Npgsql · Đã cài

**Là gì:** **EF Core** là ORM: viết C# thay vì SQL, EF tự dịch sang SQL. **Npgsql** là "driver" để EF Core nói chuyện với PostgreSQL.

**Các khái niệm chính:**

| Khái niệm | Ý nghĩa | Trong Kinetra |
|---|---|---|
| Entity | Lớp C# ứng với một bảng | `Class` ↔ bảng `classes` (41 entity trong `SCMS.Domain/Entities/`) |
| `DbContext` | Cửa vào database, theo dõi thay đổi | `AppDbContext` (gồm cả `IUnitOfWork`) |
| `DbSet<T>` | Một bảng trong `DbContext` | `public DbSet<Class> Classes { get; set; }` |
| Schema & Migration | Thiết kế **DB-First**: sửa `schema.sql` + viết SQL nâng cấp | `docs/db/v1.3-2026-12-06/schema.sql` & `docs/db/migrations/` |

**Truy vấn mẫu trong repository:**

```csharp
public async Task<List<ClassListItem>> GetOpenClassesAsync(int sportId)
{
    return await _db.Classes
        .AsNoTracking()                              // chỉ đọc thì thêm dòng này
        .Where(c => c.DeletedAt == null && c.Course.SportId == sportId && c.Status == "OPEN")
        .Select(c => new ClassListItem(c.Id, c.Name, c.MaxStudents))
        .ToListAsync();
}
```

**Cập nhật database theo quy trình DB-First:**

- **Máy mới cài lần đầu:** nạp thẳng `docs/db/v1.3-2026-12-06/schema.sql` vào PostgreSQL 17.
- **Máy đã có bản DB cũ:** chạy script nâng cấp idempotent trong `docs/db/migrations/` (xem `docs/db/migrations/README.md`).
- Khi cần đồng bộ lại Entity/`AppDbContext` sau khi đổi schema, chạy `dotnet ef dbcontext scaffold` và giữ nguyên 6 quy tắc tùy biến trong `AppDbContext.cs` (đã có `AppDbContextModelTests` bảo vệ, xem `backend/AGENTS.md`).

### 3.5 Unit of Work · Đã có (`IUnitOfWork`)

**Là gì:** gom nhiều thay đổi rồi lưu **một lần** trong một transaction: hoặc tất cả thành công, hoặc không có gì được lưu.

Ví dụ thu tiền mặt phải làm 4 việc: đổi trạng thái đơn, ghi thanh toán, ghi danh, ghi nhật ký. Nếu bước 3 lỗi thì không được để tiền đã ghi mà học viên chưa vào lớp.

Trong Kinetra, `AppDbContext` chính là Unit of Work. Service chỉ thấy interface một hàm:

```csharp
public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
```

### 3.6 FluentValidation · Đã dùng cho API xác thực

**Là gì:** viết quy tắc kiểm tra dữ liệu đầu vào thành class riêng, dễ đọc hơn `if` rải rác.

```csharp
public class CreateClassRequestValidator : AbstractValidator<CreateClassRequest>
{
    public CreateClassRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Capacity).GreaterThan(0);
        RuleFor(x => x.StartDate).GreaterThanOrEqualTo(DateOnly.FromDateTime(DateTime.Today));
    }
}
```

Nghiệp vụ cần đọc database (ví dụ "phòng còn trống không") thì để trong service, không để trong validator.

### 3.7 JWT + refresh token

**Là gì:** sau khi đăng nhập, server trả về:

- **Access token (JWT):** chuỗi có chữ ký, chứa id người dùng và vai trò, sống ngắn (ví dụ 15 phút). Frontend gửi kèm mọi request trong header `Authorization: Bearer <token>`.
- **Refresh token:** sống dài hơn, chỉ dùng để xin access token mới khi cái cũ hết hạn.

Máy chủ lưu bản băm của refresh token trong `refresh_tokens`. Mỗi access token gắn với một bản ghi phiên. API kiểm tra phiên và trạng thái tài khoản sau khi xác minh chữ ký để việc thu hồi có hiệu lực ngay.

### 3.8 Phân quyền bằng `[RequirePermission]` · Sẽ làm (Đạt phụ trách)

**Là gì:** mỗi API ghi rõ cần quyền nào. 33 quyền hiện hành đọc từ bảng `role_permissions` và cache lại, nên Quản lý bật hay tắt quyền có hiệu lực mà không phải sửa code.

```csharp
[HttpPost("{orderId}/cash")]
[RequirePermission("payment.cash")]          // chỉ ai có quyền thu tiền mặt mới gọi được
public async Task<IActionResult> PayCash(int orderId) { ... }
```

Quy tắc kiểu "chỉ xem lớp mình dạy" hay "chỉ xem dữ liệu của mình" thì kiểm tra trong service.

### 3.9 OpenAPI và Swagger UI

**Là gì:** **OpenAPI** là bản mô tả toàn bộ API (đường dẫn, tham số, dữ liệu trả về) dạng JSON, ASP.NET Core tự sinh từ code. **Swagger UI** là trang web để đọc và bấm thử API.

- Bản mô tả: `http://localhost:5012/openapi/v1.json` (chỉ bật ở môi trường Development).
- Swagger UI ở `http://localhost:5012/swagger` trong môi trường Development. Nút **Authorize** nhận `accessToken` và tự gắn header Bearer khi gọi các API yêu cầu đăng nhập.

**Cách nhóm dùng:** đầu mỗi tuần BE và FE chốt API dựa trên file này. FE dựa vào đó để khai báo kiểu TypeScript và làm trước với dữ liệu giả.

### 3.10 Hangfire · Đã dùng cho email quên mật khẩu

**Là gì:** chạy **tác vụ nền** theo lịch hoặc theo hẹn giờ, không cần ai bấm. Hàng đợi lưu ngay trong PostgreSQL, nên không cần cài thêm Redis.

| Tác vụ trong Kinetra | Khi nào chạy |
|---|---|
| Hủy đơn chờ thanh toán quá 15 phút, nhả chỗ | Hẹn giờ 15 phút sau khi tạo đơn |
| Chốt điểm danh và kết quả buổi học | 23:59 mỗi ngày |
| Nhắc lịch học | Theo cấu hình |

```csharp
// Hẹn giờ một việc
BackgroundJob.Schedule<IOrderService>(s => s.ExpireAsync(orderId), TimeSpan.FromMinutes(15));

// Việc lặp lại mỗi ngày lúc 23:59
RecurringJob.AddOrUpdate<IAttendanceService>("close-attendance", s => s.CloseTodayAsync(), "59 23 * * *");
```

Email quên mật khẩu dùng hàng đợi Hangfire khi bật SMTP. Các tác vụ nền còn lại nằm trong kế hoạch triển khai.

### 3.11 Serilog · Sẽ cài

**Là gì:** ghi log có cấu trúc (kèm thời gian, mức độ, dữ liệu) ra console hoặc file, để tìm lỗi khi chạy.

```csharp
_logger.LogInformation("Đơn {OrderId} đã thanh toán qua {Method}", orderId, "VietQR");
```

Không ghi mật khẩu, OTP hay token vào log.

### 3.12 QuestPDF và ClosedXML · Sẽ cài

- **QuestPDF:** tạo file **PDF** bằng code C#. Dùng cho **biên nhận thanh toán**.
- **ClosedXML:** tạo file **Excel**. Dùng cho **xuất báo cáo** doanh thu, danh sách học viên.

### 3.13 Mapping Entity ↔ DTO · Đã chốt (viết tay)

Nhóm **không dùng AutoMapper** để tránh lỗi ẩn lúc chạy và giữ code rõ ràng cho người mới học C#. Mỗi DTO viết sẵn hàm static `From(...)` tường minh (ví dụ `ClassDto.From(entity)`).

---

## 4. Cơ sở dữ liệu: PostgreSQL 17 · Đã cài (qua Docker)

**Là gì:** hệ quản trị cơ sở dữ liệu quan hệ, miễn phí, mạnh. Thiết kế có 42 bảng (xem `docs/db/v1.3-2026-12-06/scms.dbml` và `docs/db/v1.3-2026-12-06/README.md`).

**Chạy:**

```bash
docker compose up -d       # bật PostgreSQL ở localhost:5432 (user, mật khẩu, database đều là scms)
docker compose down        # tắt
docker compose down -v     # tắt và XÓA dữ liệu
```

**Các tính năng nhóm dựa vào để giữ dữ liệu đúng** (đặt ngay trong database, không chỉ kiểm tra trong code):

| Tính năng | Chống lỗi gì |
|---|---|
| Ràng buộc loại trừ `btree_gist` trên `sessions` | Hai buổi học trùng phòng hoặc trùng huấn luyện viên |
| Unique một phần trên `enrollments` | Một học viên đăng ký trùng một lớp |
| `payments.provider_txn_id` unique | Webhook gửi lặp làm ghi tiền hai lần |
| `xmin` làm RowVersion trên `classes`, `orders`, `payments`, `system_settings` | Hai người cùng sửa một bản ghi, người sau ghi đè người trước |
| Trigger cấm sửa, xóa `audit_logs`, `invoices` | Sửa nhật ký hoặc biên nhận sau khi đã tạo |

**Xem dữ liệu:** dùng DBeaver, pgAdmin hoặc extension database trong VS Code / Rider, kết nối `localhost:5432`, user `scms`.

---

## 5. Tích hợp bên ngoài

Mọi dịch vụ ngoài đều đi qua **interface**, kèm một **bản giả lập** để chạy và test khi chưa có tài khoản thật:

| Interface | Bản thật | Bản giả lập làm gì |
|---|---|---|
| `IPaymentGateway` | payOS (VietQR) | Tạo mã QR giả, có API giả lập "đã nhận tiền" |
| `IEmailSender` | MailKit gửi SMTP với STARTTLS (ví dụ Gmail App Password) | Ghi thư `.eml` vào thư mục pickup riêng trong Development |
| `IAiClient` | Gemini API (`gemini-3.5-flash-lite` + File Search trên 10 giáo trình PDF) | Tự fallback về `MockAiClient` khi chưa cấu hình `Gemini:ApiKey` |

Đổi giữa bản thật và bản giả lập chỉ cần sửa dòng đăng ký DI. Không phải sửa service.

### Webhook của payOS

Khi học viên chuyển khoản, payOS **tự gọi vào API của Kinetra** (`POST /api/payments/webhook`) để báo có tiền. Hệ thống phải:

1. Kiểm tra chữ ký payOS gửi kèm, để chống giả mạo.
2. Kiểm tra `provider_txn_id` đã ghi chưa. Nếu đã ghi thì bỏ qua, vì payOS có thể gửi lặp.
3. Đối chiếu đơn: còn hạn, đủ tiền, lớp còn chỗ. Nếu không khớp thì chuyển "Cần xử lý" (FR-3.6).

---

## 6. Kiểm thử

### 6.1 xUnit · Đã cài

**Là gì:** framework viết test cho C#. Mỗi hàm có `[Fact]` là một test.

```csharp
[Fact]
public void ClassIsFullWhenEnrollmentsReachCapacity()
{
    var cls = new Class(capacity: 2);
    cls.AddEnrollment(1);
    cls.AddEnrollment(2);

    Assert.True(cls.IsFull);
}
```

```bash
dotnet test backend/SCMS.slnx
```

### 6.2 WebApplicationFactory · Đã cài

Chạy cả API trong bộ nhớ để test như một request thật (đang dùng cho test `/health`).

### 6.3 Testcontainers · Sẽ cài

**Là gì:** mỗi lần chạy test, tự bật một PostgreSQL **thật** trong Docker rồi tắt đi. Nhờ vậy test được cả các ràng buộc chỉ PostgreSQL mới có (chống trùng lịch, unique một phần), mà không đụng database đang dùng để code. Cần bật Docker khi chạy test.

---

## 7. Công cụ làm việc chung

### 7.1 Docker và Docker Compose · Đã dùng

**Là gì:** chạy phần mềm (ở đây là PostgreSQL) trong "container" đóng gói sẵn. Không phải tự cài PostgreSQL lên máy, và mọi người dùng đúng một phiên bản. File cấu hình: `compose.yaml` ở gốc repo.

### 7.2 Cấu hình `appsettings` · Đã có

ASP.NET Core đọc cấu hình theo thứ tự, file sau ghi đè file trước:

1. `appsettings.json`: mặc định chung, có commit.
2. `appsettings.Development.json`: giá trị dev chung (database Docker), có commit.
3. `appsettings.Local.json`: **riêng máy bạn, không commit**. Copy từ `appsettings.Local.example.json`, để mật khẩu và API key ở đây.

### 7.3 Git, GitHub và lefthook · Đã dựng

- Tạo nhánh từ `dev` (`feat/scheduling-create-class`), commit theo Conventional Commits bằng tiếng Anh, mở PR vào `dev`.
- **lefthook** tự kiểm tra trước khi commit và push: định dạng commit, tên nhánh, tài liệu SRS, `dotnet format`, lỗi TypeScript.
- Chi tiết: `README.md` và `AGENTS.md` ở gốc repo.

---

## 8. Bảng tóm tắt

| Nhóm | Công nghệ | Trạng thái | Dùng cho |
|---|---|---|---|
| Frontend | React 19, TypeScript | Đã cài | Giao diện |
| | Vite | Đã cài | Chạy dev, đóng gói |
| | Tailwind CSS v4 | Đã cài | Style |
| | oxlint | Đã cài | Soát lỗi code |
| Backend | ASP.NET Core 10 | Đã cài | Web API |
| | EF Core + Npgsql | Đã cài | Đọc, ghi database |
| | FluentValidation | Đã cài | Kiểm tra dữ liệu đầu vào của API xác thực |
| | JWT + refresh token | Đã cài | Đăng nhập và quản lý phiên |
| | OpenAPI / Swagger UI | Đã cài | Mô tả và thử API trong Development |
| | Hangfire | Đã cài cho email quên mật khẩu | Hàng đợi và thử lại email qua SMTP |
| | Serilog | Sẽ cài | Ghi log |
| | QuestPDF, ClosedXML | Sẽ cài | Biên nhận PDF, báo cáo Excel |
| Database | PostgreSQL 17 | Đã cài (Docker) | Lưu dữ liệu |
| Kiểm thử | xUnit, WebApplicationFactory | Đã cài | Test |
| | Testcontainers | Sẽ cài | Test với PostgreSQL thật |
| Công cụ | Docker Compose, GitHub, lefthook | Đã dựng | Môi trường, quy trình |

## 9. Học thêm ở đâu

- React: https://react.dev/learn
- TypeScript: https://www.typescriptlang.org/docs/handbook/intro.html
- Tailwind CSS: https://tailwindcss.com/docs
- ASP.NET Core Web API: https://learn.microsoft.com/aspnet/core/web-api
- EF Core: https://learn.microsoft.com/ef/core/
- Hangfire: https://docs.hangfire.io
- FluentValidation: https://docs.fluentvalidation.net
- payOS: https://payos.vn/docs
