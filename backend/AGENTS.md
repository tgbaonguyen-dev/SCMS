# AGENTS.md (backend)

Rules for `backend/`. The root `AGENTS.md` (Git rules, hooks, docs) also applies.

## Commands

```bash
cd backend
dotnet build SCMS.slnx
dotnet test SCMS.slnx
dotnet run --project src/SCMS.Api        # http://localhost:5012
dotnet format SCMS.slnx                  # the pre-push hook runs --verify-no-changes
```

Database for development: `docker compose up -d` at the repo root starts PostgreSQL 17 (`compose.yaml`, user/password/database `scms`, port 5432, named volume `postgres-data`). `docker compose down -v` deletes the data.

Health endpoints: `/health` only says the process is up (no database call, used by tests); `/health/ready` also opens a database connection and returns 503 when PostgreSQL is unreachable.

## Layout

`SCMS.slnx`, `global.json` (SDK 10.0.4xx), `Directory.Build.props` (net10.0, nullable, implicit usings; default analyzers, warnings do not fail the build), `.editorconfig`, `src/SCMS.Api`, `src/SCMS.Business`, `src/SCMS.Data`, `src/SCMS.Domain`, `tests/SCMS.Tests`. References: Api → Business, Domain; Business → Data, Domain; Data → Domain. `/health` is covered by a WebApplicationFactory smoke test.

## Code conventions (Controller → Service → Repository)

- **Keep it simple for C# beginners:** write plain, explicit code (classic constructors, normal `if/else` and `switch`, short comments on non-obvious lines). **Avoid** complex syntax/patterns (`Primary Constructors`, `Span<T>`, `ValueTask<T>`, `IAsyncEnumerable<T>`, `dynamic`, `MediatR`, `AutoMapper`, monadic `Result/Either`).
- **One file = one main class**, file name matches class name, organized by the 10 domain modules (`Identity`, `Membership`, `Scheduling`, `Payments`, `Training`, `Support`, `AI`, `Reporting`, `Notifications`, `Audit`).
- `SCMS.Api/Controllers/<Module>/`: HTTP only. Always use `[ApiController]`, `[Route("api/...")]`, `[RequirePermission("...")]`, return `ActionResult<T>`, call **one** service method. Never accept or return Domain Entities directly — always use Request/Response DTOs. Never write `try/catch` in controllers (handled by one Global Exception Middleware).
- `SCMS.Business/Services/<Module>/`: all business rules, FluentValidation validators (format/length checks only, no DB queries in validators), DTOs with manual static mapping (`ClassDto.From(entity)`), and strongly-typed `IOptions<T>` for config (`JwtOptions`, `PayOsOptions`). A service method is one use case and ends with **exactly one** `await _unitOfWork.SaveChangesAsync(ct)`.
- `SCMS.Data/Repositories/<Module>/`: one repository per aggregate with named query methods (`GetOpenClassesAsync`), not a generic `IRepository<T>`. Repositories add, update or remove tracked entities and **never call `SaveChanges`**. Read-only queries always use `.AsNoTracking()` and `.Select(...)`; never use lazy loading; use explicit `.Include(...)` when needed. Each entity has its own `Configurations/<Entity>Configuration.cs` (`IEntityTypeConfiguration<T>`).
- **Async & I/O:** every DB/HTTP/Email call uses `async`/`await` and accepts `CancellationToken ct = default`. **Never** call `.Result` or `.Wait()`.
- **Error handling:** services throw shared custom exceptions in `SCMS.Business/Common/Exceptions/` (`ValidationException` → 400, `ForbiddenException` → 403, `NotFoundException` → 404, `ConflictException` / `BusinessException` → 409/400). One Global Exception Middleware in `SCMS.Api` converts them into standard JSON error responses.
- **Logging:** inject `ILogger<T>` and use named structured templates (`_logger.LogInformation("Paid order {OrderCode}", code)`), never `$""` string interpolation. Never log passwords, OTPs, JWTs, or API keys.
- `IUnitOfWork` (`SCMS.Data/Common`) is implemented by `AppDbContext` and registered as the same scoped instance, so one request shares one context and one transaction.
- Registration: `SCMS.Data.DependencyInjection.AddData` and `SCMS.Business.DependencyInjection.AddBusiness`; `Program.cs` only calls `AddBusiness`. Connection string name: `Default`.

