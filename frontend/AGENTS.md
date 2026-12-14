# AGENTS.md (frontend)

Rules for `frontend/`. The root `AGENTS.md` (Git rules, hooks) also applies.

## Stack

React 19 + TypeScript, Vite, Tailwind CSS v4 (`@tailwindcss/vite`, `@import "tailwindcss"` in `src/index.css`), oxlint. Do not add another CSS framework or switch the build tool without the team agreeing.

## Commands

```bash
cd frontend
npm install          # first time and after package.json changes
npm run dev          # http://localhost:5173
npm run lint         # oxlint
npm run build        # tsc -b + vite build
```

E2E is a separate npm project at the repository root (`e2e/`, its own `package.json` and `npm ci`); run it from there:

```bash
cd e2e && npm ci                 # first time / after the lockfile changes
npx playwright install chromium  # first time on a new machine
npm test                         # headless Chromium E2E tests (e2e/specs/)
npm run test:ui                  # interactive Playwright UI runner
npm run test:integration         # isolated integration suite (own disposable PostgreSQL + backend)
npm run test:all                 # shared suite + isolated suite on one owned stack
```

The pre-push hook runs `oxlint` and `tsc -b` when files under `frontend/` change, and E2E lint + typecheck (`e2e/`) when files under `e2e/` change; a type error blocks the push.

## Shared UI Standard & Coding Rules (mandatory)

All contributors and coding agents working in `frontend/` **MUST** follow **`docs/design/FRONTEND-UI-STANDARD.md`** as the single source of truth for design tokens, shared UI components, utilities, Vietnamese typography/microcopy, and page templates:

1. **One dark-mode visual system:** Use CSS tokens from `src/styles/tokens.css` (`#080808` canvas, `#121212` surface, `#14161b` card/table, `#1d2128` table head, `#262626` `--color-border-default` & divider) with `:root { color-scheme: dark; }`. Active orange (`bg-brand-orange`) controls **MUST** use dark text (`text-text-inverse` `#080808`, never `text-white`).
2. **Reuse shared primitives (`@/components/ui`):** Once built in `SCMS-75`, import `BrandLogo`, `PageHeader`, `SurfaceCard`, `DataTable`, `StatusBadge`, `Tabs`/`FilterPills`, `Modal`/`ConfirmDestructiveModal`, `DateField` (`dd/mm/yyyy`), `TimeField` (24h `HH:mm`), `SelectField`, `TextareaField`, `CurrencyInput`, and `EmptyState` instead of writing page-local tables, modals, or raw `<input type="date">` / `<input type="time">`.
3. **Single source for dates, currency, assets, and enums (`@/utils`):**
   - Dates/times: always use `@/utils/date` locked to `Asia/Ho_Chi_Minh`. Never call `.toISOString().slice(...)` or duplicate date helpers in page files.
   - Currency: always format via `formatVnd` (`@/utils/currency`) with `₫` (never `đ`).
   - Enums: map Backend enum codes (`SCMS.Domain/Enums` / `docs/db/v1.3-2026-12-06/scms.dbml`) exclusively through `@/utils/enumLabels` (never display raw English enums or invent alternate names like `NEEDS_ACTION`, `CLASS_ENROLLMENT`, `ISSUED`, `PENDING_REFUND`, `COMPLETED` for classes).
4. **Strict UI hygiene:** Never expose SRS/Jira/screen codes (`FR-*`, `BR-*`, `NFR-*`, `UC*`, `SCMS-*`, `(G01)`–`(G18)`, `(C01)`–`(C09)`, `(R01)`–`(R11)`, `(M01)`–`(M13)`, `(X01)`), DB table names, `localStorage` keys, or API paths in visible UI text. Never use `<dialog>.showModal()` (Top Layer hides Toasts). Never silently fall back to fake mock data in production builds.

## Mandatory Playwright E2E verification

After completing any frontend feature, UI/style fix, or bugfix, every contributor and coding agent **MUST**:

1. Run Playwright E2E tests (`cd e2e && npm test`) against the local running stack (`http://localhost:5012` + `http://localhost:5173`) and confirm they pass before claiming the task is done, pushing, or opening a PR.
2. Add or update Playwright E2E specs in `e2e/specs/` to cover the screens, user flows, and responsive/UI behaviors changed in the task.
3. Never skip E2E verification or mark frontend work as complete based solely on `npm run lint` and `npm run build`.

### Which E2E command to run

- `npm test` (in `e2e/`) — the shared specs (`e2e/specs/*.spec.ts`: smoke, layout, other contributors' flows) against **your running local stack** (`:5012` + `:5173`). It never prepares fixtures or changes data on its own: the specs that write data (classified in `e2e/helpers/write-specs.ts`) are not loaded, and are run by `npm run test:all` on the disposable database. With no backend on `:5012`, specs that need one are reported as *skipped*, which is not a pass.
- `npm run test:integration` (in `e2e/`) — the isolated suite in `e2e/specs/integration/` (introduced under SCMS-78; Coach portal `C03`–`C09`, training plans, AI recommendations, `R09`). It needs Docker and `dotnet`, starts its **own** disposable PostgreSQL 17 container, backend (`:5012`) and Vite (`:5173`), and never touches your development database. Ports 5012/5173 must be free (stop your own stack first; the runner never stops processes it did not start). Any skipped test makes it fail.
- `npm run test:all` — both suites on that one owned stack (same prerequisites as `test:integration`).
- **Required for Coach/Training changes:** any change to the Coach portal (`frontend/src/pages/coach/`), `frontend/src/features/training/`, `frontend/src/features/ai/`, or the shared session workspace used by `R09` must pass `npm run test:integration` (or `test:all`) in addition to the shared suite. Other frontend changes only need `npm test` (in `e2e/`).
- `npm run test:deps` (in `e2e/`) checks `node_modules` of **both** npm projects (`e2e/` and `frontend/`) against their `package-lock.json` (the runner does it first; fix a mismatch with `npm ci` in the project it names). `npm run test:infra` runs the regression checks of the runner and of the write guard (`npm run test:infra:db` additionally applies the fixtures to a throw-away PostgreSQL container and needs Docker). The suite starts only between 03:05 and (23:59 minus a 60-minute budget) Vietnam time; see "Time window" in `e2e/README.md`.
- Details, safety model and unsupported modes: `e2e/README.md`.

## Environment variables

- Copy `.env.example` to `.env.local` (git-ignored) and adjust.
- Only variables prefixed `VITE_` reach the browser, and everything in the browser is public. Never put secrets in any `.env` file here.
- `VITE_API_BASE_URL`: backend URL, `http://localhost:5012` by default.

## API contract & docs

- The backend exposes OpenAPI at `/openapi/v1.json` in Development. Use it as the source of truth for request and response shapes instead of guessing.
- Screen inventory: `docs/requirements/screens.md` (55 screens).
- Detailed UI flows and field rules: `docs/requirements/src-vi/uc/UCnn.yaml`.
- Stack primer: `docs/TECH-STACK.md`.
