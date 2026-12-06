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
npx playwright install chromium  # first time on a new machine
npm run test:e2e     # headless Chromium E2E tests (e2e/)
npm run test:e2e:ui  # interactive Playwright UI runner
```

The pre-push hook runs `oxlint` and `tsc -b` when files under `frontend/` change; a type error blocks the push.

## Mandatory Playwright E2E verification

After completing any frontend feature, UI/style fix, or bugfix, every contributor and coding agent **MUST**:

1. Run Playwright E2E tests (`cd frontend && npm run test:e2e`) against the local running stack (`http://localhost:5012` + `http://localhost:5173`) and confirm they pass before claiming the task is done, pushing, or opening a PR.
2. Add or update Playwright E2E specs in `frontend/e2e/` to cover the screens, user flows, and responsive/UI behaviors changed in the task.
3. Never skip E2E verification or mark frontend work as complete based solely on `npm run lint` and `npm run build`.

## Environment variables

- Copy `.env.example` to `.env.local` (git-ignored) and adjust.
- Only variables prefixed `VITE_` reach the browser, and everything in the browser is public. Never put secrets in any `.env` file here.
- `VITE_API_BASE_URL`: backend URL, `http://localhost:5012` by default.

## API contract & docs

- The backend exposes OpenAPI at `/openapi/v1.json` in Development. Use it as the source of truth for request and response shapes instead of guessing.
- Screen inventory: `docs/requirements/screens.md` (55 screens).
- Detailed UI flows and field rules: `docs/requirements/src-vi/uc/UCnn.yaml`.
- Stack primer: `docs/TECH-STACK.md`.
