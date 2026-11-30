# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

SWP391 course project: **Sports Center Management System (SCMS)** for a single sports center. The user owns the **backend (.NET)**; the frontend is built by someone else, so do not propose frontend stacks. Work with the user in **Vietnamese**.

Current state: the repo holds only documentation in `docs/` (requirements, ERD, screen list). No application code exists yet. Read `docs/HANDOFF.md` first: it records project status, every confirmed business decision, the user's working preferences, and the planned next steps.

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

## Planned backend (not yet created)

Agreed direction, recorded in `docs/HANDOFF.md` §6:

- 3-layer `Api → Business → Data` plus a shared `Domain` project; shared code goes in a `Common` folder of an existing project (no Contracts/BuildingBlocks projects). Business is foldered by domain (Identity, Membership, Scheduling, Payments, Training, Support, AI, Reporting, Notifications, Audit).
- ASP.NET Core 8, EF Core + Npgsql, PostgreSQL, Hangfire (PostgreSQL storage), JWT + refresh tokens, FluentValidation, Serilog, Swagger, ClosedXML, QuestPDF, xUnit + Testcontainers, Docker Compose. No Redis.
- External services behind interfaces with fake implementations: `IPaymentGateway` (VietQR webhook), `ISmsSender`, `IEmailSender`, `IAiClient` (mock only).
- Authorization: `[RequirePermission("code")]` via a custom `IAuthorizationPolicyProvider`, permissions read from `role_permissions` and cached; scope rules ("own class", "own data") enforced in services.
- Integrity is enforced in the database: `xmin` as RowVersion on `classes` and `orders`, `btree_gist` exclusion constraints on `sessions` (room and coach overlap), partial unique index on `enrollments`, unique `payments.provider_txn_id` for idempotent webhooks, append-only `audit_logs` and `invoices`.
- Build order: foundation (identity, permissions, audit) → Flow 1 → 2 → 3 → 4 → 5.
