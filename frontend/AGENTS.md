# AGENTS.md (frontend)

Shared engineering rules for every coding agent and developer working in `frontend/`. The root `AGENTS.md` (Git rules, hooks, reading order) also applies.

## Stack

React 19 + TypeScript, Vite, Tailwind CSS v4 (`@tailwindcss/vite`, `@import "tailwindcss"` in `src/index.css`), oxlint. Do not add another CSS framework or switch the build tool without team agreement.

## Commands

```bash
cd frontend
npm install          # first time and after package.json changes
npm run dev          # http://localhost:5173
npm run lint         # oxlint
npm run build        # tsc -b + vite build
```

The pre-push hook runs `oxlint` and `tsc -b` whenever files under `frontend/` change; any lint or type error blocks the push.

## Environment Variables

- Copy `.env.example` to `.env.local` (git-ignored) and adjust.
- Only variables prefixed `VITE_` reach the browser, and everything in the browser is public. Never put secrets in any `.env` file here.
- `VITE_API_BASE_URL`: backend URL, `http://localhost:5173` → `http://localhost:5012` by default.

## Authoritative Sources (Read Before Coding Any Screen)

1. **REST API Contract:** `docs/design/API-SPEC.md` (154 endpoints across 10 modules covering `UC01`–`UC50`, aligned with the 35 seeded RBAC permission codes). Once a backend endpoint is live, also verify against OpenAPI at `/openapi/v1.json` in Development.
2. **Screen Inventory:** `docs/requirements/screens.md` (55 screens: `P01–P05`, `A01–A05`, `M01–M13`, `R01–R11`, `C01–C09`, `G01–G18`, `X01–X02`).
3. **Detailed Flows & Field Validation:** `docs/requirements/src-vi/uc/UCnn.yaml`.
4. **Stack Guide:** `docs/TECH-STACK.md`.

## Folder Architecture (`src/`)

Keep every feature self-contained so teammates working on different portals never conflict:

```text
src/
├── app/                # App providers and route definitions (router)
├── config/             # env.ts, routes.ts, mock.ts (dev-only mock switches)
├── features/<module>/  # auth, catalog, scheduling, membership, payments, members,
│   │                   # training, support, reporting, notifications, admin, ai
│   ├── api/            # <module>Api.ts + optional <module>Api.mock.ts
│   ├── components/     # Feature-scoped UI components & forms
│   ├── hooks/          # Feature-scoped state / form / query hooks
│   ├── schemas/        # Client-side validation schemas
│   └── types/          # TypeScript DTOs matching docs/design/API-SPEC.md
├── pages/<portal>/     # public, auth, member, reception, coach, manager, shared
├── layouts/            # PublicLayout, AuthLayout, DashboardLayout
├── components/         # Shared UI primitives (ui/), feedback/, domain/
└── lib/                # httpClient, query client, shared validation helpers
```

## Shared API & Data Conventions (Mandatory)

All request/response types, hooks, and mock implementations MUST strictly match the backend contract:

- **JSON casing:** `camelCase` for all properties and query parameters.
- **Pagination (`PagedResult<T>`):** list endpoints accept `?page=1&pageSize=20` (max `100`) and return:
  ```ts
  export interface PagedResult<T> {
    items: T[]
    page: number
    pageSize: number
    totalCount: number
  }
  ```
- **Standard Error Shape (`ErrorResponse` from `GlobalExceptionMiddleware`):** handle every `4xx`/`5xx` response through one shared error parser in `src/lib/http/`:
  ```ts
  export interface ApiErrorResponse {
    code: string                         // e.g. VALIDATION_ERROR, FORBIDDEN, NOT_FOUND, CONCURRENCY_CONFLICT, SCHEDULE_CONFLICT
    message: string                      // User-facing Vietnamese message
    traceId: string
    errors?: Record<string, string[]>    // Optional field-level validation errors (400)
  }
  ```
