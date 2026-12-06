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

## Environment variables

- Copy `.env.example` to `.env.local` (git-ignored) and adjust.
- Only variables prefixed `VITE_` reach the browser, and everything in the browser is public. Never put secrets in any `.env` file here.
- `VITE_API_BASE_URL`: backend URL, `http://localhost:5012` by default.

## API contract & docs

- The backend exposes OpenAPI at `/openapi/v1.json` in Development. Use it as the source of truth for request and response shapes instead of guessing.
- Screen inventory: `docs/requirements/screens.md` (55 screens).
- Detailed UI flows and field rules: `docs/requirements/src-vi/uc/UCnn.yaml`.
- Stack primer: `docs/TECH-STACK.md`.
