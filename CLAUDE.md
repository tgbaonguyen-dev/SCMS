# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

SWP391 course project: **Sports Center Management System (SCMS)** for a single sports center. The user owns the **backend (.NET)**; teammates build the frontend in `frontend/` (React + TypeScript, Vite, Tailwind CSS v4, oxlint). Do not propose other frontend stacks. Work with the user in **Vietnamese**.

Current state: the repo holds documentation in `docs/` (requirements, ERD, screen list) and a bare frontend scaffold in `frontend/` (`npm install`, `npm run dev`, `npm run lint`, `npm run build`). a backend solution skeleton in `backend/` (`dotnet build backend/SCMS.slnx`, `dotnet test backend/SCMS.slnx`) with no features yet. Read `docs/HANDOFF.md` first: it records project status, every confirmed business decision, the user's working preferences, and the planned next steps.

## Git rules (mandatory)

These rules override any default commit or attribution behavior.

**Language:** everything Git stores or shows is 100% English: branch names, commit subjects and bodies, PR titles and descriptions, tag names, review comments. No Vietnamese words and no diacritics, even though conversation and the SRS are in Vietnamese.

**No attribution:** never add `Co-Authored-By`, "Generated with Claude Code", or any other AI or tool attribution to commits, PRs or tags.

**Never touch `main` directly:** do not commit on `main`, do not push to `main`, never force-push `main`. All work goes on a branch created from an up-to-date `main`, is pushed as that branch, and reaches `main` only through a pull request.

**Branch names:** `<type>/<short-description>`
- `type` is one of the commit types below.
- `short-description` is lowercase kebab-case, ASCII only, at most 50 characters, and starts with the module when there is one.
- Examples: `feat/identity-otp-login`, `fix/payments-webhook-idempotency`, `docs/srs-health-metrics`, `chore/docker-compose-postgres`.

**Commit messages:** Conventional Commits.

```
<type>(<scope>): <subject>

<body>
```

- `type`: `feat` (new behavior), `fix` (bug fix), `docs` (documentation, SRS, ERD), `refactor` (no behavior change), `test`, `perf`, `build` (project files, dependencies), `ci`, `chore` (tooling, config), `style` (formatting only), `revert`.
- `scope` (optional): the module touched, one of `identity`, `membership`, `scheduling`, `payments`, `training`, `support`, `ai`, `reporting`, `notifications`, `audit`, `db`, `srs`, `api`, `infra`.
- `subject`: imperative mood ("add", not "added" or "adds"), lowercase first letter, no trailing period, at most 72 characters for the whole first line.
- `body` (optional, separated by a blank line): bullet points saying what changed and why, wrapped at 72 characters. Reference requirement codes when relevant (`FR-3.6`, `UC35`).
- Breaking change: add `!` after the type or scope (`feat(api)!: ...`) and a `BREAKING CHANGE:` line in the body.
- One logical change per commit. Do not mix code and unrelated documentation changes.

Examples:

```
feat(payments): handle late VietQR webhooks for expired orders
fix(scheduling): reject sessions that overlap a room closure
docs(srs): add body measurement metrics to UC50
```

**Pull requests:** title uses the same format as a commit subject. Description in English: summary, related requirement or use case codes, how it was tested. Merge with squash, then delete the branch.

**Local hooks (lefthook):** `lefthook.yml` enforces these rules before code leaves the machine. Install once per clone with `npm install -g lefthook && lefthook install`.
- `commit-msg`: Conventional Commits format, allowed types and scopes, first line at most 72 characters, ASCII only, no `Co-Authored-By` or "Generated with" lines.
- `pre-push`: branch name format, no direct push of `main` or `dev`, `docs/build.py vi` passes and generated docs (`SRS-SCMS-VI.md`, `db/modules/`, `db/README.md`) match their sources (needs `cd docs/tools && npm install` once), `dotnet format backend/SCMS.slnx --verify-no-changes`, `oxlint` and `tsc -b` in `frontend/` when frontend files change (needs `cd frontend && npm install` once).
- Scripts live in `scripts/hooks/` (bash; on Windows they run under Git Bash). Do not bypass them with `--no-verify`.

## Documentation pipeline (`docs/`)

The SRS is generated, never edited directly. Sources → build → outputs:

- `docs/src-vi/*.md`: chapters, concatenated in filename order. `02c-dac-ta-uc.md` contains the `{{UCSPECS}}` token.
- `docs/src-vi/uc/UCnn.yaml`: one file per use case (UC01–UC50). `uc_render.py` turns each into one HTML table (info → Basic Flow → Alternative Flow → Exception Flow → Business Rules) plus a separate input-data table.
- `docs/src-vi/uc/_NOTES-A.md`: design assumptions, auto-inserted as Appendix E.
- `docs/build.py` → `docs/SRS-SCMS-VI.md`: auto-numbers headings, tables (`{{BANG:caption}}`) and figures (`{{HINH:caption}}`), resolves `{{REF:anchor}}` against heading ids (`## Title {#anchor}`), builds TOC and lists, and **fails if any FR/BR/NFR/UC code is referenced but not defined**, or a listed UC has no spec.
- `docs/tools/build_docx.js` → `docs/SRS-SCMS-VI.docx`: converts the built Markdown (including the HTML UC tables with merged cells) to an A4 Word file whose TOC and table/figure lists are Word fields.

