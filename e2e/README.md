# Playwright E2E

## Layout: an independent npm project at the repository root

`e2e/` is its own npm project (`package.json`, `package-lock.json`, `node_modules/`), a sibling of `frontend/` and `backend/`. It owns
the test toolchain (`@playwright/test`, `typescript`, `@types/node`, `oxlint`); `frontend/` keeps only what the application needs
to build and run (and what the runner needs to start Vite). Neither project resolves the other's packages: no symlink, no workspace.

```
e2e/
  specs/              shared specs (*.spec.ts); specs/integration/ = the integration project + preflight.setup.ts
  fixtures/           SQL fixtures of the integration suite (applied only by the runner / helpers/integration/db.ts)
  helpers/            test helpers (Base UI Select, DatePicker, auth, guards, mail, ...); helpers/integration/ = support of the
                      integration specs; helpers/harness/ = the test-only page of specs/helpers.spec.ts
  lib/                runner libraries and the regression tests of the E2E infrastructure (*.test.mjs, lib/db/ needs Docker)
  runner.mjs          owns the disposable stack (PostgreSQL container, backend, Vite) and runs Playwright
  playwright.config.ts   projects: chromium (shared), integration-preflight, integration (owned runs only)
  vite.config.mjs     the application's Vite config + the two additions the component harness needs (see below)
  tsconfig.json  package.json  package-lock.json  .oxlintrc.json  .gitignore  README.md
```

Install once (and after every change of the lockfile): `cd e2e && npm ci`. The application's own dependencies are installed
separately: `cd frontend && npm ci`. The runner checks both installs against their lockfiles before it provisions anything and
never installs or upgrades anything itself.

Official entry points (run from `e2e/`):

| Command | Meaning |
|---|---|
| `npm test` | shared specs against **your** running stack (was `npm test` in `frontend/`) |
| `npm run test:all` | shared + integration specs on one runner-owned stack (was `test:all`) |
| `npm run test:integration` | integration suite only, runner-owned stack (was `test:integration`) |
| `npm run test:infra` | regression tests of the infrastructure itself, no Docker (was `test:infra`) |
| `npm run test:infra:db` | the same with throw-away PostgreSQL containers, needs Docker (was `test:infra:db`) |
| `npm run typecheck` | `tsc` over everything in `e2e/` |
| `npm run lint`, `test:deps`, `test:ui`, `test:headed`, `test:report` | oxlint; dependency preflight of both projects; Playwright UI / headed / report |

Reports and traces stay in `e2e/test-results/` and `e2e/playwright-report/` (git-ignored). The suite was introduced under Jira SCMS-78
and is named by function now; the old names (`SCMS78_*` variables, `scms78-e2e*` containers, `test:e2e:scms78`,
`scripts/e2e-scms78.mjs`) are not accepted any more: a leftover `SCMS78_*` variable stops the runner and the Playwright config with an explicit error.

Paths are derived from the location of `runner.mjs` / `playwright.config.ts`, never from the working directory: the E2E project root
is `e2e/`, the frontend project `frontend/`, the backend `backend/`, schema and seed `docs/db/`.

### Component harness (Select and DatePicker)

