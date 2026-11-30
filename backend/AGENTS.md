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

- The team is new to C#: prefer plain, explicit code (classic constructors, named variables, short comments on non-obvious lines) over clever syntax, and keep the analyzer level low enough that warnings teach rather than block.
- `SCMS.Api/Controllers/<Module>/`: HTTP only. Check permissions, call one service method, map the result. No EF, no business rules.
- `SCMS.Business/Services/<Module>/`: all business rules, validation (FluentValidation) and DTOs. A service method is one use case and ends with exactly one `await _unitOfWork.SaveChangesAsync()`.
- `SCMS.Data/Repositories/<Module>/`: one repository per aggregate with named query methods (`GetOpenClassesWithFreeSeatsAsync`), not a generic `IRepository<T>`. Repositories add, update or remove tracked entities and **never call `SaveChanges`**. Read-only queries use `AsNoTracking()` and project to what the caller needs.
- `IUnitOfWork` (`SCMS.Data/Common`) is implemented by `AppDbContext` and registered as the same scoped instance, so one request shares one context and one transaction.
- Registration: `SCMS.Data.DependencyInjection.AddData` and `SCMS.Business.DependencyInjection.AddBusiness`; `Program.cs` only calls `AddBusiness`. Connection string name: `Default`.

## Agreed direction

Recorded in `docs/HANDOFF.md` §6:

- 3-layer `Api → Business → Data` plus a shared `Domain` project; shared code goes in a `Common` folder of an existing project (no Contracts/BuildingBlocks projects). Business is foldered by domain (Identity, Membership, Scheduling, Payments, Training, Support, AI, Reporting, Notifications, Audit).
- ASP.NET Core 10 (.NET 8 left support in November 2026), EF Core + Npgsql, PostgreSQL, Hangfire (PostgreSQL storage), JWT + refresh tokens, FluentValidation, Serilog, Swagger, ClosedXML, QuestPDF, xUnit + Testcontainers, Docker Compose. No Redis.
- External services behind interfaces with fake implementations: `IPaymentGateway` (VietQR webhook), `ISmsSender`, `IEmailSender`, `IAiClient` (mock only).
- Authorization: `[RequirePermission("code")]` via a custom `IAuthorizationPolicyProvider`, permissions read from `role_permissions` and cached; scope rules ("own class", "own data") enforced in services.
- Integrity is enforced in the database: `xmin` as RowVersion on `classes` and `orders`, `btree_gist` exclusion constraints on `sessions` (room and coach overlap), partial unique index on `enrollments`, unique `payments.provider_txn_id` for idempotent webhooks, append-only `audit_logs` and `invoices`.
- Build order: foundation (identity, permissions, audit) → Flow 1 → 2 → 3 → 4 → 5.

## Configuration

Loaded in this order, later files win:

1. `appsettings.json`: shared defaults, committed, no secrets.
2. `appsettings.Development.json`: shared dev values (the Docker Compose database), committed, no real secrets.
3. `appsettings.Local.json`: **your machine only, git-ignored**. Copy `appsettings.Local.example.json` and put personal connection strings, API keys and tokens here.

Never put real keys (payOS, SMS, email, LLM) in a committed file.
