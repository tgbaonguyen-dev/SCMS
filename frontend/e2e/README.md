# Playwright E2E

Two separate suites. They never share fixture preparation.

| Suite | Command | Needs | Mutates data? |
|---|---|---|---|
| **Shared** (`smoke.spec.ts`, `sidebar-layout.spec.ts`, specs of other contributors) | `npm run test:e2e` | the normal local stack (`:5012` + `:5173`) with the prerequisites listed below | no fixture preparation |
| **SCMS-78 integration** (`e2e/scms78/`) | `npm run test:e2e:scms78` | Docker, `dotnet`, **free** ports 5012/5173 | yes, but ONLY inside a disposable database it creates itself |
| **Both on one owned stack** | `npm run test:e2e:all` (= `node scripts/e2e-scms78.mjs --with-shared`) | as the SCMS-78 suite | as the SCMS-78 suite |

`npm run test:e2e` never creates, deletes or reconfigures anything: selecting `smoke.spec.ts` or `sidebar-layout.spec.ts`
cannot trigger SCMS-78 preparation. The SCMS-78 projects (`scms78-preflight`, `scms78`) are only defined when
`SCMS78_E2E=1`, which only the runner sets, and the `chromium` project ignores everything under `e2e/scms78/` (matched on the
real absolute directory of `playwright.config.ts`, so a checkout directory called `scms-coach-fix` or `coach-x` cannot
change what runs: verify with `npx playwright test --list`).

The shared audit spec reads G16 and G17 from the running API. On a disposable seeded database,
set `SCMS_AUDIT_WRITE_E2E=1` to also verify a confirmed settings edit, reload, and audit detail.
It restores the value through the API. Both changes remain in the append-only audit trail.

## Which command when (prerequisites and unsupported modes)

* `npm run test:e2e` runs the shared specs against **your** running stack, exactly as before. Unchanged baseline behaviour:
  the shared specs call `test.skip(!backendUp, ...)`, so with no backend on `:5012` they are reported as *skipped*, not failed.
  That is a property of the baseline specs and is intentionally left alone; do not read "skipped" as "verified".
* `npm run test:e2e:scms78` and `npm run test:e2e:all` start their **own** backend on `:5012` and Vite on `:5173` against a
  database they create. They refuse to start (exit 2, nothing touched) when either port is in use, and they never stop a
  process they did not start. Stop your own stack first, or run the shared suite separately.
* **Unsupported:** running the SCMS-78 suite (or this runner) against your own backend/database, or "shared specs on your stack
  + SCMS-78 suite" inside one command. The SCMS-78 suite needs the exclusive `:5012`, so such a combination cannot exist
  safely. Use `test:e2e:all` (both suites on the owned stack) or two commands in sequence (`npm run test:e2e`, then stop your
  stack, then `npm run test:e2e:scms78`).
* The runner (every mode) exits non-zero when **any test is skipped or flaky**, even if Playwright itself exited 0: the mandatory
  suites must run completely. This is checked from a private JSON report, unless you pass your own `--reporter`
  (then the runner says that skips cannot be detected). Failures of either suite propagate (`exit 1`; `exit 2` = environment
  could not be provisioned; `130` = interrupted).

### Prerequisite of the shared specs: the Manager password change

`docs/db/seed-dev.sql` leaves the seeded Manager (and other seeded accounts) with `must_change_password = true`. Every request of
such an account fails with `PASSWORD_CHANGE_REQUIRED` and a login lands on `/change-password`, so on a database seeded straight
from `seed-dev.sql` two of the four shared tests fail (the ones that sign in as the Manager). This exists at baseline and
is not caused by SCMS-78. For `npm run test:e2e` on your own stack, complete the forced password change through the app (or
use whatever preparation your team already uses) **before** running. Do not run `manager-prep.sql` by hand on an existing
database. The runner-owned database applies `manager-prep.sql` itself, so `test:e2e:all`/`--with-shared` need nothing.

## How `npm run test:e2e:scms78` isolates itself

`scripts/e2e-scms78.mjs` provisions and owns the whole stack:

1. a new `postgres:17` container `scms78-e2e-<runId>` (label `scms78-e2e.owner=<runId>`) on a random loopback port;
2. schema `docs/db/v1.5-2026-12-09/schema.sql` + `docs/db/seed-dev.sql` loaded into a brand-new database
   `scms78_e2e_<runId>`, a marker table `_scms78_e2e_owner(run_id, created_at)`, and `manager-prep.sql` (applied by the runner
   itself to this database it has just created);
3. a test backend started by the script, connected only to that database (`:5012`), and the Vite dev server (`:5173`);
4. Playwright (its own process group, an owned child) with `SCMS78_E2E=1`, `SCMS78_RUN_ID`, `SCMS78_PG_CONTAINER`, `SCMS78_PG_DB`,
   `SCMS78_PG_USER`.

You cannot point the suite at another database: the connection variables are set by the runner for its own container.

### Where each safety check lives (three different layers)

