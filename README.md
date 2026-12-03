# Kinetra – Sports Center Management System (SCMS)

SWP391 course project for managing a single sports center: member accounts and role-based permissions, membership plans, courses/classes/rooms scheduling, VietQR & cash payments, attendance/training plans/body metrics, support tickets, and mocked AI workout recommendations.

## Documentation

| Document | Path |
|---|---|
| Project handoff & current status | [docs/HANDOFF.md](docs/HANDOFF.md) |
| Architecture & DB design decisions | [docs/design/DESIGN.md](docs/design/DESIGN.md) |
| REST API contract (156 endpoints) | [docs/design/API-SPEC.md](docs/design/API-SPEC.md) |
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
python -m pip install PyYAML                 # use python3 if that is your interpreter
cd docs/tools && npm install && cd ../..
cd frontend && npm install && cd ..
dotnet restore backend/SCMS.slnx

# 3. Create local config files (git-ignored)
cp backend/src/SCMS.Api/appsettings.Local.example.json backend/src/SCMS.Api/appsettings.Local.json
cp frontend/.env.example frontend/.env.local

# 4. Start services
docker compose up -d                          # PostgreSQL 17 on localhost:5432
(cd backend && dotnet run --project src/SCMS.Api/SCMS.Api.csproj) # API on http://localhost:5012
cd frontend && npm run dev                    # UI on http://localhost:5173
```

### Run the authentication API

1. Initialize a new PostgreSQL database with [schema.sql](docs/db/v1.2-2026-12-02/schema.sql). For the Docker Compose database, run `docker compose exec -T postgres psql -U scms -d scms -v ON_ERROR_STOP=1` and pipe the schema SQL to stdin.
2. Set `ConnectionStrings:Default` in `backend/src/SCMS.Api/appsettings.Local.json` and start the API in Development. See section 2 of the [API contract](docs/design/API-SPEC.md) for the registration, OTP and session requests.
3. Development uses `Email:Mode=Pickup` by default. Open the generated `.eml` files under `backend/src/SCMS.Api/obj/auth-mail/` to read the OTP. For MailKit delivery, set `Email:Mode=Smtp` and configure the STARTTLS host, port, sender and credentials in the local settings. For Gmail, use `smtp.gmail.com:587`, the same Gmail address for `From` and `Username`, and a Google App Password. Password recovery email is queued in PostgreSQL through Hangfire in SMTP mode.
4. Open [Swagger UI](http://localhost:5012/swagger) and expand `POST /api/auth/login`. Select **Try it out**, enter the credentials and execute the request. Copy the returned `accessToken` into **Authorize**, then try `GET /api/auth/me` or another protected endpoint. Swagger UI adds the `Bearer` prefix automatically.

`Jwt:SigningKey` accepts a base64-encoded secret of at least 32 bytes. Development generates a process-local key when this setting is empty. For a deployment, configure a stable key using `Jwt__SigningKey` and keep the ASP.NET Core Data Protection key ring accessible to the application across restarts.

To run the authentication integration tests, set `SCMS_TEST_POSTGRES` to a dedicated PostgreSQL 17 test database that allows schema and extension creation, then run `dotnet test backend/SCMS.slnx`. The test fixture creates and removes its own schema.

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