`specs/helpers.spec.ts` renders the REAL `Select` and `DatePicker` of the application from `e2e/helpers/harness/`, a directory outside
`frontend/`. Vite (always started from `frontend/`, with the frontend's own dependencies) serves it through `/@fs/` only because
`e2e/vite.config.mjs` loads `frontend/vite.config.ts` unchanged and adds (1) `server.fs.allow = [frontend/, e2e/helpers/harness/]`, which is
**not** the repository root, nor `e2e/`, and (2) `resolve.dedupe = ['react', 'react-dom']`, so the harness and the application share one
React. Both the runner and the Playwright `webServer` start Vite with that config. A Vite you start yourself with plain `npm run dev`
(for `npm test` on your own stack) refuses the harness file (403) and `specs/helpers.spec.ts` fails: start it with
`cd frontend && npx vite --config ../e2e/vite.config.mjs`, or let `npm test` start it (port 5173 free).

Two separate suites. They never share fixture preparation.

| Suite | Command | Needs | Mutates data? |
|---|---|---|---|
| **Shared** (`smoke.spec.ts`, `sidebar-layout.spec.ts`, specs of other contributors) | `npm test` | the normal local stack (`:5012` + `:5173`) with the prerequisites listed below | no fixture preparation; the specs that **write** data are not loaded (see "Write safety") |
| **E2E integration** (`e2e/specs/integration/`) | `npm run test:integration` | Docker, `dotnet`, **free** ports 5012/5173 | yes, but ONLY inside a disposable database it creates itself |
| **Both on one owned stack** | `npm run test:all` (= `node runner.mjs --with-shared`) | as the integration suite | as the integration suite |

`npm test` never creates, deletes or reconfigures anything: selecting `smoke.spec.ts` or `sidebar-layout.spec.ts`
cannot trigger integration preparation. The integration projects (`integration-preflight`, `integration`) are only defined when
`SCMS_E2E_OWNED=1`, which only the runner sets, and the `chromium` project ignores everything under `e2e/specs/integration/` (matched on the
real absolute directory of `e2e/playwright.config.ts`, so a checkout directory called `scms-coach-fix` or `coach-x` cannot
change what runs: verify with `npx playwright test --config playwright.config.ts --list`).

The shared audit spec reads G16 and G17 from the running API. In an owned run (`test:all`),
set `SCMS_AUDIT_WRITE_E2E=1` (and `SCMS_PERMISSIONS_E2E_DISPOSABLE=1` for the permission save) to also run the optional write tests:
a confirmed settings edit, reload, and audit detail. It restores the value through the API. Both changes remain in the
append-only audit trail. The flags only choose which optional tests run: the write guard (below) still proves that the
database is the runner's disposable one, and fails the test on any other stack.

## Write safety (what may write, and where)

Every shared spec is classified in `e2e/helpers/write-specs.ts` as `readOnly`, `writes` or `mixed`; `playwright.config.ts`
refuses to load when a spec is unclassified or listed twice.

| Class | Meaning | `npm test` (your stack) | Owned run (`test:all`, `-- --shared-only <file>`) |
|---|---|---|---|
| `readOnly` | no **business** data is written: every mutating call is intercepted (`route.fulfill`). Signing in still writes `refresh_tokens` and the login metadata of `users`, so this is business-read-only, not database-read-only | runs | runs |
| `writes` | changes data (for example `qa-ui-gaps.spec.ts`: soft-deletes equipment and adjusts an invoice, both append-only in the audit trail) | **not loaded** (the config prints how many files were left out) | runs, after `installWriteGuard()` |
| `mixed` | reads on any stack, part of it writes | the write part skips (or fails closed) | the write part runs, after the guard |

`e2e/helpers/write-guard.ts` is the guard (`installWriteGuard()` registers a `beforeAll` and a `beforeEach`; both call
`ensureOwnedStack()` in `e2e/helpers/stack-guard.ts`). A write test may run only when the runner started it (`SCMS_E2E_OWNED=1`) **and**
the whole chain is proven to be the runner's own stack:

* the PostgreSQL container carries the label of this run id and its id equals the one the runner recorded in `stack.json`;
* the database holds this run's ownership marker (younger than 6 hours);
* `E2E_API_BASE_URL` is `http://localhost|127.0.0.1|[::1]:5012` (scheme, host, port; no credentials, path, query or redirect);
* the processes listening on `:5012` and `:5173` are the pid + start time pairs the runner recorded (`ss`/`lsof`, IPv4 and IPv6; no
  tool, an unknown pid or a foreign listener fails the check, it is never replaced by "the URL answers 200");
* the page served by Vite carries the same API base URL (`import.meta.env.VITE_API_BASE_URL` in `/src/config/env.ts`), so the
  browser also talks to the owned API;
* the API answers as the owned database: a probe user with a unique e-mail per probe is written into that database and must sign in
  through the API.

The result is cached for 30 seconds, but **before every use** a cheap fingerprint (the two listeners and the container id) is compared;
any change (a restarted or replaced listener, a recreated container) forces the full verification again. Concurrent callers share one
in-flight verification, and a failure is never cached. A boolean, a database name or an environment variable alone is never accepted;
a failed check fails the test, it does not skip it. To add a spec, put it in one list of `write-specs.ts`; `npm run test:infra`
checks that the lists match the files **found by the same recursive discovery Playwright uses** (an unclassified spec in a nested
folder fails the check, and `e2e/specs/integration/` is excluded explicitly), and that every `writes`/`mixed` spec calls the guard.

## Which command when (prerequisites and unsupported modes)

* `npm test` runs the shared specs against **your** running stack, exactly as before. Unchanged baseline behaviour:
  the shared specs call `test.skip(!backendUp, ...)`, so with no backend on `:5012` they are reported as *skipped*, not failed.
  That is a property of the baseline specs and is intentionally left alone; do not read "skipped" as "verified".
* `npm run test:integration` and `npm run test:all` start their **own** backend on `:5012` and Vite on `:5173` against a
  database they create. They refuse to start (exit 2, nothing touched) when either port is in use, and they never stop a
  process they did not start. Stop your own stack first, or run the shared suite separately.
* **Unsupported:** running the integration suite (or this runner) against your own backend/database, or "shared specs on your stack
  + integration suite" inside one command. The integration suite needs the exclusive `:5012`, so such a combination cannot exist
  safely. Use `test:all` (both suites on the owned stack) or two commands in sequence (`npm test`, then stop your
  stack, then `npm run test:integration`).
* The runner (every mode) exits non-zero when **any test is skipped or flaky**, even if Playwright itself exited 0: the mandatory
  suites must run completely. This is checked from a private JSON report, unless you pass your own `--reporter`
  (then the runner says that skips cannot be detected). Failures of either suite propagate (`exit 1`; `exit 2` = environment
  could not be provisioned; `130` = interrupted).

### Prerequisite of the shared specs: the Manager password change

`docs/db/seed-dev.sql` leaves the seeded Manager (and other seeded accounts) with `must_change_password = true`. Every request of
such an account fails with `PASSWORD_CHANGE_REQUIRED` and a login lands on `/change-password`, so on a database seeded straight
from `seed-dev.sql` two of the four shared tests fail (the ones that sign in as the Manager). This exists at baseline and
is not caused by the integration suite. For `npm test` on your own stack, complete the forced password change through the app (or
use whatever preparation your team already uses) **before** running. Do not run `manager-prep.sql` by hand on an existing
database. The runner-owned database applies `manager-prep.sql` itself, so `test:all`/`--with-shared` need nothing.

## How `npm run test:integration` isolates itself

`e2e/runner.mjs` provisions and owns the whole stack. Before anything is created it stops (exit 2, nothing provisioned) when:
Docker or `dotnet` is unusable; `node_modules` does not match `package-lock.json` (see "Dependency preflight"); `appsettings.Local.json`
or the User Secrets of the API contain a key the runner cannot isolate (key names only are printed); `:5012` or `:5173` is busy
on IPv4 or IPv6 loopback. Then:

1. a new `postgres:17` container `scms-e2e-<runId>` (label `scms-e2e.owner=<runId>`) on a random port published on
   `127.0.0.1` only. Its identity is verified (name, label, image, the single loopback port binding) and so is the database
   (`current_database()` equals the name chosen for this run and it has no tables yet) **before** the schema is loaded;
2. schema `docs/db/v1.6-2026-12-15/schema.sql` + `docs/db/seed-dev.sql` loaded into that brand-new database
   `scms_e2e_<runId>`, a marker table `_scms_e2e_owner(run_id, created_at)`, and `manager-prep.sql`;
3. the fixture entities resolved by business identity into `<run dir>/fixture-manifest.json` (see "Fixture identities");
4. a test backend started by the script with a pinned environment (see "External services") connected only to that database
   (`:5012`), and the Vite dev server (`:5173`); each must answer, be alive, and be the process this run started (the listener
   is attributed to the runner's own process tree by pid + start time; see "Stack identity"). The runner then checks that the page
   served by Vite was built against `http://localhost:5012` and writes `<run dir>/stack.json` (the container id and the
   listener identities) for the guards inside Playwright;
5. Playwright (its own process group, an owned child) with `SCMS_E2E_OWNED=1`, `SCMS_E2E_RUN_ID`, `SCMS_E2E_PG_CONTAINER`, `SCMS_E2E_PG_DB`,
   `SCMS_E2E_PG_USER`, `SCMS_E2E_FIXTURE_MANIFEST`, `E2E_MAIL_PICKUP_DIR`. Inherited `E2E_*`, `SCMS_E2E_*`, `VITE_*` and `PG*`
   variables are dropped first, so a variable of your shell cannot aim the specs at another stack.

Logs of the backend and Vite, the pickup mailbox, the manifest and the Playwright/PostgreSQL logs live in a private run directory
(`$SCMS_E2E_RUN_ROOT`, default the system temp directory; never inside tracked source). It is removed after a green run and kept after a
failure (or with `SCMS_E2E_KEEP_RUN_DIR=1`). `SCMS_E2E_PG_LOG_STATEMENTS=mod` additionally logs every data-changing SQL statement.

You cannot point the suite at another database: the connection variables are set by the runner for its own container.

## Stack identity (what "the owned stack" means) and refused options

One chain must hold from the browser to the database: Playwright -> Vite (`:5173`) -> API (`:5012`) -> the runner's PostgreSQL.
Every URL is validated as `http` on `localhost`, `127.0.0.1` or `[::1]` with the expected port, without credentials, path, query or
redirect (`e2e/lib/stack-identity.mjs`); the integration preflight applies the same checks as the shared write guard, and
`playwright.config.ts` validates `baseURL` when `SCMS_E2E_OWNED=1`. `PLAYWRIGHT_TEST_BASE_URL` is removed from the Playwright environment.

Listener attribution (`e2e/lib/listeners.mjs`) is **fail-closed**: it needs `ss` or `lsof`; with neither, with a listener whose pid
cannot be read, or with a listener outside the runner's process tree (pid + start time), the check fails. There is no fallback to
"the port answers HTTP 200". The runner never signals a process it did not start.

The runner refuses Playwright options that could leave the stack or skip the preflight: `--config/-c`, `--project`, `--no-deps`,
`--workers/-j`, `--fully-parallel`, `--ui*`, `--debug`, `--base-url`, `--pass-with-no-tests`, `--tsconfig`, `--test-list*`. Test files,
`--grep` and `--reporter` are still accepted. The verification-only hooks `--simulate=no-backend|backend-db-mismatch|dirty-state`
exist for the infrastructure checks and use the same disposable resources.

## Time window

Sessions #1-#3 are lessons of today at 00:00-03:00 and attendance is editable until the 23:59 cutoff of that day. The runner therefore
does **not** wait for midnight (the old 12-minute margin was shorter than the 36-minute suite, and a wait is unbounded). It starts only
between **03:05 and 23:59 minus the run budget** (Vietnam time), refuses outside it with the time to retry, and marks the run INVALID
if the Vietnam date changes while it runs. The budget is 60 minutes by default; set `SCMS_E2E_RUN_BUDGET_MINUTES` (whole number, 10 to
240) to change it. Consequence: the suite cannot start between about 22:59 and 03:05.

## Checks of the infrastructure itself

* `npm run test:infra` (161 unit and static checks, no Docker): isolation, listeners, stack identity, ownership cache, day
  boundary, classification (recursive, with negative tests), fixtures, and the pure parts of the UI helpers below (calendar
  arithmetic, Email Pickup reader, forbidden techniques in the helpers).
* `npm run test:infra:db` (17 checks, needs Docker): applies the fixtures to a throw-away `postgres:17` container, including the
  guard failures (no mutation, a real error, rolled back), same-name decoys for the identity lookup, and the realistic sessions
  under the enabled EXCLUDE constraints.

## Helpers for the shared UI controls (`e2e/helpers/`)

The shared `Select` and `DatePicker` components are not native controls, so `selectOption()` and `fill()` do not work on them.
Use these helpers; they act only through the real UI (no script injection, no forced click, no fixed sleep, no positional locator)
and verify the result of every action.

* `base-ui-select.ts`: `selectTrigger(scope, name)` finds the `combobox` by its accessible name; `chooseOption(trigger, name)` opens
  the popup that trigger controls (`aria-controls`, so several Selects on a page never mix up), waits for the option to exist,
  clicks it and proves the trigger now shows it. A missing, ambiguous or disabled option is an error that leaves the selection
  untouched; another option is never chosen. Also `listOptionNames`, `expectSelectedText`, `expectOptionDisabled`.
  `selectOption()` stays correct only for a real native `<select>`; the one used by the suite is the visually hidden "Học viên trong lớp"
  select of the Coach member profile (`specs/integration/coach-member-profile.spec.ts`, `memberRosterSelect`).
* `date-picker.ts`: `datePickerTrigger(scope, label)`, `pickDate(trigger, 'YYYY-MM-DD')` (month navigation or the year panel, grid
  position computed from the calendar, displayed `dd/mm/yyyy` verified), `expectDateDisabled`, `expectDateEnabled`, `expectDateValue`,
  `clearDate`. A disabled day fails `pickDate`; validation is never bypassed. Dates are calendar dates: compute the Vietnam business
  date with `vn-date.ts` (`vnToday`, `vnDateOf`, `addDays`), never from the browser clock.
* `portal-nav.ts`: the sidebar is a single-open accordion (and a drawer on a phone); `navEntry(page, group, label)` opens the group
  (and the drawer) through the real toggles. `error-page.ts`: `expectErrorPage(page, status)`.
* `mail-otp.ts` / `mail-pickup.ts`: the OTP of THIS run's Email Pickup mailbox, tied to one operation.
  `const mailbox = await snapshotRunMailbox()` immediately before the call that makes the backend send the mail, then
  `await waitForOtp(email, mailbox)`. Only a mail that is not in the snapshot and is addressed to exactly that address is accepted;
  two such mails are reported as ambiguous instead of guessed (timestamps and directory order are never used, and the OTP mail
  carries no marker of its operation, so a second request needs a new snapshot after the first mail was consumed). The mailbox must be
  exactly `<run directory>/mail` of the run named by `SCMS_E2E_RUN_ID` and recorded in `SCMS_E2E_STACK_FILE` (checked after realpath; a link,
  another run's mailbox, a directory outside the run directory and the development mailbox are refused), and the stack ownership
  proof of the write guard runs first. The code is never logged.
* `e2e/specs/helpers.spec.ts` checks the Select and DatePicker helpers against the real components rendered on a test-only page
  (`e2e/helpers/harness/`, no backend, no data): duplicate and disabled options, two Selects on one page, months and years apart,
  disabled dates and three browser time zones. It is classified `readOnly`.
* Schedule week board: `helpers/integration/schedule-board.ts` finds the day of a session by its column (the day columns have no
  accessible name).

## Dependency preflight

`npm run test:deps` (also the first step of the runner) compares `node_modules` with `package-lock.json`: lockfile and `package.json`
agree, every non-optional locked package is installed with the locked version (optional, platform-specific ones only when
installed), and Node.js satisfies the `engines` of Vite, Playwright and TypeScript. File timestamps are never used. On a mismatch it
prints the offending packages and the fix, **`npm ci` run by you in `frontend/`**; the runner never installs or upgrades anything.

## External services of the backend under test

The runner pins, through the environment of the backend it starts (environment variables win over `appsettings.Local.json` and User
Secrets, see `Program.cs`): `Email__Mode=Pickup` with `Email__PickupDirectory` in the run directory, `PayOs__Mode=Fake`,
`Gemini__ApiKey` empty (the mock AI client), `CenterJobs__Enabled=false`, `PaymentJobs__Enabled=false`, and empty values for every
secret-bearing key of those sections. Inherited variables of those sections (any case, `__` or `:` form), `DATABASE_URL`,
`RAILWAY_*` and `ASPNETCORE_*` are removed first. `HTTP(S)_PROXY` points at a closed local port as a backstop for unexpected HTTP
clients (it does not cover SMTP, which is excluded by `Pickup`). Right before the backend starts, `assertBackendEnvIsolated` checks the
whole environment and refuses to start otherwise. Nothing prints a configuration value.

**Writable paths are pinned too.** `Uploads__RootPath`, `DataProtection__KeysPath` and `Email__PickupDirectory` are set to three
distinct directories inside the private run directory (data-protection keys use the ephemeral provider under Development + Pickup,
the pinned path is a second barrier). `RAILWAY_VOLUME_MOUNT_PATH` is removed (it would auto-wire both onto a volume). The check refuses
a path outside the run directory, a path shared by two roles, and an inherited colon-form or differently cased key. Proof, with the
real `Program.cs` and decoy directories: `docs/decisions/claude/artifacts-phase1/logs-remediation/cr02-effective-config-probe.txt`
(hostile environment, hostile `appsettings.Local.json` and hostile User Secrets all end up in the run directory; the same inputs
without the pins create the decoy directory).

## Fixture identities

Numeric ids come from the seed's insert order, so nothing hard-codes them. `fixtures/_identity.sql` locates what the suite needs by
business identity: coaches `coach.minh` / `coach.hoa` (e-mail + role `COACH`), students `member.an` / `member.linh` (e-mail + role
`MEMBER` + member codes `HV00001` / `HV00002`), the class "Bơi Ếch Cơ Bản K01" (name + course + sport + coach), its room and swim
equipment, a class of another coach, a finished class without plans, and sessions #1-#4 of the class (`class_id` + `seq_no`). A missing or
ambiguous identity stops the run with a message that names it. Each business identity is resolved **once** into a temporary table; every
later lookup in the same transaction reuses those ids, so a decoy with the same name cannot be picked by a second query. The runner writes the result to the manifest; specs read it through
`e2e/helpers/integration/fixtures.ts` (`FX`, `sessionId(n)`), SQL fixtures use the psql variables `:fx_class_id`, `:fx_coach_id`,
`:fx_an_id`, `:fx_linh_id`, `:fx_s1`..`:fx_s4`. The preflight re-resolves everything from the database and fails if it differs from the manifest.

### Where each safety check lives (three different layers)

| Layer | Who performs it | What it checks |
|---|---|---|
| **1. Runner ownership** | `e2e/runner.mjs` and `e2e/specs/integration/preflight.setup.ts` | the runner created the container (name = `scms-e2e-<runId>`, label = run id) and the database (`scms_e2e_<runId>`); ports 5012/5173 were free; serial execution; no `test.skip`/`fixme` in mandatory specs; `/health/ready`; an **identity probe**: a throw-away user written into the owned database must log in through the backend, which proves the backend uses that very database, before any fixture runs. |
| **2. Guard SQL prepended by the TypeScript infrastructure** | `e2e/helpers/integration/db.ts` (`assertOwned`, `OWNER_GUARD`, `runGuardedSql`, `prepareFixtures`) | every destructive statement sent from tests or the preflight is prefixed with `OWNER_GUARD` (the marker row of **this** run id must exist and be younger than 6 hours, otherwise the statement fails with a division by zero) and then with `_identity.sql` (resolves the fixture entities by business identity, see "Fixture identities"). Container label and marker are verified again right before. |
| **3. Standalone fixture `.sql` files** | the files in `e2e/fixtures/` themselves | a **fail-closed refusal**: each file raises a real SQL error (`RAISE EXCEPTION`, never `\quit`) unless it runs inside the guarded transaction (`scms_e2e_fixture_tx`) and after `_identity.sql`. They carry no ownership check of their own: layer 2 supplies it in the same transaction. |

Consequences: a valid-looking name or a flag is never enough at layers 1-2, and a pre-existing database (for example
`scms_dev`) has no marker, so the infrastructure refuses to run anything on it. The fixture files are not a CLI: executed by hand
(with or without any `-v` flag) they stop with an error before changing a row, because the transaction flag and the resolved
identities are missing. `prepareFixtures` composes `BEGIN`, the owner guard, `_identity.sql`, the parts and `COMMIT` into one psql
script with `ON_ERROR_STOP`, so a failing guard or fixture leaves no partial change. The only supported entry points are the runner
and `e2e/helpers/integration/db.ts`.

A deliberately forged container label plus a fresh marker row would still pass layer 1-2; that cannot happen by accident to a
database you already have, and the runner never reuses an existing database.

### Interruption and cleanup

The runner tracks every process it starts (backend, Vite, Playwright). On SIGINT, SIGTERM or SIGHUP — sent to the runner's own
PID or by Ctrl+C — and after partial start-up failures, it stops the process groups it created **and** every descendant of
those processes (Playwright workers, Chromium and its helpers, which Playwright places in their own process groups), waits up to
8 s, and force-kills only processes that are still the same process (pid + start time) of that tree. Unrelated Playwright or
Chromium processes (your own, another run's) are not descendants of the runner and are never signalled. Containers are removed
only if they still carry the label the runner gave them. Cleanup is idempotent (a second signal awaits the first). After an
interruption nothing new is started. `kill -9` of the runner cannot be handled: leftover containers can be found with
`docker ps --filter label=scms-e2e.owner` (label `scms-e2e.runner-pid` names the dead runner).

## Fixtures (`e2e/fixtures/`, applied in this order by the preflight, all idempotent, in one transaction)

`manager-prep.sql` (clears a forced password change, if any, for the seeded accounts; located by e-mail) -> `c05-ai-prep.sql` (AI rows;
An consented, Linh not) -> `c04-plans-prep.sql` (plans of the fixture class: exactly one CLASS and one MEMBER plan with known content) ->
`c03-session-prep.sql` (exactly two active students: Linh is enrolled and the other seeded enrolments of the class are set to
`CANCELLED`; attendance cutoff `23:59`; sessions #1-#3 are three consecutive **60-minute** lessons of today in Vietnam time
(00:00-01:00, 01:00-02:00, 02:00-03:00) and session #4 is a 60-minute lesson at 10:00 on the first later day on which neither its
room nor its coach has another session at that time) -> `c06-note-prep.sql` (a 25h-old note). The room and coach EXCLUDE constraints
of the schema stay enabled; they, not the fixture, reject a colliding slot, and then the whole transaction is rolled back.

Because #1-#3 belong to the early hours of today, a run is only valid between **03:05 and 23:59 minus the run budget** in Vietnam time
(see "Time window"). Nothing depends on seed plans that happen to survive. The cancelled enrolments of the three other seeded students
do not matter to the shared specs (none reads the roster of this class, and in `test:all` the shared project runs first).

Specs that change shared fixture data restore it: `coach-session-switch-safety.spec.ts` clears attendance/results of sessions 1-3
before and after each test, `coach-ai-history-pagination.spec.ts` clears all AI rows around its tests.

## Rules

* Serial only (`workers: 1`, `fullyParallel: false`); the runner refuses `--workers`/`-j` and `--fully-parallel`, and the preflight fails if the configuration is changed.
* No mandatory test may skip: the preflight fails when a `coach-*.spec.ts` contains `test.skip` / `fixme`, and the runner fails a
  run that reports any skipped or flaky test. (This is separate from the baseline shared specs, which skip when no backend answers.)
* Prerequisites that are missing fail with a message that says what to do; they never turn into skips.
* Extra arguments go to Playwright: `npm run test:integration -- e2e/specs/integration/coach-training-plans.spec.ts`.
* `-- --with-shared` also runs the shared specs on the same owned stack; `-- --shared-only <files>` runs only shared specs
  with no integration preparation at all (still on the owned stack).
* Verification-only hooks (never use for real runs): `--simulate=no-backend`, `--simulate=backend-db-mismatch`,
  `--simulate=dirty-state`.
* `npm run test:infra` runs the regression checks of the infrastructure itself (`e2e/lib/*.test.mjs`): the dependency
  preflight, the environment isolation (unsafe configuration is rejected), the write classification (recursive) and the "no
  hard-coded ids" rule; `npm run test:infra:db` applies the fixtures to a throw-away PostgreSQL container (needs Docker).
* The AI daily quota is 20 per coach; a fresh database per run keeps the suite repeatable.

## Adding a spec

Specs that need the integration fixtures go in `e2e/specs/integration/` (file name `coach-*.spec.ts` by convention). Specs that must run in
the standard workflow go in `e2e/specs/` (any depth, outside `integration/`) and must not assume fixtures; classify every one in `e2e/helpers/write-specs.ts`. Import shared helpers from `e2e/helpers/auth.ts`.