| Layer | Who performs it | What it checks |
|---|---|---|
| **1. Runner ownership** | `scripts/e2e-scms78.mjs` and `e2e/scms78/preflight.setup.ts` | the runner created the container (name = `scms78-e2e-<runId>`, label = run id) and the database (`scms78_e2e_<runId>`); ports 5012/5173 were free; serial execution; no `test.skip`/`fixme` in mandatory specs; `/health/ready`; an **identity probe**: a throw-away user written into the owned database must log in through the backend, which proves the backend uses that very database, before any fixture runs. |
| **2. Guard SQL prepended by the TypeScript infrastructure** | `e2e/scms78/support/db.ts` (`assertOwned`, `OWNER_GUARD`, `runGuardedSql`, `prepareFixtures`) | every destructive statement sent from tests or the preflight is prefixed with `OWNER_GUARD` (the marker row of **this** run id must exist and be younger than 6 hours, otherwise the statement fails with a division by zero) and, for ad-hoc SQL, with `_guard.sql` (seed-shape check + flag). Container label and marker are verified again right before. |
| **3. Standalone fixture `.sql` files** | the files in `e2e/scms78/fixtures/` themselves | **only** a `disposable_test_db` psql flag and a seed-shape check (class 1 = *Bơi Ếch Cơ Bản K01* of coach 2). They contain **no** ownership/marker/container check: layer 2 supplies it. |

Consequences: a valid-looking name or a flag is never enough at layers 1–2, and a pre-existing database (for example
`scms_dev`) has no marker, so the infrastructure refuses to run anything on it. **Layer 3 alone is weak**: a fixture file executed
by hand with `-v disposable_test_db=1` would pass its own checks on any seed-shaped database and then delete and rewrite
rows. The fixture files are therefore not a CLI: never run them manually, on any database. The only supported entry points
are the runner and `e2e/scms78/support/db.ts`.

A deliberately forged container label plus a fresh marker row would still pass layer 1–2; that cannot happen by accident to a
database you already have, and the runner never reuses an existing database.

### Interruption and cleanup

The runner tracks every process it starts (backend, Vite, Playwright). On SIGINT, SIGTERM or SIGHUP — sent to the runner's own
PID or by Ctrl+C — and after partial start-up failures, it stops the process groups it created **and** every descendant of
those processes (Playwright workers, Chromium and its helpers, which Playwright places in their own process groups), waits up to
8 s, and force-kills only processes that are still the same process (pid + start time) of that tree. Unrelated Playwright or
Chromium processes (your own, another run's) are not descendants of the runner and are never signalled. Containers are removed
only if they still carry the label the runner gave them. Cleanup is idempotent (a second signal awaits the first). After an
interruption nothing new is started. `kill -9` of the runner cannot be handled: leftover containers can be found with
`docker ps --filter label=scms78-e2e.owner` (label `scms78-e2e.runner-pid` names the dead runner).

## Fixtures (`e2e/scms78/fixtures/`, applied in this order by the preflight, all idempotent)

`manager-prep.sql` (clears forced password change for seeded users) → `c05-ai-prep.sql` (AI rows) → `c04-plans-prep.sql`
(class 1 plans: exactly one CLASS and one MEMBER plan with known content) → `c03-session-prep.sql` (members, attendance cutoff
`23:59`, sessions 1-3 at the start of today in Vietnam time, session 4 tomorrow) → `c06-note-prep.sql` (a 25h-old note).
The runner waits for the next Vietnam day when fewer than 12 minutes remain before the cutoff. Nothing depends on seed
plans that happen to survive.

Specs that change shared fixture data restore it: `coach-session-switch-safety.spec.ts` clears attendance/results of sessions 1-3
before and after each test, `coach-ai-history-pagination.spec.ts` clears all AI rows around its tests.

## Rules

* Serial only (`workers: 1`, `fullyParallel: false`); `--workers=N>1` or `--fully-parallel` fails the preflight with an explicit message.
* No mandatory test may skip: the preflight fails when a `coach-*.spec.ts` contains `test.skip` / `fixme`, and the runner fails a
  run that reports any skipped or flaky test. (This is separate from the baseline shared specs, which skip when no backend answers.)
* Prerequisites that are missing fail with a message that says what to do; they never turn into skips.
* Extra arguments go to Playwright: `npm run test:e2e:scms78 -- e2e/scms78/coach-training-plans.spec.ts`.
* `-- --with-shared` also runs the shared specs on the same owned stack; `-- --shared-only <files>` runs only shared specs
  with no SCMS-78 preparation at all (still on the owned stack).
* Verification-only hooks (never use for real runs): `--simulate=no-backend`, `--simulate=backend-db-mismatch`,
  `--simulate=dirty-state`.
* The AI daily quota is 20 per coach; a fresh database per run keeps the suite repeatable.

## Adding a spec

Specs that need the SCMS-78 fixtures go in `e2e/scms78/` (file name `coach-*.spec.ts` by convention). Specs that must run in
the standard workflow go in `e2e/` and must not assume fixtures. Import shared helpers from `e2e/helpers/auth.ts`.
