# Kinetra – Sports Center Management System (SCMS)

SWP391 course project for managing a single sports center: member accounts and role-based permissions, membership plans, courses/classes/rooms scheduling, VietQR & cash payments, attendance/training plans/body metrics, support tickets, and mocked AI workout recommendations.

## Documentation

| Document | Path |
|---|---|
| Project handoff & current status | [docs/HANDOFF.md](docs/HANDOFF.md) |
| Architecture & DB design decisions | [docs/design/DESIGN.md](docs/design/DESIGN.md) |
| REST API contract (154 endpoints) | [docs/design/API-SPEC.md](docs/design/API-SPEC.md) |
| Tech stack guide | [docs/TECH-STACK.md](docs/TECH-STACK.md) |
| SRS (Word / Markdown) | [SRS-SCMS-VI.docx](docs/requirements/SRS-SCMS-VI.docx) · [SRS-SCMS-VI.md](docs/requirements/SRS-SCMS-VI.md) |
| Screen inventory (55 screens) | [docs/requirements/screens.md](docs/requirements/screens.md) |
| Database ERD, migrations & data dictionary | [v1.2-2026-12-02/README.md](docs/db/v1.2-2026-12-02/README.md) · [CHANGELOG.md](docs/db/CHANGELOG.md) · [migrations/README.md](docs/db/migrations/README.md) |
| Coding agent & team guidelines | [AGENTS.md](AGENTS.md) · [backend/AGENTS.md](backend/AGENTS.md) · [frontend/AGENTS.md](frontend/AGENTS.md) |

## Repository layout

```text
backend/      ASP.NET Core 10 Web API (SCMS.Api → SCMS.Business → SCMS.Data, SCMS.Domain, SCMS.Tests)
frontend/     React 19 + TypeScript, Vite, Tailwind CSS v4, oxlint
docs/         requirements/ (SRS, UCs, screens), db/ (versioned ERD), design/, tools/, decisions/ (git-ignored)
scripts/      Git hook scripts (lefthook)
```

## Tech stack

- **Backend:** ASP.NET Core 10, EF Core + Npgsql (DB-First), PostgreSQL 17, Hangfire, JWT + refresh tokens, FluentValidation, Serilog, OpenAPI, ClosedXML, QuestPDF, xUnit + Testcontainers, Docker Compose.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, oxlint.

## Quick start

### Prerequisites

- Git (Windows: Git for Windows for bash hooks), Docker Desktop
- .NET SDK `10.0.4xx` (see `backend/global.json`), Node.js `22+`, Python `3.10+`

### Setup & run

```bash
# 1. Clone and install Git hooks (never bypass with --no-verify)
git clone https://github.com/tgbaonguyen-dev/SCMS.git && cd SCMS
npm install -g lefthook && lefthook install

# 2. Install dependencies
cd docs/tools && npm install && cd ../..
cd frontend && npm install && cd ..
dotnet restore backend/SCMS.slnx

# 3. Create local config files (git-ignored)
cp backend/src/SCMS.Api/appsettings.Local.example.json backend/src/SCMS.Api/appsettings.Local.json
cp frontend/.env.example frontend/.env.local

# 4. Start services
docker compose up -d                          # PostgreSQL 17 on localhost:5432
dotnet run --project backend/src/SCMS.Api     # API on http://localhost:5012 (/health, /health/ready, /openapi/v1.json)
cd frontend && npm run dev                    # UI on http://localhost:5173
```

### Rebuild generated docs

```bash
cd docs
python3 tools/build.py vi                                                 # build SRS + check references
node tools/build_docx.js vi && zip -d requirements/SRS-SCMS-VI.docx '*/'  # export Word
node tools/split_dbml.js && node tools/gen_db_readme.js                   # rebuild latest DB version modules & README
```

## Git workflow

1. Branch from up-to-date `dev`: `git checkout -b <type>/<module>-<short-description>` (e.g. `feat/identity-otp-login`).
2. Use English-only Conventional Commits (`feat(identity): add otp login`) with no AI attribution.
3. Open a PR into `dev` (**Squash and merge**). Never push directly to `main` or `dev`.
4. Releases merge `dev` → `main` via **Create a merge commit**, then fast-forward `dev` to `main`.

See [AGENTS.md](AGENTS.md) for the complete rules and reading order.
