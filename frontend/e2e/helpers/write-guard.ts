import { test, type APIRequestContext } from '@playwright/test'
import { ensureOwnedStack } from './stack-guard.ts'

/**
 * Fail-closed guard for every spec that WRITES data (inserts, updates, deletes, append-only audit rows).
 *
 * A write is allowed only when ALL of these hold, verified here and not merely declared by a variable:
 *   1. the run was started by scripts/e2e-scms78.mjs (SCMS78_E2E=1 and the run id/container/database it exports);
 *   2. the PostgreSQL container carries the label of THIS run id and the database contains the ownership marker row
 *      of this run younger than 6 hours (`assertOwned`: docker inspect + a guarded query);
 *   3. the whole path Playwright -> Vite -> API -> owned PostgreSQL is the one the runner started (./stack-guard.ts: loopback
 *      URLs on the runner's ports, the listening processes recorded by the runner, the frontend built against that API, and
 *      a throw-away user written into the owned database that must sign in through that backend). The proof is renewed when
 *      the stack changes or ages, not trusted for the life of the worker.
 * Boolean flags such as SCMS_AUDIT_WRITE_E2E only choose WHICH optional write tests run; they are never evidence of safety.
 *
 * Outside an owned run the guard throws (the tests fail, they do not pass silently). A spec whose write tests are
 * optional passes `whenNotOwned: 'skip'` to skip them explicitly instead. Which spec files write is declared in
 * ./write-specs.ts; playwright.config.ts keeps the `writes` files out of runs that are not owned.
 */
export const OWNED_RUN = process.env.SCMS78_E2E === '1'

export interface WriteGuardOptions {
  /** What to do when the run is not an owned run: fail closed (default) or skip the tests explicitly. */
  whenNotOwned?: 'fail' | 'skip'
}

const NOT_OWNED_MESSAGE =
  'This test writes data. It runs only on the disposable stack of scripts/e2e-scms78.mjs ' +
  '(npm run test:e2e:all, or npm run test:e2e:scms78 -- --shared-only <file>), never against a development database.'

/** Inline form, for a test that has the `request` fixture: call it before the first write. */
export async function requireDisposableStack(_request?: APIRequestContext, options: WriteGuardOptions = {}): Promise<void> {
  if (!OWNED_RUN) {
    if (options.whenNotOwned === 'skip') {
      test.skip(true, NOT_OWNED_MESSAGE)
      return
    }
    throw new Error(NOT_OWNED_MESSAGE)
  }
  await ensureOwnedStack()
}

/**
 * Hook form: call once at the top of a spec file (or inside a `test.describe`) whose tests write data.
 * The verification runs before the first test of that file/describe; any failure fails those tests.
 */
export function installWriteGuard(options: WriteGuardOptions = {}): void {
  if (!OWNED_RUN && options.whenNotOwned === 'skip') {
    test.skip(true, NOT_OWNED_MESSAGE)
    return
  }
  // Before the file/describe and again before EVERY test: cheap while the stack is unchanged (a fingerprint of the listeners
  // and the container), a full verification when it changed or the last proof is older than its time-to-live.
  test.beforeAll(async () => {
    if (!OWNED_RUN) throw new Error(NOT_OWNED_MESSAGE)
    await ensureOwnedStack()
  })
  test.beforeEach(async () => {
    await ensureOwnedStack()
  })
}
