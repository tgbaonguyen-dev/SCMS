# AGENTS.md

Shared instructions for every coding agent (Claude Code, Codex, Antigravity, Cursor...) and for people. `CLAUDE.md` files only import the matching `AGENTS.md`, so edit `AGENTS.md`, never the `CLAUDE.md` stubs.

## Start here: Reading order & routing map

Before writing code or changing docs, follow this exact order so nothing is missed:

1. **This file (`AGENTS.md`)** — Git rules, docs pipeline, and mandatory local decision logging.
2. **Area rules** — read `backend/AGENTS.md` if touching `backend/`, or `frontend/AGENTS.md` if touching `frontend/`.
3. **Project status & team conventions** — `docs/HANDOFF.md` (current progress, team ownership, confirmed business scope, and shared conventions).
4. **Architecture & DB conventions** — `docs/design/DESIGN.md` (3-layer layout, ID types, `text` vs `varchar`, C# enums, soft delete `deleted_at`, ISO 8601 `days_of_week`, DB constraints).
5. **Local session history** — check `docs/decisions/` (git-ignored) if present on this machine to see what was already discussed locally.
6. **Task-specific sources (read on demand, do not load all 600 KB of `SRS-SCMS-VI.md`):**

| If you are working on… | Read these files |
|---|---|
| **Backend API / EF Core / DB** | `backend/AGENTS.md`, `docs/design/DESIGN.md`, `docs/db/CHANGELOG.md`, **latest** `docs/db/v*/scms.dbml` (currently `v1.5-2026-12-09`, never older backups), and the specific `docs/requirements/src-vi/uc/UCnn.yaml` |
| **Frontend UI / Screens** | `frontend/AGENTS.md`, `docs/requirements/screens.md`, `docs/TECH-STACK.md`, OpenAPI at `/openapi/v1.json`, and the specific `docs/requirements/src-vi/uc/UCnn.yaml` |
| **Business rules / Permissions / Jobs** | `docs/requirements/src-vi/02f-quy-tac.md` and `docs/requirements/src-vi/04-phu-luc.md` |
| **Requirements / SRS** | `docs/requirements/src-vi/` and build scripts in `docs/tools/` |

## Project

SWP391 course project: **Sports Center Management System (SCMS / Kinetra)** for a single sports center. Backend (.NET 10) lives in `backend/` and frontend (React 19 + TypeScript, Vite, Tailwind CSS v4, oxlint) lives in `frontend/`. See `docs/HANDOFF.md` for team member ownership. Do not propose other stacks without team agreement. Work with contributors in **Vietnamese**.

### Escalating gaps & major changes (mandatory)

Whenever a task involves an **important business/architectural change**, or you discover a **gap, contradiction, or edge case not covered by the SRS or project docs**, **STOP and report it to the user / project leader** with clear options and rationale before implementing. Never silently invent business rules or push unconfirmed cross-module changes.

## Git rules (mandatory)

These rules override any default commit or attribution behavior.

**Language:** everything Git stores or shows is 100% English: branch names, commit subjects and bodies, PR titles and descriptions, tag names, review comments. No Vietnamese words and no diacritics, even though conversation and the SRS are in Vietnamese.

**No attribution:** never add `Co-Authored-By`, "Generated with Claude Code", or any other AI or tool attribution to commits, PRs or tags.

**Never touch `main` or `dev` directly:** do not commit or push on them, never force-push them (a GitHub ruleset also blocks this). All work goes on a branch created from an up-to-date `dev`, is pushed as that branch, and reaches `dev` through a pull request. `dev` reaches `main` through a pull request when a version is ready.

**Never merge PRs without explicit user approval:** coding agents may create branches, commit, push, and open pull requests, but MUST NOT merge any pull request into `dev` or `main` (e.g., via `gh pr merge` or GitHub API) unless the user explicitly approves merging that specific PR in the current request. Always stop after opening the PR, share the PR URL and verification results, and wait for the user to approve or merge it themselves.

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

**Pull requests:** title uses the same format as a commit subject. Description in English: summary, related requirement or use case codes, how it was tested. Feature branches merge into `dev` with **Create a merge commit** (preserving individual contributor commits), then the branch is deleted. `dev` merges into `main` with **Create a merge commit** only (the `main` ruleset allows nothing else): squashing `dev` into `main` gives `main` a commit `dev` lacks, and every later `dev` → `main` PR conflicts. Never open a feature PR straight into `main`. After the release PR is merged, the repository admin fast-forwards `dev` to `main` so both point at the same commit: `git fetch && git push origin origin/main:dev`. Only admins can push to `dev` without a PR (ruleset `protect-dev`); force-pushes and deletion stay blocked for everyone (`protect-dev-history`).

**Local hooks (lefthook):** `lefthook.yml` enforces these rules before code leaves the machine. Install once per clone with `npm install -g lefthook && lefthook install`.
- `commit-msg`: Conventional Commits format, allowed types and scopes, first line at most 72 characters, ASCII only, no `Co-Authored-By` or "Generated with" lines.
- `pre-push`: branch name format, no direct push of `main` or `dev`, `docs/tools/build.py vi` passes and generated docs (`requirements/SRS-SCMS-VI.md`, latest `db/v*/modules/`, `db/v*/README.md`) match their sources (needs `cd docs/tools && npm install` once), `dotnet format backend/SCMS.slnx --verify-no-changes`, `oxlint` and `tsc -b` in `frontend/` when frontend files change (needs `cd frontend && npm install` once).
- lefthook 2 skips pre-push jobs when it sees no changed files, so `git push origin HEAD:main` is stopped only by the GitHub ruleset.
- Scripts live in `scripts/hooks/` (bash; on Windows they run under Git Bash). Do not bypass them with `--no-verify`.

### Before pushing / opening a PR (mandatory)

Every contributor and coding agent MUST verify and update all affected documentation before pushing a branch or opening a PR:

1. **`docs/HANDOFF.md`** — update the status table and next steps whenever a milestone, module, or workflow step is completed or changes.
2. **`docs/design/DESIGN.md`** — update whenever architecture, tech stack, API conventions, or DB conventions change.
3. **`docs/db/`** — if the database schema changes, never edit archived version folders: create a new `docs/db/v<major>.<minor>-YYYY-MM-DD/` folder, document what changed and why in `docs/db/CHANGELOG.md`, and run `node tools/split_dbml.js && node tools/gen_db_readme.js`.
4. **`docs/requirements/`** — if SRS chapters, UC YAMLs, or `_NOTES-A.md` change, run `python3 tools/build.py vi` (must report `"Không có lỗi tham chiếu."`) and commit the rebuilt `docs/requirements/SRS-SCMS-VI.md`.
5. **`docs/decisions/<agent>/`** *(git-ignored, never push)* — coding agents must record a summary of substantive discussions and confirmed decisions from the session.
6. **Code & formatting checks:**
   - Backend changes: `dotnet build backend/SCMS.slnx`, `dotnet test backend/SCMS.slnx`, and `dotnet format backend/SCMS.slnx --verify-no-changes`.
   - Frontend changes: `cd frontend && npm run lint && npm run build`, **and** run Playwright E2E tests (`cd e2e && npm test`; E2E is its own npm project: run `cd e2e && npm ci` once) covering the changed screens/flows against the local app (`:5012` + `:5173`) before claiming work done, pushing, or opening a PR.
7. **Secrets & clean tree:** confirm no `.env.local`, `appsettings.Local.json`, tokens, or `docs/decisions/` files are staged.

## Documentation layout & pipeline (`docs/`)

`docs/` is organized by purpose:
- `docs/HANDOFF.md`, `docs/TECH-STACK.md`: project handoff & team tech stack guide.
- `docs/requirements/`: SRS sources (`src-vi/`), generated SRS (`SRS-SCMS-VI.md`, `SRS-SCMS-VI.docx`), and `screens.md`.
- `docs/db/`: `CHANGELOG.md` + versioned database folders `v<major>.<minor>-YYYY-MM-DD/` (each containing `scms.dbml`, `modules/`, `README.md`). Never edit old archived versions; create a new version folder when making schema revisions and record the rationale in `CHANGELOG.md`.
- `docs/design/`: `DESIGN.md` (architecture & technical decisions) and `diagrams/` (C4, ERD exports, etc.).
- `docs/tools/`: all build/generator scripts (`build.py`, `uc_render.py`, `build_docx.js`, `split_dbml.js`, `gen_db_readme.js`, `package.json`).
- `docs/decisions/<agent>/` (**git-ignored, never pushed**): local agent discussion and decision logs.

### Agent decision logs (`docs/decisions/` — mandatory)

Every coding agent working in this repository MUST save a summary of substantive discussions, technical reviews, and confirmed decisions under `docs/decisions/<agent>/` (for example `docs/decisions/antigravity/`, `docs/decisions/claude/`, `docs/decisions/codex/`, `docs/decisions/cursor/`) using the filename format `YYYY-MM-DD-<short-topic>.md`.
- Keep `docs/decisions/` git-ignored — never force-add or push it.
- Check existing files in `docs/decisions/` when starting a follow-up session to know what was already discussed and decided locally.

### SRS pipeline (`docs/requirements/` & `docs/tools/`)

The SRS is generated, never edited directly. Sources → build → outputs:

- `docs/requirements/src-vi/*.md`: chapters, concatenated in filename order. `02c-dac-ta-uc.md` contains the `{{UCSPECS}}` token.
- `docs/requirements/src-vi/uc/UCnn.yaml`: one file per use case (UC01–UC50). `docs/tools/uc_render.py` turns each into one HTML table (info → Basic Flow → Alternative Flow → Exception Flow → Business Rules) plus a separate input-data table.
- `docs/requirements/src-vi/uc/_NOTES-A.md`: design assumptions, auto-inserted as Appendix E.
- `docs/tools/build.py` → `docs/requirements/SRS-SCMS-VI.md`: auto-numbers headings, tables (`{{BANG:caption}}`) and figures (`{{HINH:caption}}`), resolves `{{REF:anchor}}` against heading ids (`## Title {#anchor}`), builds TOC and lists, and **fails if any FR/BR/NFR/UC code is referenced but not defined**, or a listed UC has no spec.
- `docs/tools/build_docx.js` → `docs/requirements/SRS-SCMS-VI.docx`: converts the built Markdown (including the HTML UC tables with merged cells) to an A4 Word file whose TOC and table/figure lists are Word fields.

```bash
cd docs
python3 tools/build.py vi                                         # must end with "Không có lỗi tham chiếu."
cd tools && npm install && cd ..                                  # first time only (docx, mammoth, @dbml/core)
node tools/build_docx.js vi && zip -d requirements/SRS-SCMS-VI.docx '*/'
```

`tools/build.py en` and `tools/build_docx.js en` are wired for an English edition (`docs/requirements/src-en/`), which does not exist yet.

### Rules for editing requirements

- Requirement codes are cross-referenced everywhere (`FR-x.y`, `BR-n`, `NFR-n`, `UCnn`, permission codes like `payment.cash`). Never hand-write section, table or figure numbers; use the tokens.
- Use case YAML: the layout is locked for the project. Alternative and exception rows display as 1, 2, 3 **without** the branch step; each row's `actor` must be a self-contained sentence ("Khi …, …"), system-only rows use `actor: ""` and start `system` with "Khi …", and each branch ends with "Quay lại bước N của luồng cơ bản" or "Use case kết thúc". `from` must point at a real basic-flow step (used for ordering and validation only). `data` rows have exactly 5 cells; quote strings containing `:`, commas inside `[...]`, a leading `%`, or pure digits; empty cells are `""`.
- When a decision changes scope, update all affected places together: FR table (`02a`), BR/permissions/lifecycle/notifications/audit/jobs (`02f`), NFR (`03`), appendices (`04`), the UC YAMLs, `_NOTES-A.md`, the latest ERD in `docs/db/` and `docs/requirements/screens.md`.

## ERD (`docs/db/`)

`docs/db/<latest-version>/scms.dbml` is the single source (currently `v1.5-2026-12-09`: 42 tables, 7 `TableGroup` modules, PostgreSQL; previous backups kept in `v1.0-2026-11-30/`, `v1.1-2026-12-02/`, `v1.2-2026-12-02/`, `v1.3-2026-12-06/`, and `v1.4-2026-12-08/`). Everything else inside a version folder is generated:

```bash
cd docs
node tools/split_dbml.js       # defaults to latest v* folder; generates modules/0-overview.dbml + per-module files
node tools/gen_db_readme.js    # defaults to latest v* folder; generates README.md (dbdiagram how-to + data dictionary)
```

Module files only include outgoing foreign keys; referenced tables from other modules appear as grey stubs. Every table carries a `Note` description, which the generators reuse. See `docs/db/CHANGELOG.md` for version history and `docs/design/DESIGN.md` for schema conventions.

## Secrets and ignored files

- Never commit secrets, tokens or personal connection strings. The root `.gitignore` blocks `.env*`, `*.local*`, keys and certificates; `backend/.gitignore` and `frontend/.gitignore` add stack rules.
- Commit templates instead: `backend/src/SCMS.Api/appsettings.Local.example.json`, `frontend/.env.example`.
- Agent personal state and local decision logs are ignored (`.claude/settings.local.json`, `CLAUDE.local.md`, `.codex/`, `.gemini/`, `.antigravity/`, `.mcp.local.json`, `docs/decisions/`). Shared agent instructions (`AGENTS.md`, `CLAUDE.md`, `.claude/skills/`, `.agent/rules/`) are tracked.