## Naming conventions

| Element | Rule | Examples |
|---|---|---|
| Class, Record, Enum, Property, Method, Constant | `PascalCase` | `ClassService`, `StartDate`, `MaxPageSize` |
| Interface | `I` + `PascalCase` | `IClassService`, `IUnitOfWork` |
| Local variable, parameter | `camelCase` | `memberId`, `seatsLeft` |
| Private field | `_camelCase` | `_classRepository`, `_unitOfWork`, `_logger` |
| Boolean | `Is` / `Has` / `Can` / `Should` | `IsFull`, `HasHealthFlag`, `CanCancel` |
| Async method | Verb + `Async` | `GetByIdAsync`, `GetListAsync`, `CreateAsync`, `UpdateAsync`, `DeleteAsync`, `EnrollAsync` (do not mix `Fetch`/`Find`/`Make`) |
| Controller / Service / Repo / Config | Consistent suffix | `ClassesController`, `ClassService`, `ClassRepository`, `ClassConfiguration` |
| DTO / Validator / Options | Consistent suffix | `CreateClassRequest`, `ClassDto`, `ClassListItemDto`, `CreateClassRequestValidator`, `JwtOptions` |

## REST API conventions

- **Routes:** lowercase `kebab-case`, plural nouns under `/api/`: `/api/classes`, `/api/membership-plans`, `/api/support-tickets/{id}/replies`.
- **Non-CRUD actions:** `POST /api/<resource>/{id}/<verb>` (e.g. `POST /api/classes/{id}/open`, `POST /api/orders/{id}/cash`).
- **HTTP methods & status codes:** `GET` → `200` / `404`; `POST` (create) → `201` (or `200` for actions/login); `PUT`/`PATCH` → `200` / `204`; `DELETE` (soft delete) → `204`; errors → `400`, `401`, `403`, `404`, `409`.
- **JSON & query params:** `camelCase` (`startDate`, `seatsLeft`, `?page=1&pageSize=20&sportId=2`).
- **Pagination:** every list endpoint uses offset pagination (`page` default `1`, `pageSize` default `20`, max `100`) and returns `PagedResult<T>` (`Items`, `Page`, `PageSize`, `TotalCount`).
- **Formats:** `DateOnly` as `"YYYY-MM-DD"`, `DateTimeOffset` as ISO 8601 UTC (`"2026-12-02T11:00:00Z"`), money as integer VND (`1200000`).

## Agreed direction

Recorded in `docs/design/DESIGN.md`, `docs/HANDOFF.md` §6, and `docs/db/v1.3-2026-12-06/scms.dbml` (always use the latest `docs/db/v*/` folder):

