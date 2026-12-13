import { defineConfig, devices } from '@playwright/test'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertLoopbackHttpUrl } from './scripts/lib/stack-identity.mjs'
import { discoverSharedSpecs } from './e2e/helpers/spec-discovery.ts'
import { classificationProblems, WRITE_SPEC_FILES } from './e2e/helpers/write-specs.ts'

const scms78Owned = process.env.SCMS78_E2E === '1'
// In an owned run the base URL is the Vite server of the runner; a different value (an inherited variable, a decoy) is refused when the
// config loads, before any project exists. Outside an owned run the shared specs may target the developer's own stack.
const baseURL = scms78Owned
  ? assertLoopbackHttpUrl(process.env.E2E_BASE_URL ?? 'http://localhost:5173', { name: 'E2E_BASE_URL', port: 5173 })
  : (process.env.E2E_BASE_URL ?? 'http://localhost:5173')

// Tests are classified by the REAL directory of this checkout, never by a name pattern: a checkout directory called
// e.g. "scms-coach-fix" must not pull unrelated specs into the SCMS-78 project.
const CONFIG_DIR = dirname(fileURLToPath(import.meta.url))
const SCMS78_DIR = join(CONFIG_DIR, 'e2e', 'scms78')
const SCMS78_DIR_PATTERN = new RegExp(`^${SCMS78_DIR.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\\\/]`)
const scms78Enabled = scms78Owned
const skipWebServer = process.env.E2E_SKIP_WEBSERVER === 'true'

// Fail closed on write safety: every shared spec must be classified (e2e/helpers/write-specs.ts), and the specs that write
// data are not even loaded unless the run was started by scripts/e2e-scms78.mjs (the only owner of a disposable database).
// Ownership itself is verified again, from the container label and an in-database marker, by installWriteGuard().
// Discovery is recursive and mirrors Playwright's own testMatch, so a spec in a sub-directory cannot escape classification.
const E2E_DIR = join(CONFIG_DIR, 'e2e')
const sharedSpecFiles = discoverSharedSpecs(E2E_DIR)
const classification = classificationProblems(sharedSpecFiles)
if (classification.length > 0) {
  throw new Error(`Playwright config refused to load; classify the specs first:\n  - ${classification.join('\n  - ')}`)
}
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Anchored on the full path of the checkout's e2e directory plus the relative path: same base name in another directory is another spec.
const writeSpecPatterns = scms78Enabled
  ? []
  : WRITE_SPEC_FILES.map((f) => new RegExp(`^${escapeRegExp(E2E_DIR)}[\\\\/]${escapeRegExp(f).replace(/\//g, '[\\\\/]')}$`))
if (writeSpecPatterns.length > 0 && !process.env.TEST_WORKER_INDEX && !process.env.PW_E2E_QUIET) {
  console.log(`[e2e] ${WRITE_SPEC_FILES.length} spec file(s) that write data are not part of this run (they need the disposable stack: npm run test:e2e:all).`)
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],
  use: {
    baseURL,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    // Shared specs (everything under e2e/ except e2e/scms78/): this is what `npm run test:e2e` runs.
    {
      name: 'chromium',
      testIgnore: [SCMS78_DIR_PATTERN, ...writeSpecPatterns],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    // SCMS-78 integration suite: only defined for `npm run test:e2e:scms78`, which owns a disposable database and backend.
    ...(scms78Enabled
      ? [
          {
            name: 'scms78-preflight',
            testDir: SCMS78_DIR,
            testMatch: [/preflight\.setup\.ts$/],
            use: { ...devices['Desktop Chrome'] },
          },
          {
            name: 'scms78',
            testDir: SCMS78_DIR,
            testIgnore: [/preflight\.setup\.ts$/],
            dependencies: ['scms78-preflight'],
            use: {
              ...devices['Desktop Chrome'],
              viewport: { width: 1440, height: 900 },
            },
          },
        ]
      : []),
  ],
  webServer: skipWebServer
    ? undefined
    : {
        command: 'npm run dev -- --port 5173 --strictPort',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
})