- **Data formats:**
  - `DateOnly`: `"YYYY-MM-DD"`
  - `DateTime`: ISO 8601 UTC (`"2026-12-02T11:00:00Z"`), formatted to local Vietnam time (`Asia/Ho_Chi_Minh`) in UI.
  - Money: integer VND (`1200000`), formatted with Vietnamese locale (`1.200.000 ₫`) in UI.
  - `daysOfWeek`: ISO 8601 integers (`1 = Monday … 7 = Sunday`, never `0`).
- **RBAC & Privacy Rules:**
  - Gate navigation items and actions using `user.permissions` (exact codes from `docs/design/API-SPEC.md`).
  - `RECEPTIONIST` must NEVER see health declarations (`PAR-Q+`), injury notes, or body measurements.
  - `COACH` must NEVER see reviewer identities on class reviews (average rating only).

## Mock Data Architecture (Dev-Only, Zero-Rewrite Switch to Real API)

Because FE and BE develop in parallel, mock data is permitted while an endpoint is still under construction, subject to these strict rules:

1. **Single switch file (`src/config/mock.ts`):** control mocks per module and gate everything behind `import.meta.env.DEV` so production builds (`npm run build`) automatically tree-shake all mock code out of the bundle:
   ```ts
   const isDev = import.meta.env.DEV

   export const MOCK = {
     auth: isDev && true,
     catalog: isDev && true,
     scheduling: isDev && true,
     membership: isDev && true,
     payments: isDev && true,
     members: isDev && true,
     support: isDev && true,
     notifications: isDev && true,
     training: isDev && true,
     reporting: isDev && true,
     admin: isDev && true,
     ai: isDev && true,
   } as const
   ```
2. **Co-located mock files:** place mock handlers next to their real API module as `src/features/<module>/api/<module>Api.mock.ts`. Never put all mock data into one giant shared file.
3. **Isolation boundary (critical):** ONLY `src/features/<module>/api/<module>Api.ts` may import `<module>Api.mock.ts` or read `MOCK.<module>`, via a single guard line at the top of each API function:
   ```ts
   export function loginApi(payload: LoginRequest, signal?: AbortSignal): Promise<LoginResponse> {
     if (MOCK.auth) return mockLoginApi(payload)
     return httpRequest<LoginResponse>('/api/auth/login', { method: 'POST', body: payload, signal })
   }
   ```
   Pages, components, and hooks MUST remain 100% unaware of whether data comes from mock or the real backend.
4. **Contract fidelity & latency:**
   - Every mock function MUST return the exact TypeScript type from `types/` matching `docs/design/API-SPEC.md` (including `PagedResult<T>` and `ApiErrorResponse` error cases).
   - Add a short artificial delay (`200–350ms`) in mock functions so loading spinners, skeleton states, and double-submit button guards are tested from day one.
5. **Standard dev mock accounts (`src/features/auth/api/authApi.mock.ts`):** use these 4 accounts (password `123456`) matching `USER_ROLE` in `src/features/auth/types/auth.types.ts`:
   - `0900000001` — `Manager` (all permissions)
   - `0900000002` — `Coach` (default coach permissions)
   - `0900000003` — `Member`
   - `0900000004` — `Receptionist` (default receptionist permissions)
6. **Switching to real BE:** as soon as a backend module is merged to `dev`:
   - Flip `MOCK.<module>` from `true` to `false` in `src/config/mock.ts` and test against the real API.
   - Once verified, delete `<module>Api.mock.ts` and remove the 1-line `if (MOCK.<module>)` guard.

## Delivery Priority

Implement and integrate in strict priority order (see Jira project `SCMS`):

1. **Priority 1 — Flow 1–3 (Must Have):**
   - Public & Auth: `P01–P05`, `A01–A05`
   - Member Portal: `M01–M07`, `M10–M12`, `X01`
   - Receptionist, Coach & Manager Core: `R01–R08`, `R10–R11`, `C01–C02`, `C08–C09`, `G01–G17`, `X02`
2. **Priority 2 — Flow 4–5 (Should / Could Have, after Flow 1–3 is stable):**
   - Training, Health & Reviews: `M08–M09`, `M13`, `R09`, `C03–C04`, `C06–C07`, `G18`
   - AI Recommendations (mocked backend): `C05`