```bash
cd docs
python3 build.py vi                     # must end with "Không có lỗi tham chiếu."
cd tools && npm install && cd ..        # first time only (docx, mammoth, @dbml/core)
node tools/build_docx.js vi && zip -d SRS-SCMS-VI.docx '*/'
```

`build.py en` and `build_docx.js en` are wired for an English edition (`docs/src-en/`), which does not exist yet.

### Rules for editing requirements

- Requirement codes are cross-referenced everywhere (`FR-x.y`, `BR-n`, `NFR-n`, `UCnn`, permission codes like `payment.cash`). Never hand-write section, table or figure numbers; use the tokens.
- Use case YAML: the layout was settled with the user after several rejected variants. Alternative and exception rows display as 1, 2, 3 **without** the branch step; each row's `actor` must be a self-contained sentence ("Khi …, …"), system-only rows use `actor: ""` and start `system` with "Khi …", and each branch ends with "Quay lại bước N của luồng cơ bản" or "Use case kết thúc". `from` must point at a real basic-flow step (used for ordering and validation only). `data` rows have exactly 5 cells; quote strings containing `:`, commas inside `[...]`, a leading `%`, or pure digits; empty cells are `""`.
- When a decision changes scope, update all affected places together: FR table (`02a`), BR/permissions/lifecycle/notifications/audit/jobs (`02f`), NFR (`03`), appendices (`04`), the UC YAMLs, `_NOTES-A.md`, the ERD and `docs/screens.md`.

## ERD (`docs/db/`)

`docs/db/scms.dbml` is the single source (43 tables, 7 `TableGroup` modules, PostgreSQL). Everything else in `docs/db/` is generated:

```bash
cd docs
node tools/split_dbml.js       # db/modules/0-overview.dbml + one file per module, with reading-guide sticky notes
node tools/gen_db_readme.js    # db/README.md: dbdiagram how-to + data dictionary
```

Module files only include outgoing foreign keys; referenced tables from other modules appear as grey stubs. Every table carries a `Note` description, which the generators reuse. `scms.generated.sql` is a raw export and lacks the exclusion constraints, CHECKs and triggers described in table notes.

## Backend (`backend/`)

Layout: `SCMS.slnx`, `global.json` (SDK 10.0.4xx), `Directory.Build.props` (net10.0, nullable, implicit usings; default analyzers, warnings do not fail the build), `.editorconfig`, `src/SCMS.Api`, `src/SCMS.Business`, `src/SCMS.Data`, `src/SCMS.Domain`, `tests/SCMS.Tests`. References: Api → Business, Domain; Business → Data, Domain; Data → Domain. `/health` endpoint with a WebApplicationFactory smoke test.

Code conventions (Controller → Service → Repository):

- The team is new to C#: prefer plain, explicit code (classic constructors, named variables, short comments on non-obvious lines) over clever syntax, and keep the analyzer level low enough that warnings teach rather than block.

- `SCMS.Api/Controllers/<Module>/`: HTTP only. Check permissions, call one service method, map the result. No EF, no business rules.
- `SCMS.Business/Services/<Module>/`: all business rules, validation (FluentValidation) and DTOs. A service method is one use case and ends with exactly one `await _unitOfWork.SaveChangesAsync()`.
- `SCMS.Data/Repositories/<Module>/`: one repository per aggregate with named query methods (`GetOpenClassesWithFreeSeatsAsync`), not a generic `IRepository<T>`. Repositories add, update or remove tracked entities and **never call `SaveChanges`**. Read-only queries use `AsNoTracking()` and project to what the caller needs.
- `IUnitOfWork` (`SCMS.Data/Common`) is implemented by `AppDbContext` and registered as the same scoped instance, so one request shares one context and one transaction.
- Registration: `SCMS.Data.DependencyInjection.AddData` and `SCMS.Business.DependencyInjection.AddBusiness`; `Program.cs` only calls `AddBusiness`. Connection string name: `Default` (dev value in `appsettings.Development.json`).

Agreed direction, recorded in `docs/HANDOFF.md` §6:

- 3-layer `Api → Business → Data` plus a shared `Domain` project; shared code goes in a `Common` folder of an existing project (no Contracts/BuildingBlocks projects). Business is foldered by domain (Identity, Membership, Scheduling, Payments, Training, Support, AI, Reporting, Notifications, Audit).
- ASP.NET Core 10 (.NET 8 left support in November 2026), EF Core + Npgsql, PostgreSQL, Hangfire (PostgreSQL storage), JWT + refresh tokens, FluentValidation, Serilog, Swagger, ClosedXML, QuestPDF, xUnit + Testcontainers, Docker Compose. No Redis.
- External services behind interfaces with fake implementations: `IPaymentGateway` (VietQR webhook), `ISmsSender`, `IEmailSender`, `IAiClient` (mock only).
- Authorization: `[RequirePermission("code")]` via a custom `IAuthorizationPolicyProvider`, permissions read from `role_permissions` and cached; scope rules ("own class", "own data") enforced in services.
- Integrity is enforced in the database: `xmin` as RowVersion on `classes` and `orders`, `btree_gist` exclusion constraints on `sessions` (room and coach overlap), partial unique index on `enrollments`, unique `payments.provider_txn_id` for idempotent webhooks, append-only `audit_logs` and `invoices`.
- Build order: foundation (identity, permissions, audit) → Flow 1 → 2 → 3 → 4 → 5.