- 3-layer `Api → Business → Data` plus a shared `Domain` project; shared code goes in a `Common` folder of an existing project (no Contracts/BuildingBlocks projects). Business is foldered by domain (Identity, Membership, Scheduling, Payments, Training, Support, AI, Reporting, Notifications, Audit).
- ASP.NET Core 10 (.NET 8 left support in November 2026), EF Core + Npgsql, PostgreSQL 17, Hangfire (PostgreSQL storage, also handles Email retry queue), JWT + refresh tokens, FluentValidation, Serilog, Swagger, ClosedXML, QuestPDF, xUnit + Testcontainers, Docker Compose. No Redis.
- External services behind interfaces with fake implementations: `IPaymentGateway` (VietQR webhook), `IEmailSender` (OTP & notifications; no SMS), `IAiClient` (mock only).
- Authorization: `[RequirePermission("code")]` via a custom `IAuthorizationPolicyProvider`, permissions read from `role_permissions` and cached; scope rules ("own class", "own data") enforced in services.
- Schema & EF Core conventions (**Database-First**: `docs/db/<latest>/schema.sql` → PostgreSQL 17 → `dotnet ef dbcontext scaffold`):
  - Primary keys: `smallint` (`roles`, `permissions`), `int` (35 business tables), `bigint` (5 high-volume/log tables: `otp_codes`, `refresh_tokens`, `check_ins`, `notifications`, `audit_logs`).
  - Free-form text uses PostgreSQL `text` with length rules enforced in Backend via FluentValidation; fixed `varchar(n)` is only for structured codes (`phone`, `member_code`, `order_code`, `receipt_no`, `code`, `key`…).
  - Enums are stored as `varchar(30)` via `.HasConversion<string>()` (no PostgreSQL native `ENUM`, no rigid DB enum CHECK) and managed in `SCMS.Domain/Enums/`.
  - Soft delete (`deleted_at timestamptz` + partial unique `WHERE deleted_at IS NULL`) on user-deletable tables; never hard-delete. EF Global Query Filters (`DeletedAt == null`) are applied **only** to leaf tables (`HolidayClosure`, `ProgressNote`, `BodyMeasurement`); parent catalog tables (`Sport`, `Course`, `MembershipPlan`, `Class`) filter `DeletedAt == null` explicitly in catalog queries so historical JOINs (`Memberships`, `Enrollments`, `Sessions`) are never silently dropped.
  - `classes.days_of_week` uses ISO 8601 (`1 = Monday … 7 = Sunday`, distinct from `.NET System.DayOfWeek`).
  - **Custom `AppDbContext.cs` rules (preserve if re-scaffolding with `--force`):** all hand-written `AppDbContext` code is kept in the single `SCMS.Data/AppDbContext.cs` file (no `.Custom.cs` partial file). If anyone re-runs `dotnet ef dbcontext scaffold --force`, restore these 6 items (guarded by `SCMS.Tests/AppDbContextModelTests.cs`):
    1. `AppDbContext : DbContext, IUnitOfWork` (with `using SCMS.Data.Common;`).
    2. `User` → `Membership` (`member_id`), `User` → `Order` (`member_id`), and `Invoice` → `Original` (`original_id`) must be **1:N** (`WithMany` + `ICollection<...>`), because EF scaffolder misreads their partial unique indexes as 1:1 (`WithOne`).
    3. `xmin` optimistic concurrency (`Property<uint>("xmin").IsRowVersion()`) on `Class`, `Order`, `Payment`, `SystemSetting`, `Enrollment`, `Membership`, `SupportTicket`, `Room`.
    4. Leaf-only Global Query Filters (`DeletedAt == null`) on `HolidayClosure`, `ProgressNote`, `BodyMeasurement`.
    5. `SaveChangesAsync` override that auto-updates `UpdatedAt = DateTime.UtcNow` on `EntityState.Modified` entities.
    6. Keep the 41 entity files organized in the 7 module folders under `SCMS.Domain/Entities/<Module>/` (`Identity`, `Catalog`, `Scheduling`, `Membership`, `Billing`, `Training`, `SupportSystem`) with shared `namespace SCMS.Domain.Entities;`.
- Integrity is enforced in the database: `xmin` as RowVersion on `classes`, `orders`, `payments`, and `system_settings`; `btree_gist` exclusion constraints on `sessions` (`WHERE status IN ('SCHEDULED', 'COMPLETED')`) and `holiday_closures`; case-insensitive unique indexes `LOWER(TRIM(name))`; partial unique indexes on `enrollments`, `orders`, and `invoices`; unique `payments.provider_txn_id` for idempotent webhooks; append-only `audit_logs` and `invoices` via triggers.
- Build order: foundation (identity, permissions, audit) → Flow 1 → 2 → 3 → 4 → 5.

## Configuration

Loaded in this order, later files win:

1. `appsettings.json`: shared defaults, committed, no secrets.
2. `appsettings.Development.json`: shared dev values (the Docker Compose database), committed, no real secrets.
3. `appsettings.Local.json`: **your machine only, git-ignored**. Copy `appsettings.Local.example.json` and put personal connection strings, API keys and tokens here.

Never put real keys (payOS, email SMTP/API, LLM) in a committed file.
